from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


ROOT_DIR = Path(__file__).resolve().parents[3]
ENV_FILE = ROOT_DIR / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE) if ENV_FILE.exists() else ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "G-Brain"
    app_version: str = "0.2.0"
    app_env: str = "development"
    app_host: str = "127.0.0.1"
    app_port: int = 8000

    database_url: str = "sqlite:///./data/ai_platform.db"

    jwt_secret_key: str = "dev-only-change-this-to-a-64-char-random-secret-key"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440

    default_admin_email: str = "admin@aiplatform.local"
    default_admin_password: str = "Admin1234!"

    ai_provider: str = "mock"  # mock | ollama | openai_compatible
    ai_base_url: str = "http://127.0.0.1:11434"
    ai_upstream_api_key: str = ""
    default_model: str = "qwen2.5-coder:14b"

    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    default_rate_limit_per_min: int = 60

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
