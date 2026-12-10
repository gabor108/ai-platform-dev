from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.api import (
    agents,
    api_keys,
    auth,
    bookings,
    conversations,
    dashboard,
    integrations,
    knowledge,
    learning,
    models_api,
    openai_compat,
    projects,
)
from app.api.projects import seed_default_projects
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.core.security import hash_password
from app.models.db_models import User
from app.services.agent_runner import seed_default_agents_and_inbox
from app.services.scheduler import scheduler
from app.services.settings_service import get_runtime_provider_config


def _ensure_schema_migrations() -> None:
    insp = inspect(engine)
    if "conversations" in insp.get_table_names():
        cols = {c["name"] for c in insp.get_columns("conversations")}
        if "project_id" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE conversations ADD COLUMN project_id INTEGER"))


def init_db_and_seed() -> None:
    Base.metadata.create_all(bind=engine)
    _ensure_schema_migrations()
    with SessionLocal() as db:
        admin_email = settings.default_admin_email.strip().lower()
        existing = db.query(User).filter(User.email == admin_email).first()
        if not existing:
            admin = User(
                email=admin_email,
                name="Gábor (Admin)",
                password_hash=hash_password(settings.default_admin_password),
                role="admin",
                is_active=True,
            )
            db.add(admin)
            db.commit()
            db.refresh(admin)
            existing = admin
        seed_default_agents_and_inbox(db, existing.id)
        seed_default_projects(db, existing.id)


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db_and_seed()
    scheduler.start()
    try:
        yield
    finally:
        await scheduler.stop()


app = FastAPI(
    title=settings.app_name,
    description="G-Brain — Saját üzemeltetésű személyi AI asszisztens és OpenAI-kompatibilis API-platform.",
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router)
app.include_router(api_keys.router)
app.include_router(models_api.router)
app.include_router(conversations.router)
app.include_router(dashboard.router)
app.include_router(agents.router)
app.include_router(bookings.router)
app.include_router(knowledge.router)
app.include_router(learning.router)
app.include_router(projects.router)
app.include_router(integrations.router)
app.include_router(openai_compat.router)


@app.get("/")
async def root():
    with SessionLocal() as db:
        config = get_runtime_provider_config(db)
    return {
        "name": settings.app_name,
        "version": settings.app_version,
        "status": "running",
        "environment": settings.app_env,
        "ai_provider": config.ai_provider,
        "default_model": config.default_model,
    }


@app.get("/health")
async def health():
    with SessionLocal() as db:
        config = get_runtime_provider_config(db)
    return {
        "status": "healthy",
        "service": "backend",
        "ai_provider": config.ai_provider,
        "default_model": config.default_model,
    }
