from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import ApiKey, Conversation, UsageLog, User
from app.schemas.schemas import (
    DailyUsagePoint,
    DashboardStatsResponse,
    ModelUsageShare,
    UsageLogOut,
)
from app.services.ai_provider import AIProviderService
from app.services.settings_service import get_runtime_provider_config

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/stats", response_model=DashboardStatsResponse)
async def get_dashboard_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    seven_days_ago = today_start - timedelta(days=6)

    total_requests = db.query(func.count(UsageLog.id)).scalar() or 0
    requests_today = (
        db.query(func.count(UsageLog.id))
        .filter(UsageLog.created_at >= today_start)
        .scalar()
        or 0
    )
    total_tokens = db.query(func.coalesce(func.sum(UsageLog.total_tokens), 0)).scalar() or 0
    avg_latency = db.query(func.coalesce(func.avg(UsageLog.latency_ms), 0)).scalar() or 0
    error_requests = (
        db.query(func.count(UsageLog.id)).filter(UsageLog.status_code >= 400).scalar() or 0
    )
    error_rate = round((error_requests / total_requests) * 100, 1) if total_requests else 0.0

    active_api_keys = (
        db.query(func.count(ApiKey.id))
        .filter(ApiKey.user_id == current_user.id, ApiKey.is_active.is_(True))
        .scalar()
        or 0
    )
    total_conversations = (
        db.query(func.count(Conversation.id))
        .filter(Conversation.user_id == current_user.id)
        .scalar()
        or 0
    )

    # 7-day series
    recent_week_logs = (
        db.query(UsageLog)
        .filter(UsageLog.created_at >= seven_days_ago)
        .order_by(UsageLog.created_at.asc())
        .all()
    )
    buckets: dict[str, dict[str, int]] = defaultdict(
        lambda: {"requests": 0, "tokens": 0, "latency_sum": 0}
    )
    for log in recent_week_logs:
        day_key = log.created_at.strftime("%Y-%m-%d")
        buckets[day_key]["requests"] += 1
        buckets[day_key]["tokens"] += log.total_tokens
        buckets[day_key]["latency_sum"] += log.latency_ms

    daily_series: list[DailyUsagePoint] = []
    for offset in range(7):
        day = (seven_days_ago + timedelta(days=offset)).strftime("%Y-%m-%d")
        b = buckets[day]
        avg_ms = int(b["latency_sum"] / b["requests"]) if b["requests"] else 0
        daily_series.append(
            DailyUsagePoint(
                date=day,
                requests=b["requests"],
                tokens=b["tokens"],
                avg_latency_ms=avg_ms,
            )
        )

    # Model breakdown
    model_rows = (
        db.query(
            UsageLog.model,
            func.count(UsageLog.id).label("req_count"),
            func.coalesce(func.sum(UsageLog.total_tokens), 0).label("tok_sum"),
        )
        .group_by(UsageLog.model)
        .order_by(func.count(UsageLog.id).desc())
        .limit(6)
        .all()
    )
    model_breakdown = [
        ModelUsageShare(model=row[0], requests=int(row[1]), tokens=int(row[2]))
        for row in model_rows
    ]

    recent_logs = (
        db.query(UsageLog)
        .order_by(UsageLog.created_at.desc())
        .limit(10)
        .all()
    )

    config = get_runtime_provider_config(db)
    telemetry = await AIProviderService(config).get_telemetry()

    return DashboardStatsResponse(
        total_requests=int(total_requests),
        requests_today=int(requests_today),
        total_tokens=int(total_tokens),
        avg_latency_ms=int(round(avg_latency)),
        error_rate_percent=error_rate,
        active_api_keys=int(active_api_keys),
        total_conversations=int(total_conversations),
        daily_series=daily_series,
        model_breakdown=model_breakdown,
        telemetry=telemetry,
        recent_logs=[UsageLogOut.model_validate(item) for item in recent_logs],
    )


@router.get("/logs", response_model=list[UsageLogOut])
def list_usage_logs(
    limit: int = Query(default=100, ge=1, le=500),
    model: str | None = Query(default=None),
    source: str | None = Query(default=None),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(UsageLog)
    if model:
        query = query.filter(UsageLog.model == model)
    if source:
        query = query.filter(UsageLog.source == source)

    logs = query.order_by(UsageLog.created_at.desc()).limit(limit).all()
    return [UsageLogOut.model_validate(item) for item in logs]
