import json
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import SessionLocal, get_db
from app.core.security import get_current_user
from app.models.db_models import Conversation, Message, Project, UsageLog, User
from app.schemas.schemas import (
    ConversationCreate,
    ConversationDetailOut,
    ConversationOut,
    ConversationUpdate,
    MessageOut,
    WebChatSendRequest,
)
from app.api.knowledge import build_knowledge_context, build_memory_context
from app.services.ai_provider import (
    AIProviderService,
    estimate_messages_tokens,
    estimate_tokens,
)
from app.services.presets import get_preset_prompt
from app.services.settings_service import get_runtime_provider_config
from app.services.web_search import format_web_context, perform_web_search

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


def _to_conversation_out(conv: Conversation, msg_count: int) -> ConversationOut:
    return ConversationOut(
        id=conv.id,
        project_id=conv.project_id,
        title=conv.title,
        model=conv.model,
        preset_id=conv.preset_id,
        system_prompt=conv.system_prompt,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        message_count=msg_count,
    )


@router.get("", response_model=list[ConversationOut])
def list_conversations(
    project_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Conversation, func.count(Message.id))
        .outerjoin(Message, Message.conversation_id == Conversation.id)
        .filter(Conversation.user_id == current_user.id)
    )
    if project_id is not None:
        query = query.filter(Conversation.project_id == project_id)

    rows = (
        query.group_by(Conversation.id)
        .order_by(Conversation.updated_at.desc())
        .all()
    )
    return [_to_conversation_out(conv, int(count)) for conv, count in rows]


@router.post("", response_model=ConversationDetailOut, status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    config = get_runtime_provider_config(db)
    system_prompt = (
        payload.system_prompt
        if payload.system_prompt is not None and payload.system_prompt.strip()
        else get_preset_prompt(payload.preset_id)
    )
    conv = Conversation(
        user_id=current_user.id,
        project_id=payload.project_id,
        title=payload.title.strip() or "Új beszélgetés",
        model=(payload.model or config.default_model).strip(),
        preset_id=payload.preset_id,
        system_prompt=system_prompt,
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return ConversationDetailOut(
        **_to_conversation_out(conv, 0).model_dump(),
        messages=[],
    )


@router.get("/{conversation_id}", response_model=ConversationDetailOut)
def get_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="A beszélgetés nem található.")

    messages = [MessageOut.model_validate(m) for m in conv.messages]
    return ConversationDetailOut(
        **_to_conversation_out(conv, len(messages)).model_dump(),
        messages=messages,
    )


@router.patch("/{conversation_id}", response_model=ConversationOut)
def update_conversation(
    conversation_id: int,
    payload: ConversationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="A beszélgetés nem található.")

    if payload.title is not None:
        conv.title = payload.title.strip() or conv.title
    if payload.model is not None:
        conv.model = payload.model.strip()
    if payload.preset_id is not None:
        conv.preset_id = payload.preset_id
        if payload.system_prompt is None:
            conv.system_prompt = get_preset_prompt(payload.preset_id)
    if payload.system_prompt is not None:
        conv.system_prompt = payload.system_prompt
    if payload.project_id is not None:
        conv.project_id = payload.project_id if payload.project_id > 0 else None

    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(conv)
    msg_count = db.query(func.count(Message.id)).filter(Message.conversation_id == conv.id).scalar() or 0
    return _to_conversation_out(conv, int(msg_count))


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="A beszélgetés nem található.")

    db.delete(conv)
    db.commit()


