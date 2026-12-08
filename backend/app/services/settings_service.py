from dataclasses import dataclass
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.db_models import SystemSetting


SETTING_KEYS = {
    "ai_provider",
    "ai_base_url",
    "ai_upstream_api_key",
    "default_model",
    "server_label",
}


@dataclass
class RuntimeProviderConfig:
    ai_provider: str
    ai_base_url: str
    ai_upstream_api_key: str
    default_model: str
    server_label: str


def get_runtime_provider_config(db: Session) -> RuntimeProviderConfig:
    rows = db.query(SystemSetting).filter(SystemSetting.key.in_(SETTING_KEYS)).all()
    values = {row.key: row.value for row in rows}

    provider = values.get("ai_provider") or settings.ai_provider
    if provider not in {"mock", "ollama", "openai_compatible"}:
        provider = "mock"

    return RuntimeProviderConfig(
        ai_provider=provider,
        ai_base_url=(values.get("ai_base_url") or settings.ai_base_url).rstrip("/"),
        ai_upstream_api_key=values.get("ai_upstream_api_key", settings.ai_upstream_api_key),
        default_model=values.get("default_model") or settings.default_model,
        server_label=values.get("server_label") or "Távoli AI Szerver (érkezik)",
    )


def upsert_setting(db: Session, key: str, value: str) -> None:
    row = db.get(SystemSetting, key)
    if row is None:
        row = SystemSetting(key=key, value=value)
        db.add(row)
    else:
        row.value = value
    db.commit()
