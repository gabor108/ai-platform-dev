import json
import re
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.models.db_models import (
    Agent,
    AgentRun,
    BookingAppointment,
    DailyHabit,
    Flashcard,
    InboxItem,
    KnowledgeDoc,
    LearningGoal,
    MemoryRule,
    SlotWatcher,
    UsageLog,
)
from app.api.learning import seed_learning_defaults
from app.services.ai_provider import AIProviderService
from app.services.notifier import dispatch_inbox_push
from app.services.settings_service import get_runtime_provider_config


DEFAULT_AGENTS: list[dict] = [
    {
        "slug": "kod-gbrain",
        "name": "Kód-GBrain",
        "role": "Senior Fejlesztő & Code Review Agent",
        "category": "coding",
        "icon": "code",
        "accent": "indigo",
        "description": (
            "Átnézi a friss kódot, kiszűri a biztonsági és teljesítménybeli kockázatokat, "
            "és kész refaktor / teszt javaslatokat készít."
        ),
        "system_prompt": (
            "Te vagy a Kód-GBrain, Gábor személyes fejlesztő és code-review AI ügynöke. "
            "Mindig magyarul, tömören és akcióorientáltan jelentsd a talált hibákat, refaktor-lehetőségeket "
            "és konkrét kódlépéseket."
        ),
        "model": "qwen2.5-coder:14b",
        "schedule_label": "Git push / Manuális",
        "tools": ["git_diff", "code_review", "security_scan", "test_runner"],
        "requires_approval": True,
    },
    {
        "slug": "postas-gbrain",
        "name": "Postás-GBrain",
        "role": "E-mail, Naptár & Prioritás Asszisztens",
        "category": "email",
        "icon": "mail",
        "accent": "cyan",
        "description": (
            "Kiszűri a fontos leveleket a zajból, összefoglalja a sürgős teendőket, "
            "és kész válaszpiszkozatokat javasol jóváhagyásra."
        ),
        "system_prompt": (
            "Te vagy a Postás-GBrain, Gábor e-mail és naptár személyi asszisztense. "
            "Különítsd el a sürgős, döntést igénylő ügyeket a hírlevelektől, és írj rövid, udvarias választervezeteket."
        ),
        "model": "qwen2.5:7b",
        "schedule_label": "30 percenként",
        "tools": ["imap_readonly", "calendar_sync", "draft_reply", "telegram_alert"],
        "requires_approval": True,
    },
    {
        "slug": "penz-gbrain",
        "name": "Pénz-GBrain",
        "role": "Pénzügyi, Számla & Kiadásfigyelő Agent",
        "category": "finance",
        "icon": "wallet",
        "accent": "emerald",
        "description": (
            "Figyeli a számlákat, előfizetéseket és költségkereteket; azonnal jelez szokatlan terhelés "
            "vagy közelgő fizetési határidő esetén."
        ),
        "system_prompt": (
            "Te vagy a Pénz-GBrain, Gábor személyi pénzügyi elemző ügynöke. "
            "Kategorizáld a kiadásokat, szűrd ki a duplikált vagy szokatlan tételeket, és emeld ki a közelgő határidőket."
        ),
        "model": "deepseek-r1:32b",
        "schedule_label": "Naponta 08:00",
        "tools": ["invoice_parser", "budget_guard", "anomaly_detector"],
        "requires_approval": True,
    },
    {
        "slug": "orszem-gbrain",
        "name": "Őrszem-GBrain",
        "role": "Szerver, GPU & Infrastruktúra Figyelő",
        "category": "monitoring",
        "icon": "radar",
        "accent": "amber",
        "description": (
            "Ellenőrzi az otthoni AI szerver elérhetőségét, az API válaszidőket, "
            "a hibaarányt és a GPU/VRAM terhelést."
        ),
        "system_prompt": (
            "Te vagy az Őrszem-GBrain, Gábor infrastruktúra- és AI-szerver figyelő ügynöke. "
            "Jelents minden elérhetőségi, válaszidő- vagy erőforrás-anomáliát tömör diagnosztikával."
        ),
        "model": "qwen2.5:7b",
        "schedule_label": "15 percenként",
        "tools": ["health_probe", "gpu_telemetry", "rate_limit_audit", "push_alert"],
        "requires_approval": False,
    },
    {
        "slug": "idopont-gbrain",
        "name": "Időpont-GBrain",
        "role": "Időpontfoglaló & Emlékeztető Asszisztens",
        "category": "booking",
        "icon": "calendar",
        "accent": "violet",
        "description": (
            "Figyeli a kedvenc szolgáltatóid (pl. fodrász, orvos, szerviz) szabad időpontjait, "
            "foglalást javasol jóváhagyással, és időben szól a közelgő időpontjaidról."
        ),
        "system_prompt": (
            "Te vagy az Időpont-GBrain, Gábor személyi időpontfoglaló és naptár-emlékeztető AI ügynöke. "
            "Figyeld a megadott szolgáltatók szabad helyeit, egyeztesd a preferált idősávokkal, "
            "és mindig kérj jóváhagyást végleges foglalás előtt."
        ),
        "model": "qwen2.5:7b",
        "schedule_label": "30 percenként / Emlékeztető",
        "tools": ["slot_watcher", "calendar_booking", "reminder_push", "web_booking"],
        "requires_approval": True,
    },
    {
        "slug": "mentor-gbrain",
        "name": "Mentor-GBrain",
        "role": "Tanulási Coach, Kvíz & Szokás Mentor",
        "category": "learning",
        "icon": "graduation",
        "accent": "rose",
        "description": (
            "Napi 5 perces gyakorlati kihívásokat ad, figyeli az esedékes Spaced Repetition "
            "tanulókártyáidat, szokásaidat és heti fejlődési riportot készít."
        ),
        "system_prompt": (
            "Te vagy a Mentor-GBrain, Gábor személyi tanulási és fejlődési coach ügynöke. "
            "Lelkesítően, tömören és gyakorlatiasan segítsd a napi tanulást, kódolási kihívásokat és szokástartást."
        ),
        "model": "deepseek-r1:32b",
        "schedule_label": "Naponta 08:30",
        "tools": ["roadmap_planner", "quiz_generator", "spaced_repetition", "habit_coach"],
        "requires_approval": False,
    },
]