@router.post("/{conversation_id}/chat")
async def send_chat_message(
    conversation_id: int,
    payload: WebChatSendRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == current_user.id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="A beszélgetés nem található.")

    config = get_runtime_provider_config(db)
    selected_model = (payload.model or conv.model or config.default_model).strip()
    conv.model = selected_model

    # Auto-title new conversations from the first user prompt
    existing_count = len(conv.messages)
    if existing_count == 0 and conv.title in ("Új beszélgetés", ""):
        clean_title = " ".join(payload.content.strip().split())
        conv.title = clean_title[:56] + ("..." if len(clean_title) > 56 else "")

    stored_user_content = payload.content.strip()
    if payload.attachments:
        att_names = ", ".join(a.filename for a in payload.attachments)
        stored_user_content = f"{stored_user_content}\n\n📎 *Csatolt fájlok:* `{att_names}`"

    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=stored_user_content,
        model=selected_model,
        prompt_tokens=estimate_tokens(stored_user_content),
    )
    db.add(user_msg)
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user_msg)

    # Assemble LLM message list (Project instructions + Memory + Knowledge + Web Search + Attachments)
    llm_messages: list[dict[str, str]] = []
    project_ctx = ""
    if conv.project_id:
        proj = db.get(Project, conv.project_id)
        if proj and proj.custom_instructions:
            project_ctx = f"\n\nAktív projekt ({proj.name}) utasításai:\n{proj.custom_instructions}"

    memory_ctx = build_memory_context(db, current_user.id)
    knowledge_ctx = ""
    matched_doc_titles: list[str] = []
    if payload.use_knowledge:
        knowledge_ctx, matched_doc_titles = build_knowledge_context(
            db, current_user.id, payload.content
        )

    web_ctx = ""
    web_hits = []
    if payload.use_web_search:
        web_hits = await perform_web_search(payload.content, max_results=3)
        web_ctx = format_web_context(web_hits)

    attachment_ctx = ""
    if payload.attachments:
        att_blocks = [
            f"--- Csatolt fájl: {a.filename} ---\n{a.content[:8000]}"
            for a in payload.attachments[:4]
        ]
        attachment_ctx = "\n\nFelhasználó által csatolt fájlok:\n" + "\n\n".join(att_blocks)

    combined_system = (
        (conv.system_prompt or "")
        + project_ctx
        + memory_ctx
        + knowledge_ctx
        + web_ctx
        + attachment_ctx
    )
    if combined_system.strip():
        llm_messages.append({"role": "system", "content": combined_system.strip()})

    context_prefixes: list[str] = []
    if payload.use_knowledge and matched_doc_titles:
        sources_str = ", ".join(f"`{t}`" for t in matched_doc_titles)
        context_prefixes.append(f"> 📚 **Tudásbázis források:** {sources_str}")
    if payload.use_web_search:
        if web_hits:
            web_str = " · ".join(f"[{h.title}]({h.url})" for h in web_hits[:3])
            context_prefixes.append(f"> 🌐 **Élő webkeresés források:** {web_str}")
        else:
            context_prefixes.append("> 🌐 **Élő webkeresés:** aktív (nem érkezett külső találat erre a kifejezésre)")
    prefix_block = ("\n".join(context_prefixes) + "\n\n") if context_prefixes else ""
    history = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.id.asc())
        .all()
    )
    for m in history[-20:]:
        llm_messages.append({"role": m.role, "content": m.content})

    service = AIProviderService(config)

    if not payload.stream:
        try:
            result = await service.chat(
                messages=llm_messages,
                model=selected_model,
                temperature=payload.temperature,
            )
            if prefix_block:
                result.content = prefix_block + result.content
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"AI motor hiba: {exc}") from exc

        assistant_msg = Message(
            conversation_id=conv.id,
            role="assistant",
            content=result.content,
            model=result.model,
            prompt_tokens=result.prompt_tokens,
            completion_tokens=result.completion_tokens,
            latency_ms=result.latency_ms,
        )
        db.add(assistant_msg)
        db.add(
            UsageLog(
                user_id=current_user.id,
                api_key_name="Web AI Chat",
                endpoint="/api/conversations/chat",
                model=result.model,
                provider=config.ai_provider,
                status_code=200,
                prompt_tokens=result.prompt_tokens,
                completion_tokens=result.completion_tokens,
                total_tokens=result.prompt_tokens + result.completion_tokens,
                latency_ms=result.latency_ms,
                source="web_chat",
            )
        )
        conv.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(assistant_msg)
        return {
            "user_message": MessageOut.model_validate(user_msg).model_dump(mode="json"),
            "assistant_message": MessageOut.model_validate(assistant_msg).model_dump(mode="json"),
            "conversation_title": conv.title,
        }

    # Streaming SSE response for Web Chat
    prompt_tokens = estimate_messages_tokens(llm_messages)
    conv_id = conv.id
    conv_title = conv.title
    user_id = current_user.id
    provider_name = config.ai_provider

    async def event_stream():
        started = time.perf_counter()
        chunks: list[str] = []
        try:
            if prefix_block:
                chunks.append(prefix_block)
                yield f"data: {json.dumps({'type': 'delta', 'content': prefix_block})}\n\n"

            async for delta in service.stream_chat(
                messages=llm_messages,
                model=selected_model,
                temperature=payload.temperature,
            ):
                chunks.append(delta)
                yield f"data: {json.dumps({'type': 'delta', 'content': delta})}\n\n"

            full_content = "".join(chunks)
            latency_ms = max(1, int((time.perf_counter() - started) * 1000))
            completion_tokens = estimate_tokens(full_content)

            with SessionLocal() as write_db:
                assistant_msg = Message(
                    conversation_id=conv_id,
                    role="assistant",
                    content=full_content,
                    model=selected_model,
                    prompt_tokens=prompt_tokens,
                    completion_tokens=completion_tokens,
                    latency_ms=latency_ms,
                )
                write_db.add(assistant_msg)
                write_db.add(
                    UsageLog(
                        user_id=user_id,
                        api_key_name="Web AI Chat",
                        endpoint="/api/conversations/chat",
                        model=selected_model,
                        provider=provider_name,
                        status_code=200,
                        prompt_tokens=prompt_tokens,
                        completion_tokens=completion_tokens,
                        total_tokens=prompt_tokens + completion_tokens,
                        latency_ms=latency_ms,
                        source="web_chat",
                    )
                )
                target_conv = write_db.get(Conversation, conv_id)
                if target_conv:
                    target_conv.updated_at = datetime.now(timezone.utc)
                write_db.commit()
                write_db.refresh(assistant_msg)
                msg_payload = MessageOut.model_validate(assistant_msg).model_dump(mode="json")

            yield (
                "data: "
                + json.dumps(
                    {
                        "type": "done",
                        "message": msg_payload,
                        "conversation_title": conv_title,
                    }
                )
                + "\n\n"
            )
        except Exception as exc:
            with SessionLocal() as write_db:
                write_db.add(
                    UsageLog(
                        user_id=user_id,
                        api_key_name="Web AI Chat",
                        endpoint="/api/conversations/chat",
                        model=selected_model,
                        provider=provider_name,
                        status_code=502,
                        latency_ms=max(1, int((time.perf_counter() - started) * 1000)),
                        source="web_chat",
                    )
                )
                write_db.commit()
            yield f"data: {json.dumps({'type': 'error', 'error': str(exc)})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
