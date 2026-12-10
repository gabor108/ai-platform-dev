import asyncio

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import Conversation, Project, UsageLog, User
from app.schemas.schemas import (
    ArenaCompareRequest,
    ArenaCompareResponse,
    ArenaModelResult,
    ProjectCreate,
    ProjectOut,
    ProjectUpdate,
)
from app.services.ai_provider import AIProviderService
from app.services.settings_service import get_runtime_provider_config

router = APIRouter(prefix="/api", tags=["projects-and-arena"])


def seed_default_projects(db: Session, user_id: int) -> None:
    if db.query(Project).filter(Project.user_id == user_id).count() > 0:
        return
    db.add_all(
        [
            Project(
                user_id=user_id,
                name="G-Brain Platform Fejlesztés",
                description="Backend (FastAPI), frontend (Next.js + Tailwind) és otthoni AI szerver architektúra.",
                color="indigo",
                custom_instructions=(
                    "A G-Brain saját AI platformon dolgozunk (FastAPI + Next.js + TypeScript + Tailwind). "
                    "Mindig tiszta, moduláris, produkcióra kész kódot adj magyar magyarázattal."
                ),
            ),
            Project(
                user_id=user_id,
                name="Weboldalak & Live Preview Studio",
                description="Landing oldalak, dashboardok és interaktív HTML/Tailwind komponensek élő előnézettel.",
                color="cyan",
                custom_instructions=(
                    "Weboldal- és UI-tervező módban vagy. Mindig önálló, azonnal futtatható `html` kódblokkot "
                    "adj (Tailwind CSS + tiszta JS interaktivitással), hogy a G-Brain Canvas élőben kirajzolhassa!"
                ),
            ),
        ]
    )
    db.commit()


@router.get("/projects", response_model=list[ProjectOut])
def list_projects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Project, func.count(Conversation.id))
        .outerjoin(Conversation, Conversation.project_id == Project.id)
        .filter(Project.user_id == current_user.id)
        .group_by(Project.id)
        .order_by(Project.id.asc())
        .all()
    )
    return [
        ProjectOut(
            id=p.id,
            name=p.name,
            description=p.description,
            color=p.color,
            custom_instructions=p.custom_instructions,
            conversation_count=int(cnt),
            created_at=p.created_at,
        )
        for p, cnt in rows
    ]


@router.post("/projects", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = Project(
        user_id=current_user.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        color=payload.color,
        custom_instructions=payload.custom_instructions.strip(),
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return ProjectOut(
        id=project.id,
        name=project.name,
        description=project.description,
        color=project.color,
        custom_instructions=project.custom_instructions,
        conversation_count=0,
        created_at=project.created_at,
    )


@router.patch("/projects/{project_id}", response_model=ProjectOut)
def update_project(
    project_id: int,
    payload: ProjectUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(Project)
        .filter(Project.id == project_id, Project.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=404, detail="A projekt nem található.")

    if payload.name is not None:
        project.name = payload.name.strip()
    if payload.description is not None:
        project.description = payload.description.strip()
    if payload.color is not None:
        project.color = payload.color
    if payload.custom_instructions is not None:
        project.custom_instructions = payload.custom_instructions.strip()

    db.commit()
    db.refresh(project)
    cnt = (
        db.query(func.count(Conversation.id))
        .filter(Conversation.project_id == project.id)
        .scalar()
        or 0
    )
    return ProjectOut(
        id=project.id,
        name=project.name,
        description=project.description,
        color=project.color,
        custom_instructions=project.custom_instructions,
        conversation_count=int(cnt),
        created_at=project.created_at,
    )


@router.delete("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(Project)
        .filter(Project.id == project_id, Project.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=404, detail="A projekt nem található.")

    db.query(Conversation).filter(Conversation.project_id == project.id).update(
        {Conversation.project_id: None}
    )
    db.delete(project)
    db.commit()


# --- Side-by-Side 2-Model Arena ---


@router.post("/arena/compare", response_model=ArenaCompareResponse)
async def compare_models(
    payload: ArenaCompareRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    config = get_runtime_provider_config(db)
    service = AIProviderService(config)

    messages: list[dict[str, str]] = []
    if payload.system_prompt.strip():
        messages.append({"role": "system", "content": payload.system_prompt.strip()})
    messages.append({"role": "user", "content": payload.prompt.strip()})

    try:
        res_a, res_b = await asyncio.gather(
            service.chat(
                messages=messages,
                model=payload.model_a,
                temperature=payload.temperature,
            ),
            service.chat(
                messages=messages,
                model=payload.model_b,
                temperature=payload.temperature,
            ),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502, detail=f"Modell Aréna futtatási hiba: {exc}"
        ) from exc

    for res in (res_a, res_b):
        db.add(
            UsageLog(
                user_id=current_user.id,
                api_key_name="Modell Aréna",
                endpoint="/api/arena/compare",
                model=res.model,
                provider=config.ai_provider,
                status_code=200,
                prompt_tokens=res.prompt_tokens,
                completion_tokens=res.completion_tokens,
                total_tokens=res.prompt_tokens + res.completion_tokens,
                latency_ms=res.latency_ms,
                source="web_chat",
            )
        )
    db.commit()

    return ArenaCompareResponse(
        prompt=payload.prompt.strip(),
        result_a=ArenaModelResult(
            model=res_a.model,
            content=res_a.content,
            prompt_tokens=res_a.prompt_tokens,
            completion_tokens=res_a.completion_tokens,
            latency_ms=res_a.latency_ms,
        ),
        result_b=ArenaModelResult(
            model=res_b.model,
            content=res_b.content,
            prompt_tokens=res_b.prompt_tokens,
            completion_tokens=res_b.completion_tokens,
            latency_ms=res_b.latency_ms,
        ),
    )
