import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import Agent, AgentRun, InboxItem, User
from app.schemas.schemas import (
    AgentCreate,
    AgentOut,
    AgentRunOut,
    AgentRunRequest,
    AgentRunResultOut,
    AgentUpdate,
    InboxDecisionRequest,
    InboxItemOut,
    InboxReadRequest,
    InboxSummaryOut,
)
from app.services.agent_runner import execute_agent_run, slugify
from app.services.settings_service import get_runtime_provider_config

router = APIRouter(prefix="/api", tags=["agents-and-inbox"])


def _to_agent_out(agent: Agent) -> AgentOut:
    try:
        tools = json.loads(agent.tools_json) if agent.tools_json else []
    except Exception:
        tools = []
    return AgentOut(
        id=agent.id,
        slug=agent.slug,
        name=agent.name,
        role=agent.role,
        category=agent.category,
        icon=agent.icon,
        accent=agent.accent,
        description=agent.description,
        system_prompt=agent.system_prompt,
        model=agent.model,
        schedule_label=agent.schedule_label,
        tools=tools,
        requires_approval=agent.requires_approval,
        is_enabled=agent.is_enabled,
        run_count=agent.run_count,
        last_run_at=agent.last_run_at,
        last_status=agent.last_status,
        created_at=agent.created_at,
    )


@router.get("/agents", response_model=list[AgentOut])
def list_agents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    agents = (
        db.query(Agent)
        .filter(Agent.user_id == current_user.id)
        .order_by(Agent.id.asc())
        .all()
    )
    return [_to_agent_out(a) for a in agents]


