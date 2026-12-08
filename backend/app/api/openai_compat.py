import json
import time
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, get_db
from app.core.rate_limit import rate_limiter
from app.core.security import authenticate_api_key
from app.models.db_models import ApiKey, UsageLog
from app.schemas.schemas import OpenAIChatCompletionRequest
from app.services.ai_provider import (
    AIProviderService,
    estimate_messages_tokens,
    estimate_tokens,
)
from app.services.settings_service import get_runtime_provider_config

router = APIRouter(prefix="/v1", tags=["openai-compatible-api"])


def _enforce_rate_limit(api_key: ApiKey) -> tuple[int, int]:
    allowed, remaining, reset_in = rate_limiter.check(
        key=f"apikey:{api_key.id}",
        limit=api_key.rate_limit_per_min,
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Túl sok kérés ({api_key.rate_limit_per_min}/perc limit). Próbáld újra {reset_in} mp múlva.",
            headers={"Retry-After": str(reset_in)},
        )
    return remaining, reset_in


@router.get("/models")
async def openai_list_models(
    api_key: ApiKey = Depends(authenticate_api_key),
    db: Session = Depends(get_db),
):
    _enforce_rate_limit(api_key)
    config = get_runtime_provider_config(db)
    service = AIProviderService(config)
    models = await service.list_models()
    now_ts = int(time.time())
    return {
        "object": "list",
        "data": [
            {
                "id": m.id,
                "object": "model",
                "created": now_ts,
                "owned_by": f"g-brain:{m.provider}",
            }
            for m in models
        ],
    }


@router.post("/chat/completions")
async def openai_chat_completions(
    payload: OpenAIChatCompletionRequest,
    response: Response,
    api_key: ApiKey = Depends(authenticate_api_key),
    db: Session = Depends(get_db),
):
    remaining, reset_in = _enforce_rate_limit(api_key)
    config = get_runtime_provider_config(db)
    selected_model = (payload.model or config.default_model).strip()
    messages = [{"role": m.role, "content": m.content} for m in payload.messages]
    service = AIProviderService(config)
    completion_id = f"chatcmpl-{uuid.uuid4().hex[:24]}"
    created_ts = int(time.time())

    # Record API key touch
    api_key.request_count += 1
    api_key.last_used_at = datetime.now(timezone.utc)
    db.commit()

    rate_headers = {
        "X-RateLimit-Limit": str(api_key.rate_limit_per_min),
        "X-RateLimit-Remaining": str(remaining),
        "X-RateLimit-Reset": str(reset_in),
    }

    if not payload.stream:
        started = time.perf_counter()
        try:
            result = await service.chat(
                messages=messages,
                model=selected_model,
                temperature=payload.temperature,
                max_tokens=payload.max_tokens,
            )
        except Exception as exc:
            db.add(
                UsageLog(
                    user_id=api_key.user_id,
                    api_key_id=api_key.id,
                    api_key_name=api_key.name,
                    endpoint="/v1/chat/completions",
                    model=selected_model,
                    provider=config.ai_provider,
                    status_code=502,
                    latency_ms=max(1, int((time.perf_counter() - started) * 1000)),
                    source="api",
                )
            )
            db.commit()
            raise HTTPException(status_code=502, detail=f"AI motor hiba: {exc}") from exc

        total_tokens = result.prompt_tokens + result.completion_tokens
        db.add(
            UsageLog(
                user_id=api_key.user_id,
                api_key_id=api_key.id,
                api_key_name=api_key.name,
                endpoint="/v1/chat/completions",
                model=result.model,
                provider=config.ai_provider,
                status_code=200,
                prompt_tokens=result.prompt_tokens,
                completion_tokens=result.completion_tokens,
                total_tokens=total_tokens,
                latency_ms=result.latency_ms,
                source="api",
            )
        )
        db.commit()

        for header_k, header_v in rate_headers.items():
            response.headers[header_k] = header_v

        return {
            "id": completion_id,
            "object": "chat.completion",
            "created": created_ts,
            "model": result.model,
            "choices": [
                {
                    "index": 0,
                    "message": {
                        "role": "assistant",
                        "content": result.content,
                    },
                    "finish_reason": "stop",
                }
            ],
            "usage": {
                "prompt_tokens": result.prompt_tokens,
                "completion_tokens": result.completion_tokens,
                "total_tokens": total_tokens,
            },
        }

    # OpenAI-compatible SSE streaming
    prompt_tokens = estimate_messages_tokens(messages)
    user_id = api_key.user_id
    api_key_id = api_key.id
    api_key_name = api_key.name
    provider_name = config.ai_provider

    async def openai_sse_stream():
        started = time.perf_counter()
        chunks: list[str] = []
        try:
            async for delta in service.stream_chat(
                messages=messages,
                model=selected_model,
                temperature=payload.temperature,
                max_tokens=payload.max_tokens,
            ):
                chunks.append(delta)
                chunk_payload = {
                    "id": completion_id,
                    "object": "chat.completion.chunk",
                    "created": created_ts,
                    "model": selected_model,
                    "choices": [
                        {
                            "index": 0,
                            "delta": {"content": delta},
                            "finish_reason": None,
                        }
                    ],
                }
                yield f"data: {json.dumps(chunk_payload)}\n\n"

            final_chunk = {
                "id": completion_id,
                "object": "chat.completion.chunk",
                "created": created_ts,
                "model": selected_model,
                "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}],
            }
            yield f"data: {json.dumps(final_chunk)}\n\n"
            yield "data: [DONE]\n\n"

            full_content = "".join(chunks)
            completion_tokens = estimate_tokens(full_content)
            latency_ms = max(1, int((time.perf_counter() - started) * 1000))
            with SessionLocal() as write_db:
                write_db.add(
                    UsageLog(
                        user_id=user_id,
                        api_key_id=api_key_id,
                        api_key_name=api_key_name,
                        endpoint="/v1/chat/completions",
                        model=selected_model,
                        provider=provider_name,
                        status_code=200,
                        prompt_tokens=prompt_tokens,
                        completion_tokens=completion_tokens,
                        total_tokens=prompt_tokens + completion_tokens,
                        latency_ms=latency_ms,
                        source="api",
                    )
                )
                write_db.commit()
        except Exception as exc:
            with SessionLocal() as write_db:
                write_db.add(
                    UsageLog(
                        user_id=user_id,
                        api_key_id=api_key_id,
                        api_key_name=api_key_name,
                        endpoint="/v1/chat/completions",
                        model=selected_model,
                        provider=provider_name,
                        status_code=502,
                        latency_ms=max(1, int((time.perf_counter() - started) * 1000)),
                        source="api",
                    )
                )
                write_db.commit()
            yield f"data: {json.dumps({'error': {'message': str(exc)}})}\n\n"

    return StreamingResponse(
        openai_sse_stream(),
        media_type="text/event-stream",
        headers={
            **rate_headers,
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
