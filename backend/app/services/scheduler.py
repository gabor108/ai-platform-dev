import asyncio
from datetime import datetime, timedelta, timezone

from app.core.database import SessionLocal
from app.models.db_models import Agent, BookingAppointment, InboxItem, SystemSetting
from app.services.agent_runner import execute_agent_run
from app.services.notifier import dispatch_inbox_push
from app.services.settings_service import upsert_setting


def _parse_interval_minutes(label: str) -> int | None:
    low = (label or "").lower()
    if "manuális" in low or "manual" in low:
        return None
    if "15 perc" in low:
        return 15
    if "30 perc" in low:
        return 30
    if "óránként" in low or "60 perc" in low:
        return 60
    if "naponta" in low:
        return 1440
    return None


class BackgroundScheduler:
    def __init__(self) -> None:
        self._task: asyncio.Task | None = None
        self.running: bool = False
        self.last_tick_at: datetime | None = None
        self.total_ticks: int = 0
        self.auto_reminders_sent: int = 0
        self.auto_agent_runs: int = 0

    def get_config(self) -> tuple[bool, int]:
        with SessionLocal() as db:
            en_row = db.get(SystemSetting, "scheduler_enabled")
            iv_row = db.get(SystemSetting, "scheduler_interval_seconds")
            enabled = True if en_row is None else en_row.value.lower() in ("1", "true", "yes", "on")
            try:
                interval = int(iv_row.value) if iv_row else 60
            except Exception:
                interval = 60
            return enabled, max(30, min(3600, interval))

    def set_config(self, enabled: bool, interval_seconds: int | None = None) -> tuple[bool, int]:
        with SessionLocal() as db:
            upsert_setting(db, "scheduler_enabled", "true" if enabled else "false")
            if interval_seconds is not None:
                upsert_setting(db, "scheduler_interval_seconds", str(max(30, min(3600, interval_seconds))))
        return self.get_config()

    def start(self) -> None:
        if self._task and not self._task.done():
            return
        self.running = True
        self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        self.running = False
        if self._task and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass

    async def run_tick(self) -> None:
        enabled, _ = self.get_config()
        self.last_tick_at = datetime.now(timezone.utc)
        self.total_ticks += 1
        if not enabled:
            return

        now = datetime.now(timezone.utc)
        with SessionLocal() as db:
            # 1. Check upcoming booking reminders
            appts = (
                db.query(BookingAppointment)
                .filter(
                    BookingAppointment.status == "confirmed",
                    BookingAppointment.reminder_sent.is_(False),
                )
                .all()
            )
            for appt in appts:
                starts = appt.starts_at
                if starts.tzinfo is None:
                    starts = starts.replace(tzinfo=timezone.utc)
                reminder_at = starts - timedelta(minutes=appt.reminder_minutes_before)
                if reminder_at <= now <= starts + timedelta(minutes=30):
                    hours_left = max(1, int((starts - now).total_seconds() // 3600))
                    item = InboxItem(
                        user_id=appt.user_id,
                        agent_name="Időpont-GBrain",
                        agent_category="booking",
                        title=f"Közelgő időpont emlékeztető: {appt.title}",
                        summary=(
                            f"A(z) {appt.provider_name} időpontod hamarosan kezdődik (~{hours_left} óra múlva). "
                            + (f"Helyszín: {appt.location}." if appt.location else "")
                        ).strip(),
                        details=(
                            f"### Időpont részletei\n"
                            f"- **Szolgáltató:** {appt.provider_name}\n"
                            f"- **Kezdés:** `{starts.strftime('%Y-%m-%d %H:%M UTC')}`\n"
                            + (f"- **Helyszín:** {appt.location}\n" if appt.location else "")
                            + (f"- **Megjegyzés:** {appt.notes}\n" if appt.notes else "")
                        ),
                        severity="warning",
                        requires_approval=False,
                        approval_status="none",
                        is_read=False,
                    )
                    db.add(item)
                    appt.reminder_sent = True
                    db.commit()
                    db.refresh(item)
                    self.auto_reminders_sent += 1
                    try:
                        await dispatch_inbox_push(db, item)
                    except Exception:
                        pass

            # 2. Check scheduled agents (only runs if agent has a past last_run_at and interval elapsed)
            agents = db.query(Agent).filter(Agent.is_enabled.is_(True)).all()
            for agent in agents:
                interval_min = _parse_interval_minutes(agent.schedule_label)
                if interval_min is None:
                    continue
                if agent.last_run_at is None:
                    continue
                last_run = agent.last_run_at
                if last_run.tzinfo is None:
                    last_run = last_run.replace(tzinfo=timezone.utc)
                if now - last_run >= timedelta(minutes=interval_min):
                    try:
                        _, inbox_item = await execute_agent_run(
                            db=db,
                            agent=agent,
                            user_id=agent.user_id,
                            trigger="scheduled",
                        )
                        self.auto_agent_runs += 1
                        await dispatch_inbox_push(db, inbox_item)
                    except Exception:
                        pass

    async def _loop(self) -> None:
        while self.running:
            _, interval = self.get_config()
            try:
                await asyncio.sleep(interval)
                await self.run_tick()
            except asyncio.CancelledError:
                break
            except Exception:
                await asyncio.sleep(15)


scheduler = BackgroundScheduler()