MOCK_SCENARIOS: dict[str, list[dict]] = {
    "coding": [
        {
            "title": "API rate-limit & JWT biztonsági ellenőrzés kész",
            "summary": "A G-Brain backend minden `/v1/*` végpontján aktív a kulcsonkénti rate limiting és a SHA-256 hash ellenőrzés. 1 javaslat: éles indulás előtt cseréld a `JWT_SECRET_KEY`-t 64 karakteres kulcsra.",
            "details": (
                "### Elemzett területek\n"
                "- `backend/app/core/security.py` — `scrypt` jelszóhash és `hmac.compare_digest` rendben.\n"
                "- `backend/app/api/openai_compat.py` — `X-RateLimit-*` fejlécek helyesen visszaadva.\n"
                "- **Teendő élesítéshez:** generálj új `JWT_SECRET_KEY`-t a `.env` fájlban és kapcsold be a Cloudflare Tunnel-t."
            ),
            "severity": "info",
            "proposed_action": "Automatikus biztonsági checklist generálása a `docs/deploy-checklist.md` fájlba",
        },
        {
            "title": "FastAPI async optimalizálási lehetőség észlelve",
            "summary": "A dashboard statisztika 6 külön SQL lekérdezést futtat; nagyobb forgalomnál egyetlen aggregált lekérdezéssel ~40% idő spórolható.",
            "details": (
                "### Refaktor javaslat\n"
                "Amint több tízezer `usage_logs` sor összegyűlik PostgreSQL-ben, érdemes `created_at DESC` indexet "
                "és összevont aggregációt alkalmazni a `/api/dashboard/stats` végponton."
            ),
            "severity": "warning",
            "proposed_action": "PostgreSQL migrációs index script előkészítése a `usage_logs` táblához",
        },
    ],
    "email": [
        {
            "title": "2 fontos üzenet kiemelve · 14 hírlevél kiszűrve (Demo)",
            "summary": "Érkezett egy szállítási értesítő a hamarosan érkező hardverről, valamint egy domain-megújítási emlékeztető. Válaszpiszkozat elkészítve.",
            "details": (
                "### Sürgős elemek (szimulált demo riport)\n"
                "1. **Futárszolgálat / Hardver rendelés** — várható kézbesítési ablak visszaigazolása szükséges.\n"
                "2. **Domain / Cloudflare beállítás** — DNS rekordok ellenőrzése az AI API publikálása előtt.\n\n"
                "> *Amint bekötöd az IMAP/Gmail MCP csatlakozót, a Postás-GBrain a valódi beérkező leveleidet dolgozza fel.*"
            ),
            "severity": "warning",
            "proposed_action": "Válaszpiszkozat mentése a hardver szállítási időpont megerősítéséhez",
        },
        {
            "title": "Reggeli naptár & fókusz blokk összefoglaló (Demo)",
            "summary": "Ma 2 szabad fejlesztői blokkod van (10:00–12:00 és 15:00–17:30). Javasolt prioritás: új AI szerver előkészítés.",
            "details": (
                "### Napi terv javaslat\n"
                "- **10:00–12:00:** G-Brain Agent integrációk és API-kulcs tesztelés.\n"
                "- **15:00–17:30:** Docker Compose + Cloudflare Tunnel előkészítése az érkező géphez."
            ),
            "severity": "info",
            "proposed_action": "Fókusz blokkok rögzítése a naptárban (jóváhagyás után)",
        },
    ],
    "finance": [
        {
            "title": "Közelgő felhő & előfizetés kiadás ellenőrzés (Demo)",
            "summary": "A havi fejlesztői/AI eszköz kiadásaid 18%-kal csökkenthetők, amint a saját erős gépen futó G-Brain kiváltja a külső API-előfizetéseket.",
            "details": (
                "### Pénzügyi megállapítások (szimulált demo riport)\n"
                "- **Külső AI előfizetések:** havi ~20–40 EUR megtakarítható lokális modellekkel.\n"
                "- **Közelgő számla:** domain + VPS/DNS megújítás várható a hónap végén.\n"
                "- **Szabály:** 50 000 Ft feletti szokatlan terhelésnél azonnali `urgent` riasztás aktív."
            ),
            "severity": "urgent",
            "proposed_action": "Havi költségkeret-riport exportálása és ismétlődő előfizetések megjelölése felülvizsgálatra",
        },
        {
            "title": "Számla-kategorizálás rendben, nincs anomália (Demo)",
            "summary": "Az elmúlt 7 nap tételei a beállított költségkereten belül maradtak, duplikált terhelés nem található.",
            "details": (
                "### Összefoglaló\n"
                "- Duplikált előfizetés: **0 db**\n"
                "- Költségkeret kihasználtság: **62%**\n"
                "- Következő automatikus ellenőrzés: holnap 08:00."
            ),
            "severity": "info",
            "proposed_action": "Heti pénzügyi összefoglaló archiválása",
        },
    ],
    "monitoring": [
        {
            "title": "G-Brain API & AI Motor állapot: Stabil (Demo mód)",
            "summary": "A backend `/health` végpont hibamentes, 0% hibaarány, és a jelenlegi gépedet 0% lokális AI terhelés éri. Kész az új GPU szerver csatlakoztatására.",
            "details": (
                "### Infrastruktúra ellenőrzés\n"
                "- Backend API: **Online (HTTP 200)**\n"
                "- AI Provider mód: **Mock (Demo)** — 0% helyi CPU/GPU terhelés\n"
                "- Ajánlás: az új gép érkezésekor állítsd `ollama` vagy `openai_compatible` módra a *Modellek & Szerver* oldalon."
            ),
            "severity": "info",
            "proposed_action": None,
        },
        {
            "title": "Válaszidő & API-kulcs audit rendben",
            "summary": "Minden aktív API-kulcs normál terhelés alatt működik, sikertelen autentikációs hullám nem volt.",
            "details": (
                "### Biztonsági telemetria\n"
                "- Rate limit túllépések: **0**\n"
                "- Gyanús 401/403 próbálkozások: **0**\n"
                "- Adatbázis kapcsolat: **Egészséges**"
            ),
            "severity": "info",
            "proposed_action": None,
        },
    ],
}


