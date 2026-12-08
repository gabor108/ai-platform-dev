from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import Agent, BookingAppointment, SlotWatcher, User
from app.schemas.schemas import (
    BookingAppointmentCreate,
    BookingAppointmentOut,
    BookingAppointmentUpdate,
    BookingCheckResultOut,
    InboxItemOut,
    SlotWatcherCreate,
    SlotWatcherOut,
    SlotWatcherUpdate,
)
from app.services.agent_runner import execute_agent_run

router = APIRouter(prefix="/api/bookings", tags=["bookings"])


# --- Booked Appointments ---


@router.get("/appointments", response_model=list[BookingAppointmentOut])
def list_appointments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = (
        db.query(BookingAppointment)
        .filter(BookingAppointment.user_id == current_user.id)
        .order_by(BookingAppointment.starts_at.asc())
        .all()
    )
    return [BookingAppointmentOut.model_validate(i) for i in items]


@router.post(
    "/appointments",
    response_model=BookingAppointmentOut,
    status_code=status.HTTP_201_CREATED,
)
def create_appointment(
    payload: BookingAppointmentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    appt = BookingAppointment(
        user_id=current_user.id,
        title=payload.title.strip(),
        provider_name=payload.provider_name.strip(),
        category=payload.category.strip() or "fodrasz",
        location=payload.location.strip(),
        booking_url=payload.booking_url.strip(),
        starts_at=payload.starts_at,
        reminder_minutes_before=payload.reminder_minutes_before,
        status="confirmed",
        notes=payload.notes.strip(),
    )
    db.add(appt)
    db.commit()
    db.refresh(appt)
    return BookingAppointmentOut.model_validate(appt)


@router.patch("/appointments/{appointment_id}", response_model=BookingAppointmentOut)
def update_appointment(
    appointment_id: int,
    payload: BookingAppointmentUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    appt = (
        db.query(BookingAppointment)
        .filter(
            BookingAppointment.id == appointment_id,
            BookingAppointment.user_id == current_user.id,
        )
        .first()
    )
    if not appt:
        raise HTTPException(status_code=404, detail="Az időpont nem található.")

    if payload.title is not None:
        appt.title = payload.title.strip()
    if payload.provider_name is not None:
        appt.provider_name = payload.provider_name.strip()
    if payload.location is not None:
        appt.location = payload.location.strip()
    if payload.booking_url is not None:
        appt.booking_url = payload.booking_url.strip()
    if payload.starts_at is not None:
        appt.starts_at = payload.starts_at
    if payload.reminder_minutes_before is not None:
        appt.reminder_minutes_before = payload.reminder_minutes_before
    if payload.status is not None:
        appt.status = payload.status
    if payload.notes is not None:
        appt.notes = payload.notes.strip()

    db.commit()
    db.refresh(appt)
    return BookingAppointmentOut.model_validate(appt)


@router.delete(
    "/appointments/{appointment_id}", status_code=status.HTTP_204_NO_CONTENT
)
def delete_appointment(
    appointment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    appt = (
        db.query(BookingAppointment)
        .filter(
            BookingAppointment.id == appointment_id,
            BookingAppointment.user_id == current_user.id,
        )
        .first()
    )
    if not appt:
        raise HTTPException(status_code=404, detail="Az időpont nem található.")
    db.delete(appt)
    db.commit()


# --- Slot Watchers (e.g. Hairdresser, Dentist, Car Service) ---


@router.get("/watchers", response_model=list[SlotWatcherOut])
def list_watchers(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = (
        db.query(SlotWatcher)
        .filter(SlotWatcher.user_id == current_user.id)
        .order_by(SlotWatcher.created_at.desc())
        .all()
    )
    return [SlotWatcherOut.model_validate(i) for i in items]


@router.post(
    "/watchers",
    response_model=SlotWatcherOut,
    status_code=status.HTTP_201_CREATED,
)
def create_watcher(
    payload: SlotWatcherCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    watcher = SlotWatcher(
        user_id=current_user.id,
        name=payload.name.strip(),
        provider_name=payload.provider_name.strip(),
        category=payload.category.strip() or "fodrasz",
        booking_url=payload.booking_url.strip(),
        preferred_window=payload.preferred_window.strip(),
        check_interval_label=payload.check_interval_label.strip() or "30 percenként",
        is_active=payload.is_active,
    )
    db.add(watcher)
    db.commit()
    db.refresh(watcher)
    return SlotWatcherOut.model_validate(watcher)


@router.patch("/watchers/{watcher_id}", response_model=SlotWatcherOut)
def update_watcher(
    watcher_id: int,
    payload: SlotWatcherUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    watcher = (
        db.query(SlotWatcher)
        .filter(
            SlotWatcher.id == watcher_id,
            SlotWatcher.user_id == current_user.id,
        )
        .first()
    )
    if not watcher:
        raise HTTPException(status_code=404, detail="A figyelő nem található.")

    if payload.name is not None:
        watcher.name = payload.name.strip()
    if payload.provider_name is not None:
        watcher.provider_name = payload.provider_name.strip()
    if payload.booking_url is not None:
        watcher.booking_url = payload.booking_url.strip()
    if payload.preferred_window is not None:
        watcher.preferred_window = payload.preferred_window.strip()
    if payload.check_interval_label is not None:
        watcher.check_interval_label = payload.check_interval_label.strip()
    if payload.is_active is not None:
        watcher.is_active = payload.is_active

    db.commit()
    db.refresh(watcher)
    return SlotWatcherOut.model_validate(watcher)


@router.delete("/watchers/{watcher_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_watcher(
    watcher_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    watcher = (
        db.query(SlotWatcher)
        .filter(
            SlotWatcher.id == watcher_id,
            SlotWatcher.user_id == current_user.id,
        )
        .first()
    )
    if not watcher:
        raise HTTPException(status_code=404, detail="A figyelő nem található.")
    db.delete(watcher)
    db.commit()


# --- Trigger Időpont-GBrain check now ---


@router.post("/check-now", response_model=BookingCheckResultOut)
async def run_booking_check_now(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    agent = (
        db.query(Agent)
        .filter(Agent.user_id == current_user.id, Agent.category == "booking")
        .first()
    )
    if not agent:
        raise HTTPException(
            status_code=404,
            detail="Az Időpont-GBrain ügynök nem található.",
        )

    now = datetime.now(timezone.utc)
    watchers_count = (
        db.query(SlotWatcher)
        .filter(SlotWatcher.user_id == current_user.id, SlotWatcher.is_active.is_(True))
        .count()
    )
    upcoming_count = (
        db.query(BookingAppointment)
        .filter(
            BookingAppointment.user_id == current_user.id,
            BookingAppointment.status == "confirmed",
            BookingAppointment.starts_at >= now,
        )
        .count()
    )

    _, inbox_item = await execute_agent_run(
        db=db,
        agent=agent,
        user_id=current_user.id,
        trigger="manual",
    )

    return BookingCheckResultOut(
        checked_watchers=watchers_count,
        upcoming_appointments=upcoming_count,
        created_notifications=1,
        summary=inbox_item.summary,
        inbox_items=[InboxItemOut.model_validate(inbox_item)],
    )
