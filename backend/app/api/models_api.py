from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import User
from app.schemas.schemas import (
    ModelInfo,
    ProviderSettingsOut,
    ProviderSettingsUpdate,
    ProviderTestResponse,
)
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
