from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import User
from app.schemas.schemas import (
    ModelInfo,
    ModelRoutingOut,
    ModelRoutingUpdate,
    ProviderSettingsOut,
    ProviderSettingsUpdate,
    ProviderTestResponse,
)
from app.models.db_models import SystemSetting
from app.services.ai_provider import AIProviderService
from app.services.presets import DEVELOPER_PRESETS
from app.services.settings_service import get_runtime_provider_config, upsert_setting

router = APIRouter(prefix="/api", tags=["models-and-settings"])


class DefaultModelRequest(BaseModel):
    model: str


@router.get("/presets")
def list_presets(_: User = Depends(get_current_user)):
    return DEVELOPER_PRESETS


@router.get("/models", response_model=list[ModelInfo])
async def list_models(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    config = get_runtime_provider_config(db)
    service = AIProviderService(config)
    try:
        return await service.list_models()
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Nem sikerült lekérdezni a modelleket ({config.ai_provider}): {exc}",
        ) from exc


@router.put("/models/default")
def set_default_model(
    payload: DefaultModelRequest,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    model_id = payload.model.strip()
    if not model_id:
        raise HTTPException(status_code=400, detail="Érvénytelen modell azonosító.")
    upsert_setting(db, "default_model", model_id)
    return {"status": "ok", "default_model": model_id}


@router.get("/settings/provider", response_model=ProviderSettingsOut)
def get_provider_settings(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    config = get_runtime_provider_config(db)
    return ProviderSettingsOut(
        ai_provider=config.ai_provider,  # type: ignore[arg-type]
        ai_base_url=config.ai_base_url,
        has_upstream_api_key=bool(config.ai_upstream_api_key),
        default_model=config.default_model,
        server_label=config.server_label,
    )


@router.put("/settings/provider", response_model=ProviderSettingsOut)
def update_provider_settings(
    payload: ProviderSettingsUpdate,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    upsert_setting(db, "ai_provider", payload.ai_provider)
    upsert_setting(db, "ai_base_url", payload.ai_base_url.strip().rstrip("/"))
    if payload.ai_upstream_api_key is not None:
        upsert_setting(db, "ai_upstream_api_key", payload.ai_upstream_api_key.strip())
    if payload.default_model is not None and payload.default_model.strip():
        upsert_setting(db, "default_model", payload.default_model.strip())
    if payload.server_label is not None and payload.server_label.strip():
        upsert_setting(db, "server_label", payload.server_label.strip())

    config = get_runtime_provider_config(db)
    return ProviderSettingsOut(
        ai_provider=config.ai_provider,  # type: ignore[arg-type]
        ai_base_url=config.ai_base_url,
        has_upstream_api_key=bool(config.ai_upstream_api_key),
        default_model=config.default_model,
        server_label=config.server_label,
    )


@router.post("/settings/provider/test", response_model=ProviderTestResponse)
async def test_provider_connection(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    config = get_runtime_provider_config(db)
    service = AIProviderService(config)
    return await service.test_connection()


def _read_routing(db: Session) -> ModelRoutingOut:
    keys = {
        "route_coding_model",
        "route_reasoning_model",
        "route_fast_model",
        "route_cloud_fallback_enabled",
        "route_cloud_fallback_url",
        "route_cloud_fallback_key",
    }
    rows = db.query(SystemSetting).filter(SystemSetting.key.in_(keys)).all()
    vals = {r.key: r.value for r in rows}
    return ModelRoutingOut(
        coding_model=vals.get("route_coding_model") or "qwen2.5-coder:32b",
        reasoning_model=vals.get("route_reasoning_model") or "deepseek-r1:32b",
        fast_model=vals.get("route_fast_model") or "qwen2.5:7b",
        cloud_fallback_enabled=vals.get("route_cloud_fallback_enabled", "false").lower() in ("1", "true", "yes"),
        cloud_fallback_url=vals.get("route_cloud_fallback_url") or "https://api.openai.com/v1",
        has_cloud_fallback_key=bool(vals.get("route_cloud_fallback_key")),
    )


@router.get("/settings/routing", response_model=ModelRoutingOut)
def get_model_routing(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _read_routing(db)


@router.put("/settings/routing", response_model=ModelRoutingOut)
def update_model_routing(
    payload: ModelRoutingUpdate,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.coding_model is not None and payload.coding_model.strip():
        upsert_setting(db, "route_coding_model", payload.coding_model.strip())
    if payload.reasoning_model is not None and payload.reasoning_model.strip():
        upsert_setting(db, "route_reasoning_model", payload.reasoning_model.strip())
    if payload.fast_model is not None and payload.fast_model.strip():
        upsert_setting(db, "route_fast_model", payload.fast_model.strip())
    if payload.cloud_fallback_enabled is not None:
        upsert_setting(
            db,
            "route_cloud_fallback_enabled",
            "true" if payload.cloud_fallback_enabled else "false",
        )
    if payload.cloud_fallback_url is not None:
        upsert_setting(db, "route_cloud_fallback_url", payload.cloud_fallback_url.strip())
    if payload.cloud_fallback_key is not None and payload.cloud_fallback_key.strip():
        upsert_setting(db, "route_cloud_fallback_key", payload.cloud_fallback_key.strip())
    return _read_routing(db)