def slugify(text: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", text.lower()).strip("-")
    return cleaned[:48] or "custom-agent"


def seed_default_agents_and_inbox(db: Session, user_id: int) -> None:
    existing_agents = db.query(Agent).filter(Agent.user_id == user_id).all()
    existing_slugs = {a.slug for a in existing_agents}
    had_any_agent = len(existing_agents) > 0

    created_agents: dict[str, Agent] = {}
    for spec in DEFAULT_AGENTS:
        if spec["slug"] in existing_slugs:
            continue
        agent = Agent(
            user_id=user_id,
            slug=spec["slug"],
            name=spec["name"],
            role=spec["role"],
            category=spec["category"],
            icon=spec["icon"],
            accent=spec["accent"],
            description=spec["description"],
            system_prompt=spec["system_prompt"],
            model=spec["model"],
            schedule_label=spec["schedule_label"],
            tools_json=json.dumps(spec["tools"]),
            requires_approval=spec["requires_approval"],
            is_enabled=True,
            last_status="ok",
        )
        db.add(agent)
        db.flush()
        created_agents[spec["category"]] = agent

    # Seed starter booking watcher & upcoming example appointment if none exist yet
    if db.query(SlotWatcher).filter(SlotWatcher.user_id == user_id).count() == 0:
        db.add(
            SlotWatcher(
                user_id=user_id,
                name="Fodrászom — Szabad hely figyelés (példa)",
                provider_name="Barber Shop (saját fodrász)",
                category="fodrasz",
                booking_url="https://pelda-fodrasz.hu/idopontfoglalas",
                preferred_window="Hétköznap 16:30 után vagy szombat 09:00–12:00",
                check_interval_label="30 percenként",
                is_active=True,
                last_found_slot="Péntek 17:30 (szabad)",
            )
        )

    if db.query(BookingAppointment).filter(BookingAppointment.user_id == user_id).count() == 0:
        sample_start = (datetime.now(timezone.utc) + timedelta(hours=26)).replace(
            minute=0, second=0, microsecond=0
        )
        db.add(
            BookingAppointment(
                user_id=user_id,
                title="Fodrász — Hajvágás & szakálligazítás (példa)",
                provider_name="Barber Shop (saját fodrász)",
                category="fodrasz",
                location="Belváros, Fő utca 12.",
                booking_url="https://pelda-fodrasz.hu/idopontfoglalas",
                starts_at=sample_start,
                reminder_minutes_before=1440,
                status="confirmed",
                notes="Példa foglalás — szerkeszd vagy cseréld a saját időpontodra!",
            )
        )

    # Seed starter personal memory rules & knowledge doc if none exist yet
    if db.query(MemoryRule).filter(MemoryRule.user_id == user_id).count() == 0:
        starter_memories = [
            MemoryRule(
                user_id=user_id,
                title="Alapértelmezett nyelv & fejlesztői stílus",
                content="Mindig magyarul, tömören és gyakorlatiasan válaszolj, tiszta Python (FastAPI) és TypeScript (Next.js) kódpéldákkal.",
                category="coding",
                is_active=True,
            ),
            MemoryRule(
                user_id=user_id,
                title="Időpontfoglalási preferencia",
                content="Fodrász és személyes ügyintézés esetén hétköznap 16:30 után vagy szombat délelőtt a legjobb.",
                category="schedule",
                is_active=True,
            ),
            MemoryRule(
                user_id=user_id,
                title="Pénzügyi riasztási küszöb",
                content="50 000 Ft feletti szokatlan vagy ismétlődő terhelésnél azonnal sürgős értesítést kérek.",
                category="finance",
                is_active=True,
            ),
        ]
        db.add_all(starter_memories)

    if db.query(KnowledgeDoc).filter(KnowledgeDoc.user_id == user_id).count() == 0:
        sample_doc_content = (
            "# G-Brain Otthoni AI Szerver Terv\n\n"
            "- **Cél:** Saját erős GPU-s AI szerver futtatása otthon, publikus HTTPS elérés Cloudflare Tunnel-lel.\n"
            "- **Ajánlott kódoló modellek:** `qwen2.5-coder:32b`, `qwen2.5-coder:14b`, `deepseek-r1:32b`.\n"
            "- **Biztonság:** Nincs nyitott port az internetre, minden API-kulcs SHA-256 hash-elve tárolva.\n"
        )
        db.add(
            KnowledgeDoc(
                user_id=user_id,
                title="G-Brain AI Szerver & Architektúra Jegyzet",
                filename="g-brain-szerver-terv.md",
                category="architecture",
                content=sample_doc_content,
                tags_json=json.dumps(["g-brain", "szerver", "ollama", "cloudflare"]),
                char_count=len(sample_doc_content),
            )
        )

    # Seed 2 helpful starter inbox items only on brand-new user setup
    if not had_any_agent:
        finance_agent = created_agents.get("finance")
        coding_agent = created_agents.get("coding")

        if finance_agent:
            sample_fin = MOCK_SCENARIOS["finance"][0]
            db.add(
                InboxItem(
                    user_id=user_id,
                    agent_id=finance_agent.id,
                    agent_name=finance_agent.name,
                    agent_category=finance_agent.category,
                    title=sample_fin["title"],
                    summary=sample_fin["summary"],
                    details=sample_fin["details"],
                    severity=sample_fin["severity"],
                    requires_approval=True,
                    approval_status="pending",
                    proposed_action=sample_fin["proposed_action"],
                    is_read=False,
                )
            )

        if coding_agent:
            sample_code = MOCK_SCENARIOS["coding"][0]
            db.add(
                InboxItem(
                    user_id=user_id,
                    agent_id=coding_agent.id,
                    agent_name=coding_agent.name,
                    agent_category=coding_agent.category,
                    title=sample_code["title"],
                    summary=sample_code["summary"],
                    details=sample_code["details"],
                    severity=sample_code["severity"],
                    requires_approval=True,
                    approval_status="pending",
                    proposed_action=sample_code["proposed_action"],
                    is_read=False,
                )
            )

    seed_learning_defaults(db, user_id)
    db.commit()


async def execute_agent_run(
    db: Session,
    agent: Agent,
    user_id: int,
    trigger: str = "manual",
    instruction: str | None = None,
) -> tuple[AgentRun, InboxItem]:
    config = get_runtime_provider_config(db)
    started = time.perf_counter()

    title = f"{agent.name} ellenőrzés kész"
    summary = ""
    details = ""
    severity = "info"
    proposed_action: str | None = None
    tokens_used = 0
    prompt_tokens = 0
    completion_tokens = 0

    if config.ai_provider == "mock":
        if agent.category == "booking":
            now = datetime.now(timezone.utc)
            watchers = (
                db.query(SlotWatcher)
                .filter(SlotWatcher.user_id == user_id, SlotWatcher.is_active.is_(True))
                .all()
            )
            upcoming = (
                db.query(BookingAppointment)
                .filter(
                    BookingAppointment.user_id == user_id,
                    BookingAppointment.status == "confirmed",
                    BookingAppointment.starts_at >= now,
                )
                .order_by(BookingAppointment.starts_at.asc())
                .all()
            )
            watcher_lines = [
                f"- **{w.provider_name}** ({w.preferred_window}) — talált szabad hely: `{w.last_found_slot or 'Péntek 17:30'}`"
                for w in watchers
            ]
            upcoming_lines = []
            for appt in upcoming[:5]:
                dt = appt.starts_at
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                hours_left = max(1, int((dt - now).total_seconds() // 3600))
                upcoming_lines.append(
                    f"- **{appt.title}** ({appt.provider_name}) — ~{hours_left} óra múlva"
                )
            for w in watchers:
                w.last_checked_at = now
                if not w.last_found_slot:
                    w.last_found_slot = "Péntek 17:30 (szabad)"

            first_watcher = watchers[0] if watchers else None
            if first_watcher:
                title = f"Szabad időpont találat: {first_watcher.provider_name} ({first_watcher.last_found_slot or 'Péntek 17:30'})"
                summary = (
                    f"Az Időpont-GBrain {len(watchers)} aktív figyelőt és {len(upcoming)} közelgő foglalást ellenőrzött. "
                    f"A(z) {first_watcher.provider_name} szolgáltatónál van a preferenciádnak megfelelő szabad időpont!"
                )
                proposed_action = (
                    f"Időpont lefoglalása itt: {first_watcher.provider_name} — {first_watcher.last_found_slot or 'Péntek 17:30'}"
                    if agent.requires_approval
                    else None
                )
                severity = "warning"
            else:
                title = f"Közelgő időpont emlékeztető ({len(upcoming)} aktív foglalás)"
                summary = (
                    f"Jelenleg {len(upcoming)} közelgő időpontod van rögzítve. Adj hozzá szabad hely figyelőt az Időpontok oldalon!"
                )
                proposed_action = None
                severity = "info"

            details = (
                "### Figyelt szolgáltatók (szabad időpontok)\n"
                + ("\n".join(watcher_lines) if watcher_lines else "- Nincs aktív figyelő.")
                + "\n\n### Közelgő lefoglalt időpontjaid\n"
                + ("\n".join(upcoming_lines) if upcoming_lines else "- Nincs közelgő foglalás.")
                + "\n\n> *Amint az erős AI-gépen bekötjük a webes foglaló / Google Naptár MCP eszközt, az Időpont-GBrain valódi élő foglalási oldalakat is automatikusan figyel és jóváhagyásod után lefoglal.*"
            )
            if instruction and instruction.strip():
                title = f"Időpont-GBrain: {instruction.strip()[:72]}"
        elif agent.category == "learning":
            now = datetime.now(timezone.utc)
            today_str = now.strftime("%Y-%m-%d")
            cards = db.query(Flashcard).filter(Flashcard.user_id == user_id).all()
            due_count = sum(
                1
                for c in cards
                if (
                    c.next_review_at.replace(tzinfo=timezone.utc)
                    if c.next_review_at.tzinfo is None
                    else c.next_review_at
                )
                <= now
            )
            habits = (
                db.query(DailyHabit)
                .filter(DailyHabit.user_id == user_id, DailyHabit.is_active.is_(True))
                .all()
            )
            done_today = sum(1 for h in habits if h.last_completed_date == today_str)
            goals = db.query(LearningGoal).filter(LearningGoal.user_id == user_id).all()
            avg_prog = (
                int(round(sum(g.progress_percent for g in goals) / len(goals)))
                if goals
                else 0
            )
            title = f"Napi fejlődési helyzetkép · {due_count} kártya vár ismétlésre"
            summary = (
                f"Ma {done_today}/{len(habits)} napi szokás kész, a tanulási útvonalaid átlaga {avg_prog}%. "
                f"Szánj 5 percet a napi micro-kihívásra és az esedékes tanulókártyákra!"
            )
            details = (
                f"### Mentor-GBrain Napi Coach Riport\n"
                f"- **Esedékes tanulókártyák:** {due_count} / {len(cards)} db\n"
                f"- **Napi szokások ma:** {done_today} / {len(habits)} kipipálva\n"
                f"- **Aktív tanulási útvonalak:** {len(goals)} db (átlag: {avg_prog}%)\n\n"
                f"Nyisd meg a **Tanulás & Fejlődés (`/learning`)** oldalt a mai kihíváshoz!"
            )
            severity = "info"
            proposed_action = None
            if instruction and instruction.strip():
                title = f"Mentor-GBrain: {instruction.strip()[:72]}"
        else:
            scenarios = MOCK_SCENARIOS.get(agent.category)
            if scenarios:
                pick = scenarios[agent.run_count % len(scenarios)]
                title = pick["title"]
                summary = pick["summary"]
                details = pick["details"]
                severity = pick["severity"]
                proposed_action = pick["proposed_action"] if agent.requires_approval else None
                if instruction and instruction.strip():
                    title = f"{agent.name}: {instruction.strip()[:72]}"
                    summary = (
                        f"Egyedi utasítás feldolgozva ({agent.model} · Demo mód): "
                        f"{pick['summary']}"
                    )
            else:
                title = f"{agent.name} jelentés"
                summary = (
                    f"A(z) {agent.name} sikeresen lefutott"
                    + (f" a következő feladatra: „{instruction.strip()}”." if instruction else ".")
                )
                details = (
                    f"### Feladat összefoglaló\n"
                    f"- **Szerep:** {agent.role}\n"
                    f"- **Modell:** `{agent.model}`\n"
                    f"- **Állapot:** Demo módban ellenőrizve, kész az éles AI szerver csatlakoztatására."
                )
                severity = "info"
                proposed_action = (
                    f"Javasolt következő lépés végrehajtása ({agent.name})"
                    if agent.requires_approval
                    else None
                )

        prompt_tokens = 120
        completion_tokens = 165
        tokens_used = prompt_tokens + completion_tokens
        latency_ms = max(85, int((time.perf_counter() - started) * 1000) + 140)
    else:
        user_task = (
            instruction.strip()
            if instruction and instruction.strip()
            else f"Futtass egy gyors proaktív ellenőrzést a szerepköröd ({agent.role}) alapján, és adj tömör magyar összefoglalót."
        )
        llm_messages = [
            {
                "role": "system",
                "content": (
                    f"{agent.system_prompt}\n\n"
                    "Válaszolj strukturáltan magyarul. Az első sor legyen egy rövid cím, "
                    "utána egy 2-3 mondatos összefoglaló és konkrét javaslat."
                ),
            },
            {"role": "user", "content": user_task},
        ]
        result = await AIProviderService(config).chat(
            messages=llm_messages,
            model=agent.model or config.default_model,
            temperature=0.3,
        )
        lines = [line.strip() for line in result.content.splitlines() if line.strip()]
        title = (lines[0].lstrip("#* ").strip()[:140]) if lines else f"{agent.name} jelentés"
        summary = " ".join(lines[1:3])[:400] if len(lines) > 1 else result.content[:400]
        details = result.content
        severity = "warning" if agent.requires_approval else "info"
        proposed_action = (
            f"{agent.name} javasolt művelet jóváhagyása"
            if agent.requires_approval
            else None
        )
        prompt_tokens = result.prompt_tokens
        completion_tokens = result.completion_tokens
        tokens_used = prompt_tokens + completion_tokens
        latency_ms = result.latency_ms

    needs_approval = bool(agent.requires_approval and proposed_action)
    run_status = "needs_approval" if needs_approval else "completed"

    run = AgentRun(
        agent_id=agent.id,
        user_id=user_id,
        trigger=trigger,
        status=run_status,
        summary=summary,
        findings_count=1,
        latency_ms=latency_ms,
        tokens_used=tokens_used,
    )
    db.add(run)
    db.flush()

    inbox_item = InboxItem(
        user_id=user_id,
        agent_id=agent.id,
        agent_name=agent.name,
        agent_category=agent.category,
        run_id=run.id,
        title=title,
        summary=summary,
        details=details,
        severity=severity,
        requires_approval=needs_approval,
        approval_status="pending" if needs_approval else "none",
        proposed_action=proposed_action,
        is_read=False,
    )
    db.add(inbox_item)

    agent.run_count += 1
    agent.last_run_at = datetime.now(timezone.utc)
    agent.last_status = "alert" if needs_approval or severity in ("warning", "urgent") else "ok"

    db.add(
        UsageLog(
            user_id=user_id,
            api_key_name=f"Agent · {agent.name}",
            endpoint=f"/api/agents/{agent.id}/run",
            model=agent.model or config.default_model,
            provider=config.ai_provider,
            status_code=200,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=tokens_used,
            latency_ms=latency_ms,
            source="agent",
        )
    )

    db.commit()
    db.refresh(agent)
    db.refresh(run)
    db.refresh(inbox_item)

    try:
        await dispatch_inbox_push(db, inbox_item)
    except Exception:
        pass

    return run, inbox_item
