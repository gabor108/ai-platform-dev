from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import User
from app.schemas.schemas import (
    NotificationSettingsOut,
    NotificationSettingsUpdate,
    NotificationTestResponse,
    SchedulerStatusOut,
    SchedulerUpdateRequest,
)
from app.services.notifier import (
    get_notification_config,
    save_notification_config,
    send_telegram_message,
    send_webhook_message,
)
from app.services.scheduler import scheduler

router = APIRouter(prefix="/api/integrations", tags=["integrations-and-scheduler"])


def _to_notif_out(cfg: dict) -> NotificationSettingsOut:
    return NotificationSettingsOut(
        telegram_enabled=cfg["telegram_enabled"],
        telegram_chat_id=cfg["telegram_chat_id"],
        has_telegram_token=bool(cfg["telegram_bot_token"]),
        webhook_enabled=cfg["webhook_enabled"],
        webhook_url=cfg["webhook_url"],
        notify_on_urgent=cfg["notify_on_urgent"],
        notify_on_approval=cfg["notify_on_approval"],
        notify_on_reminders=cfg["notify_on_reminders"],
    )


@router.get("/notifications", response_model=NotificationSettingsOut)
def get_notifications(
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _to_notif_out(get_notification_config(db))


@router.put("/notifications", response_model=NotificationSettingsOut)
def update_notifications(
    payload: NotificationSettingsUpdate,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = save_notification_config(db, payload.model_dump(exclude_none=True))
    return _to_notif_out(cfg)


@router.post("/notifications/test", response_model=NotificationTestResponse)
async def test_notification(
    channel: str = Query(default="telegram"),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cfg = get_notification_config(db)
    if channel == "webhook":
        ok, msg = await send_webhook_message(
            cfg["webhook_url"],
            {
                "source": "g-brain",
                "title": "G-Brain Teszt Értesítés",
                "summary": "A Webhook kapcsolat hibátlanul működik!",
                "severity": "info",
            },
        )
        return NotificationTestResponse(ok=ok, channel="webhook", message=msg)

    ok, msg = await send_telegram_message(
        cfg["telegram_bot_token"],
        cfg["telegram_chat_id"],
        "🧠 <b>G-Brain Teszt</b>\nSzia Gábor! A Telegram push értesítés sikeresen bekötve.",
    )
    return NotificationTestResponse(ok=ok, channel="telegram", message=msg)


@router.get("/scheduler", response_model=SchedulerStatusOut)
def get_scheduler_status(_: User = Depends(get_current_user)):
    enabled, interval = scheduler.get_config()
    return SchedulerStatusOut(
        enabled=enabled,
        running=scheduler.running,
        interval_seconds=interval,
        last_tick_at=scheduler.last_tick_at,
        total_ticks=scheduler.total_ticks,
        auto_reminders_sent=scheduler.auto_reminders_sent,
        auto_agent_runs=scheduler.auto_agent_runs,
    )


@router.put("/scheduler", response_model=SchedulerStatusOut)
def update_scheduler_status(
    payload: SchedulerUpdateRequest,
    _: User = Depends(get_current_user),
):
    enabled, interval = scheduler.set_config(
        enabled=payload.enabled,
        interval_seconds=payload.interval_seconds,
    )
    return SchedulerStatusOut(
        enabled=enabled,
        running=scheduler.running,
        interval_seconds=interval,
        last_tick_at=scheduler.last_tick_at,
        total_ticks=scheduler.total_ticks,
        auto_reminders_sent=scheduler.auto_reminders_sent,
        auto_agent_runs=scheduler.auto_agent_runs,
    )
