import httpx
from sqlalchemy.orm import Session

from app.models.db_models import InboxItem, SystemSetting
from app.services.settings_service import upsert_setting


NOTIFICATION_KEYS = {
    "notif_telegram_enabled",
    "notif_telegram_bot_token",
    "notif_telegram_chat_id",
    "notif_webhook_enabled",
    "notif_webhook_url",
    "notif_on_urgent",
    "notif_on_approval",
    "notif_on_reminders",
}


def get_notification_config(db: Session) -> dict:
    rows = db.query(SystemSetting).filter(SystemSetting.key.in_(NOTIFICATION_KEYS)).all()
    vals = {r.key: r.value for r in rows}

    def _b(key: str, default: bool) -> bool:
        raw = vals.get(key)
        if raw is None:
            return default
        return raw.lower() in ("1", "true", "yes", "on")

    return {
        "telegram_enabled": _b("notif_telegram_enabled", False),
        "telegram_bot_token": vals.get("notif_telegram_bot_token", ""),
        "telegram_chat_id": vals.get("notif_telegram_chat_id", ""),
        "webhook_enabled": _b("notif_webhook_enabled", False),
        "webhook_url": vals.get("notif_webhook_url", ""),
        "notify_on_urgent": _b("notif_on_urgent", True),
        "notify_on_approval": _b("notif_on_approval", True),
        "notify_on_reminders": _b("notif_on_reminders", True),
    }


def save_notification_config(db: Session, updates: dict) -> dict:
    mapping = {
        "telegram_enabled": "notif_telegram_enabled",
        "telegram_bot_token": "notif_telegram_bot_token",
        "telegram_chat_id": "notif_telegram_chat_id",
        "webhook_enabled": "notif_webhook_enabled",
        "webhook_url": "notif_webhook_url",
        "notify_on_urgent": "notif_on_urgent",
        "notify_on_approval": "notif_on_approval",
        "notify_on_reminders": "notif_on_reminders",
    }
    for field, key in mapping.items():
        if field in updates and updates[field] is not None:
            val = updates[field]
            str_val = "true" if val is True else "false" if val is False else str(val).strip()
            upsert_setting(db, key, str_val)
    return get_notification_config(db)


async def send_telegram_message(bot_token: str, chat_id: str, text: str) -> tuple[bool, str]:
    if not bot_token or not chat_id:
        return False, "Hiányzó Telegram Bot Token vagy Chat ID."
    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                url,
                json={"chat_id": chat_id, "text": text, "parse_mode": "HTML"},
            )
            if resp.is_success:
                return True, "Telegram üzenet sikeresen elküldve!"
            return False, f"Telegram API hiba ({resp.status_code}): {resp.text[:180]}"
    except Exception as exc:
        return False, f"Telegram hálózati hiba: {exc}"


async def send_webhook_message(webhook_url: str, payload: dict) -> tuple[bool, str]:
    if not webhook_url:
        return False, "Hiányzó Webhook URL."
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            # Compatible with both Discord webhooks (`content`) and generic JSON webhooks
            body = {
                "content": f"**{payload.get('title', 'G-Brain')}**\n{payload.get('summary', '')}",
                **payload,
            }
            resp = await client.post(webhook_url, json=body)
            if resp.is_success:
                return True, f"Webhook értesítés sikeresen elküldve (HTTP {resp.status_code})!"
            return False, f"Webhook hiba (HTTP {resp.status_code}): {resp.text[:180]}"
    except Exception as exc:
        return False, f"Webhook hálózati hiba: {exc}"


async def dispatch_inbox_push(db: Session, item: InboxItem) -> None:
    cfg = get_notification_config(db)
    should_send = False
    if item.severity == "urgent" and cfg["notify_on_urgent"]:
        should_send = True
    if item.requires_approval and cfg["notify_on_approval"]:
        should_send = True
    if item.agent_category == "booking" and cfg["notify_on_reminders"]:
        should_send = True

    if not should_send:
        return

    if cfg["telegram_enabled"] and cfg["telegram_bot_token"] and cfg["telegram_chat_id"]:
        icon = "🚨" if item.severity == "urgent" else "⚡" if item.requires_approval else "🧠"
        msg = (
            f"{icon} <b>G-Brain · {item.agent_name}</b>\n"
            f"<b>{item.title}</b>\n\n"
            f"{item.summary}"
        )
        if item.proposed_action:
            msg += f"\n\n✅ <i>Jóváhagyásra vár:</i> {item.proposed_action}"
        await send_telegram_message(cfg["telegram_bot_token"], cfg["telegram_chat_id"], msg)

    if cfg["webhook_enabled"] and cfg["webhook_url"]:
        await send_webhook_message(
            cfg["webhook_url"],
            {
                "source": "g-brain",
                "agent": item.agent_name,
                "severity": item.severity,
                "title": item.title,
                "summary": item.summary,
                "requires_approval": item.requires_approval,
                "proposed_action": item.proposed_action,
            },
        )