@router.post("/agents", response_model=AgentOut, status_code=status.HTTP_201_CREATED)
def create_agent(
    payload: AgentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    config = get_runtime_provider_config(db)
    agent = Agent(
        user_id=current_user.id,
        slug=slugify(payload.name),
        name=payload.name.strip(),
        role=payload.role.strip(),
        category=payload.category,
        icon=payload.icon,
        accent=payload.accent,
        description=payload.description.strip(),
        system_prompt=payload.system_prompt.strip(),
        model=(payload.model or config.default_model).strip(),
        schedule_label=payload.schedule_label.strip() or "Manuális",
        tools_json=json.dumps([t.strip() for t in payload.tools if t.strip()]),
        requires_approval=payload.requires_approval,
        is_enabled=payload.is_enabled,
        last_status="idle",
    )
    db.add(agent)
    db.commit()
    db.refresh(agent)
    return _to_agent_out(agent)


@router.patch("/agents/{agent_id}", response_model=AgentOut)
def update_agent(
    agent_id: int,
    payload: AgentUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    agent = (
        db.query(Agent)
        .filter(Agent.id == agent_id, Agent.user_id == current_user.id)
        .first()
    )
    if not agent:
        raise HTTPException(status_code=404, detail="Az ügynök nem található.")

    if payload.name is not None:
        agent.name = payload.name.strip()
        agent.slug = slugify(agent.name)
    if payload.role is not None:
        agent.role = payload.role.strip()
    if payload.description is not None:
        agent.description = payload.description.strip()
    if payload.system_prompt is not None:
        agent.system_prompt = payload.system_prompt.strip()
    if payload.model is not None:
        agent.model = payload.model.strip()
    if payload.schedule_label is not None:
        agent.schedule_label = payload.schedule_label.strip()
    if payload.tools is not None:
        agent.tools_json = json.dumps([t.strip() for t in payload.tools if t.strip()])
    if payload.requires_approval is not None:
        agent.requires_approval = payload.requires_approval
    if payload.is_enabled is not None:
        agent.is_enabled = payload.is_enabled

    db.commit()
    db.refresh(agent)
    return _to_agent_out(agent)


@router.delete("/agents/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_agent(
    agent_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    agent = (
        db.query(Agent)
        .filter(Agent.id == agent_id, Agent.user_id == current_user.id)
        .first()
    )
    if not agent:
        raise HTTPException(status_code=404, detail="Az ügynök nem található.")

    db.query(InboxItem).filter(InboxItem.agent_id == agent.id).update(
        {InboxItem.agent_id: None}
    )
    db.query(AgentRun).filter(AgentRun.agent_id == agent.id).delete()
    db.delete(agent)
    db.commit()


@router.post("/agents/{agent_id}/run", response_model=AgentRunResultOut)
async def run_single_agent(
    agent_id: int,
    payload: AgentRunRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    agent = (
        db.query(Agent)
        .filter(Agent.id == agent_id, Agent.user_id == current_user.id)
        .first()
    )
    if not agent:
        raise HTTPException(status_code=404, detail="Az ügynök nem található.")

    try:
        run, inbox_item = await execute_agent_run(
            db=db,
            agent=agent,
            user_id=current_user.id,
            trigger="manual",
            instruction=payload.instruction if payload else None,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502, detail=f"Ügynök futtatási hiba: {exc}"
        ) from exc

    return AgentRunResultOut(
        agent=_to_agent_out(agent),
        run=AgentRunOut.model_validate(run),
        inbox_item=InboxItemOut.model_validate(inbox_item),
    )


@router.post("/agents/run-all", response_model=list[AgentRunResultOut])
async def run_all_enabled_agents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    agents = (
        db.query(Agent)
        .filter(Agent.user_id == current_user.id, Agent.is_enabled.is_(True))
        .order_by(Agent.id.asc())
        .all()
    )
    results: list[AgentRunResultOut] = []
    for agent in agents:
        run, inbox_item = await execute_agent_run(
            db=db,
            agent=agent,
            user_id=current_user.id,
            trigger="scheduled",
        )
        results.append(
            AgentRunResultOut(
                agent=_to_agent_out(agent),
                run=AgentRunOut.model_validate(run),
                inbox_item=InboxItemOut.model_validate(inbox_item),
            )
        )
    return results


@router.get("/agents/{agent_id}/runs", response_model=list[AgentRunOut])
def list_agent_runs(
    agent_id: int,
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    runs = (
        db.query(AgentRun)
        .filter(AgentRun.agent_id == agent_id, AgentRun.user_id == current_user.id)
        .order_by(AgentRun.created_at.desc())
        .limit(limit)
        .all()
    )
    return [AgentRunOut.model_validate(r) for r in runs]


# --- Proactive Notifications & Human-in-the-Loop Approvals Inbox ---


@router.get("/inbox/summary", response_model=InboxSummaryOut)
def get_inbox_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    unread = (
        db.query(func.count(InboxItem.id))
        .filter(InboxItem.user_id == current_user.id, InboxItem.is_read.is_(False))
        .scalar()
        or 0
    )
    pending = (
        db.query(func.count(InboxItem.id))
        .filter(
            InboxItem.user_id == current_user.id,
            InboxItem.approval_status == "pending",
        )
        .scalar()
        or 0
    )
    urgent = (
        db.query(func.count(InboxItem.id))
        .filter(
            InboxItem.user_id == current_user.id,
            InboxItem.is_read.is_(False),
            InboxItem.severity == "urgent",
        )
        .scalar()
        or 0
    )
    active_agents = (
        db.query(func.count(Agent.id))
        .filter(Agent.user_id == current_user.id, Agent.is_enabled.is_(True))
        .scalar()
        or 0
    )
    return InboxSummaryOut(
        unread_count=int(unread),
        pending_approvals=int(pending),
        urgent_count=int(urgent),
        active_agents=int(active_agents),
    )


@router.get("/inbox", response_model=list[InboxItemOut])
def list_inbox_items(
    unread_only: bool = Query(default=False),
    pending_only: bool = Query(default=False),
    severity: str | None = Query(default=None),
    category: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=300),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(InboxItem).filter(InboxItem.user_id == current_user.id)
    if unread_only:
        query = query.filter(InboxItem.is_read.is_(False))
    if pending_only:
        query = query.filter(InboxItem.approval_status == "pending")
    if severity:
        query = query.filter(InboxItem.severity == severity)
    if category:
        query = query.filter(InboxItem.agent_category == category)

    items = query.order_by(InboxItem.created_at.desc()).limit(limit).all()
    return [InboxItemOut.model_validate(item) for item in items]


@router.post("/inbox/{item_id}/decision", response_model=InboxItemOut)
def decide_inbox_item(
    item_id: int,
    payload: InboxDecisionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = (
        db.query(InboxItem)
        .filter(InboxItem.id == item_id, InboxItem.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Az értesítés nem található.")

    item.approval_status = payload.decision
    item.action_note = payload.note.strip() if payload.note else None
    item.is_read = True
    item.resolved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(item)
    return InboxItemOut.model_validate(item)


@router.patch("/inbox/{item_id}/read", response_model=InboxItemOut)
def toggle_inbox_read(
    item_id: int,
    payload: InboxReadRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = (
        db.query(InboxItem)
        .filter(InboxItem.id == item_id, InboxItem.user_id == current_user.id)
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Az értesítés nem található.")

    item.is_read = payload.is_read
    db.commit()
    db.refresh(item)
    return InboxItemOut.model_validate(item)


@router.post("/inbox/mark-all-read")
def mark_all_inbox_read(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(InboxItem).filter(
        InboxItem.user_id == current_user.id, InboxItem.is_read.is_(False)
    ).update({InboxItem.is_read: True})
    db.commit()
    return {"status": "ok"}
