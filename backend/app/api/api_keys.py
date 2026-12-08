from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import generate_api_key, get_current_user
from app.models.db_models import ApiKey, User
from app.schemas.schemas import ApiKeyCreate, ApiKeyCreateResponse, ApiKeyOut, ApiKeyUpdate

router = APIRouter(prefix="/api/keys", tags=["api-keys"])


@router.get("", response_model=list[ApiKeyOut])
def list_api_keys(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    keys = (
        db.query(ApiKey)
        .filter(ApiKey.user_id == current_user.id)
        .order_by(ApiKey.created_at.desc())
        .all()
    )
    return [ApiKeyOut.model_validate(k) for k in keys]


@router.post("", response_model=ApiKeyCreateResponse, status_code=status.HTTP_201_CREATED)
def create_api_key(
    payload: ApiKeyCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    raw_secret, prefix, key_hash = generate_api_key()
    expires_at = None
    if payload.expires_in_days is not None:
        expires_at = datetime.now(timezone.utc) + timedelta(days=payload.expires_in_days)

    api_key = ApiKey(
        user_id=current_user.id,
        name=payload.name.strip(),
        key_prefix=prefix,
        key_hash=key_hash,
        rate_limit_per_min=payload.rate_limit_per_min,
        expires_at=expires_at,
    )
    db.add(api_key)
    db.commit()
    db.refresh(api_key)

    return ApiKeyCreateResponse(
        **ApiKeyOut.model_validate(api_key).model_dump(),
        secret_key=raw_secret,
    )


@router.patch("/{key_id}", response_model=ApiKeyOut)
def update_api_key(
    key_id: int,
    payload: ApiKeyUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    api_key = (
        db.query(ApiKey)
        .filter(ApiKey.id == key_id, ApiKey.user_id == current_user.id)
        .first()
    )
    if not api_key:
        raise HTTPException(status_code=404, detail="Az API-kulcs nem található.")

    if payload.name is not None:
        api_key.name = payload.name.strip()
    if payload.rate_limit_per_min is not None:
        api_key.rate_limit_per_min = payload.rate_limit_per_min
    if payload.is_active is not None:
        api_key.is_active = payload.is_active

    db.commit()
    db.refresh(api_key)
    return ApiKeyOut.model_validate(api_key)


@router.delete("/{key_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_api_key(
    key_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    api_key = (
        db.query(ApiKey)
        .filter(ApiKey.id == key_id, ApiKey.user_id == current_user.id)
        .first()
    )
    if not api_key:
        raise HTTPException(status_code=404, detail="Az API-kulcs nem található.")

    db.delete(api_key)
    db.commit()
