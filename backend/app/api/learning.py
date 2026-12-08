import json
import re
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import (
    DailyChallenge,
    DailyHabit,
    Flashcard,
    KnowledgeDoc,
    LearningGoal,
    User,
)
from app.schemas.schemas import (
    DailyChallengeOut,
    DailyChallengeSubmitRequest,
    DailyHabitCreate,
    DailyHabitOut,
    FlashcardCreate,
    FlashcardOut,
    FlashcardReviewRequest,
    LearningGoalCreate,
    LearningGoalOut,
    LearningGoalUpdate,
    LearningSummaryOut,
    MilestoneItem,
)
from app.services.ai_provider import AIProviderService
from app.services.settings_service import get_runtime_provider_config

router = APIRouter(prefix="/api/learning", tags=["learning-and-growth"])


CHALLENGE_POOL: list[dict[str, str]] = [
    {
        "topic": "FastAPI & Async Biztonság",
        "question": (
            "Miért veszélyes egy `async def` FastAPI végponton belül szinkron `time.sleep(5)` vagy blokkoló "
            "`requests.get(...)` hívást futtatni, és hogyan javítanád ki?"
        ),
        "hint": "Gondolj a Python `asyncio` event loop működésére és az `httpx.AsyncClient`-re.",
        "sample_solution": (
            "A blokkoló hívás megállítja a teljes asyncio event loop-ot, így egyetlen lassú kérés az összes többi "
            "párhuzamos felhasználót is megakasztja. Megoldás: használjunk `httpx.AsyncClient`-et és `await asyncio.sleep(...)`-et, "
            "vagy definiáljuk sima `def` végpontként, hogy a FastAPI threadpool-ban futtassa."
        ),
    },
    {
        "topic": "Docker & Szerverbiztonság",
        "question": (
            "Miért jobb Cloudflare Tunnel-t (vagy VPN-t) használni az otthoni AI szervered publikálásához, "
            "mint egyszerűen kinyitni a routeren a 11434-es (Ollama) és 8000-es portot?"
        ),
        "hint": "Gondolj a kifelé épített kapcsolatra, a DDoS-védelemre és az Ollama hitelesítés hiányára.",
        "sample_solution": (
            "Az Ollama alapértelmezésben nem kér API-kulcsot, így nyitott 11434-es portnál bárki használhatná a GPU-dat. "
            "A Cloudflare Tunnel kifelé épít titkosított kapcsolatot (nincs nyitott bejövő port), HTTPS-t és alap DDoS-védelmet ad, "
            "az Ollama pedig kizárólag a FastAPI gateway mögött, belső hálózaton érhető el."
        ),
    },
    {
        "topic": "PostgreSQL & Indexelés",
        "question": (
            "A `usage_logs` tábládban 5 millió sor van, és gyakran szűrsz `model` szerint időrendben (`created_at DESC`). "
            "Milyen indexet érdemes létrehozni, és miért jobb a kompozit index két külön indexnél?"
        ),
        "hint": "Gondolj az oszlopok sorrendjére egy `(model, created_at DESC)` B-tree indexben.",
        "sample_solution": (
            "Egy `CREATE INDEX idx_usage_logs_model_created ON usage_logs (model, created_at DESC);` kompozit index a legjobb: "
            "először leszűkíti a sorokat az adott modellre, majd már eleve időrendben olvassa ki a legfrissebbeket külön rendezés (Sort) nélkül."
        ),
    },
    {
        "topic": "Lokális LLM & Kvantálás",
        "question": (
            "Mit jelent a `Q4_K_M` jelölés egy lokális modellnél (pl. `qwen2.5-coder:32b`), és milyen kompromisszumot "
            "hoz a VRAM-igény és a válaszminőség között?"
        ),
        "hint": "Hasonlítsd össze a 16-bites (FP16) és a 4-bites súlytárolást.",
        "sample_solution": (
            "A `Q4_K_M` 4-bites K-quantization (medium) tömörítést jelent: a 16-bites súlyokhoz képest közel negyedére "
            "csökkenti a VRAM-igényt és gyorsítja a token-generálást, miközben a kódolási és szövegértési minőség ~97–99%-át megőrzi."
        ),
    },
]


def _today_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _to_goal_out(goal: LearningGoal) -> LearningGoalOut:
    try:
        raw = json.loads(goal.milestones_json) if goal.milestones_json else []
    except Exception:
        raw = []
    milestones = [MilestoneItem(**m) for m in raw]
    return LearningGoalOut(
        id=goal.id,
        title=goal.title,
        category=goal.category,
        description=goal.description,
        milestones=milestones,
        progress_percent=goal.progress_percent,
        streak_days=goal.streak_days,
        last_studied_at=goal.last_studied_at,
        created_at=goal.created_at,
    )


def _to_card_out(card: Flashcard) -> FlashcardOut:
    now = datetime.now(timezone.utc)
    nxt = card.next_review_at
    if nxt.tzinfo is None:
        nxt = nxt.replace(tzinfo=timezone.utc)
    return FlashcardOut(
        id=card.id,
        goal_id=card.goal_id,
        topic=card.topic,
        front=card.front,
        back=card.back,
        box=card.box,
        review_count=card.review_count,
        next_review_at=nxt,
        last_reviewed_at=card.last_reviewed_at,
        is_due=(nxt <= now),
        created_at=card.created_at,
    )


def _to_habit_out(habit: DailyHabit) -> DailyHabitOut:
    today = _today_str()
    return DailyHabitOut(
        id=habit.id,
        title=habit.title,
        category=habit.category,
        target_label=habit.target_label,
        streak_days=habit.streak_days,
        total_completions=habit.total_completions,
        last_completed_date=habit.last_completed_date,
        completed_today=(habit.last_completed_date == today),
        is_active=habit.is_active,
        created_at=habit.created_at,
    )


def seed_learning_defaults(db: Session, user_id: int) -> None:
    if db.query(LearningGoal).filter(LearningGoal.user_id == user_id).count() == 0:
        goals = [
            LearningGoal(
                user_id=user_id,
                title="Python, FastAPI & Saját AI Backend mesterfok",
                category="coding",
                description="Modern async Python, OpenAI-kompatibilis gateway, RAG és több-ügynökös architektúra.",
                milestones_json=json.dumps(
                    [
                        {"id": "m1", "title": "FastAPI + SQLAlchemy + JWT alapok", "done": True},
                        {"id": "m2", "title": "OpenAI-kompatibilis SSE streaming végpont", "done": True},
                        {"id": "m3", "title": "Multi-Agent + Human-in-the-Loop workflow", "done": True},
                        {"id": "m4", "title": "Vektoros RAG (embeddings + pgvector) bekötése", "done": False},
                        {"id": "m5", "title": "Valódi MCP eszközök (GitHub, Gmail, Naptár)", "done": False},
                    ]
                ),
                progress_percent=60,
                streak_days=3,
            ),
            LearningGoal(
                user_id=user_id,
                title="Linux Szerver, Docker & Lokális GPU LLM Üzemeltetés",
                category="infra",
                description="Az érkező erős AI-gép biztonságos üzemeltetése Ubuntu Server + Docker + Cloudflare Tunnel stackkel.",
                milestones_json=json.dumps(
                    [
                        {"id": "i1", "title": "Docker Compose multi-container felépítés", "done": True},
                        {"id": "i2", "title": "Ubuntu Server + NVIDIA Container Toolkit telepítés", "done": False},
                        {"id": "i3", "title": "Ollama / vLLM modell-optimalizálás (Qwen 2.5 Coder)", "done": False},
                        {"id": "i4", "title": "Cloudflare Tunnel + saját domain HTTPS élesítés", "done": False},
                    ]
                ),
                progress_percent=25,
                streak_days=1,
            ),
        ]
        db.add_all(goals)

    if db.query(Flashcard).filter(Flashcard.user_id == user_id).count() == 0:
        now = datetime.now(timezone.utc)
        cards = [
            Flashcard(
                user_id=user_id,
                topic="FastAPI",
                front="Miért hash-eljük SHA-256-tal az API-kulcsokat az adatbázisban ahelyett, hogy sima szövegként tárolnánk őket?",
                back="Ha az adatbázis valaha kiszivárogna, a hash-ből nem nyerhető vissza az eredeti API-kulcs; bejövő kérésnél a kulcs hash-ét hasonlítjuk össze.",
                box=1,
                next_review_at=now - timedelta(minutes=5),
            ),
            Flashcard(
                user_id=user_id,
                topic="Lokális LLM",
                front="Mit jelent a Q4_K_M kvantálás egy 32B-s modellnél?",
                back="4-bites súlytömörítés (K-quant medium): ~75%-kal kevesebb VRAM-ot kér az FP16-hoz képest, miközben a válaszminőség ~97–99%-át megtartja.",
                box=1,
                next_review_at=now - timedelta(minutes=5),
            ),
            Flashcard(
                user_id=user_id,
                topic="Hálózat & Biztonság",
                front="Miért biztonságosabb a Cloudflare Tunnel az otthoni port-forwardingnál?",
                back="A szerver kifelé épít titkosított kapcsolatot, így nincs nyitott bejövő port a routeren, nem látszik az otthoni IP-cím, és automatikus HTTPS-t kapsz.",
                box=1,
                next_review_at=now - timedelta(minutes=5),
            ),
            Flashcard(
                user_id=user_id,
                topic="AI Architektúra",
                front="Mi az a Human-in-the-Loop (HITL) jóváhagyási kapu az AI ügynököknél?",
                back="Kritikus műveletek (pl. időpont lefoglalása, e-mail kiküldése, pénzügyi lépés) előtt az ügynök megáll és a felhasználó jóváhagyását kéri.",
                box=2,
                next_review_at=now - timedelta(minutes=5),
            ),
        ]
        db.add_all(cards)

    if db.query(DailyHabit).filter(DailyHabit.user_id == user_id).count() == 0:
        habits = [
            DailyHabit(
                user_id=user_id,
                title="30 perc fókuszált kódolás / saját projekt",
                category="coding",
                target_label="Napi 30 perc",
                streak_days=3,
                total_completions=3,
            ),
            DailyHabit(
                user_id=user_id,
                title="Napi G-Brain micro-kihívás & 5 kártya",
                category="learning",
                target_label="Napi 5 perc",
                streak_days=1,
                total_completions=1,
            ),
            DailyHabit(
                user_id=user_id,
                title="Angol tech cikk vagy dokumentáció olvasás",
                category="language",
                target_label="Napi 15 perc",
                streak_days=2,
                total_completions=2,
            ),
            DailyHabit(
                user_id=user_id,
                title="Mozgás / edzés / séta",
                category="health",
                target_label="Napi 45 perc",
                streak_days=1,
                total_completions=1,
            ),
        ]
        db.add_all(habits)

    if db.query(DailyChallenge).filter(DailyChallenge.user_id == user_id).count() == 0:
        first = CHALLENGE_POOL[0]
        db.add(
            DailyChallenge(
                user_id=user_id,
                topic=first["topic"],
                question=first["question"],
                hint=first["hint"],
                sample_solution=first["sample_solution"],
                status="open",
            )
        )

    db.commit()


# --- Summary ---


@router.get("/summary", response_model=LearningSummaryOut)
def get_learning_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    today = _today_str()
    goals = db.query(LearningGoal).filter(LearningGoal.user_id == current_user.id).all()
    cards = db.query(Flashcard).filter(Flashcard.user_id == current_user.id).all()
    habits = (
        db.query(DailyHabit)
        .filter(DailyHabit.user_id == current_user.id, DailyHabit.is_active.is_(True))
        .all()
    )
    completed_ch = (
        db.query(DailyChallenge)
        .filter(
            DailyChallenge.user_id == current_user.id,
            DailyChallenge.status == "completed",
        )
        .count()
    )

    due_cards = 0
    for c in cards:
        nxt = c.next_review_at
        if nxt.tzinfo is None:
            nxt = nxt.replace(tzinfo=timezone.utc)
        if nxt <= now:
            due_cards += 1

    avg_prog = (
        int(round(sum(g.progress_percent for g in goals) / len(goals)))
        if goals
        else 0
    )
    habits_done = sum(1 for h in habits if h.last_completed_date == today)
    best_streak = max([h.streak_days for h in habits] + [g.streak_days for g in goals] + [0])

    return LearningSummaryOut(
        total_goals=len(goals),
        avg_goal_progress=avg_prog,
        due_flashcards=due_cards,
        total_flashcards=len(cards),
        habits_done_today=habits_done,
        total_habits=len(habits),
        best_streak=best_streak,
        completed_challenges=completed_ch,
    )


# --- Learning Goals / Roadmaps ---


@router.get("/goals", response_model=list[LearningGoalOut])
def list_goals(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goals = (
        db.query(LearningGoal)
        .filter(LearningGoal.user_id == current_user.id)
        .order_by(LearningGoal.id.asc())
        .all()
    )
    return [_to_goal_out(g) for g in goals]


@router.post("/goals", response_model=LearningGoalOut, status_code=status.HTTP_201_CREATED)
def create_goal(
    payload: LearningGoalCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    milestones = [
        {"id": f"m{idx+1}", "title": m.strip(), "done": False}
        for idx, m in enumerate(payload.milestones)
        if m.strip()
    ]
    goal = LearningGoal(
        user_id=current_user.id,
        title=payload.title.strip(),
        category=payload.category.strip() or "coding",
        description=payload.description.strip(),
        milestones_json=json.dumps(milestones),
        progress_percent=0,
        streak_days=1,
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return _to_goal_out(goal)


@router.patch("/goals/{goal_id}", response_model=LearningGoalOut)
def update_goal(
    goal_id: int,
    payload: LearningGoalUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = (
        db.query(LearningGoal)
        .filter(LearningGoal.id == goal_id, LearningGoal.user_id == current_user.id)
        .first()
    )
    if not goal:
        raise HTTPException(status_code=404, detail="A tanulási útvonal nem található.")

    if payload.title is not None:
        goal.title = payload.title.strip()
    if payload.description is not None:
        goal.description = payload.description.strip()
    if payload.milestones is not None:
        ms_dicts = [m.model_dump() for m in payload.milestones]
        goal.milestones_json = json.dumps(ms_dicts)
        total = len(ms_dicts)
        done = sum(1 for m in ms_dicts if m.get("done"))
        goal.progress_percent = int(round((done / total) * 100)) if total else 0
        goal.last_studied_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(goal)
    return _to_goal_out(goal)


@router.delete("/goals/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(
    goal_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    goal = (
        db.query(LearningGoal)
        .filter(LearningGoal.id == goal_id, LearningGoal.user_id == current_user.id)
        .first()
    )
    if not goal:
        raise HTTPException(status_code=404, detail="A tanulási útvonal nem található.")
    db.delete(goal)
    db.commit()


# --- Spaced Repetition Flashcards ---


@router.get("/flashcards", response_model=list[FlashcardOut])
def list_flashcards(
    due_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cards = (
        db.query(Flashcard)
        .filter(Flashcard.user_id == current_user.id)
        .order_by(Flashcard.next_review_at.asc())
        .all()
    )
    out = [_to_card_out(c) for c in cards]
    if due_only:
        out = [c for c in out if c.is_due]
    return out


@router.post("/flashcards", response_model=FlashcardOut, status_code=status.HTTP_201_CREATED)
def create_flashcard(
    payload: FlashcardCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    card = Flashcard(
        user_id=current_user.id,
        goal_id=payload.goal_id,
        topic=payload.topic.strip(),
        front=payload.front.strip(),
        back=payload.back.strip(),
        box=1,
        next_review_at=datetime.now(timezone.utc),
    )
    db.add(card)
    db.commit()
    db.refresh(card)
    return _to_card_out(card)


@router.post("/flashcards/{card_id}/review", response_model=FlashcardOut)
def review_flashcard(
    card_id: int,
    payload: FlashcardReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    card = (
        db.query(Flashcard)
        .filter(Flashcard.id == card_id, Flashcard.user_id == current_user.id)
        .first()
    )
    if not card:
        raise HTTPException(status_code=404, detail="A tanulókártya nem található.")

    now = datetime.now(timezone.utc)
    if payload.rating == "hard":
        card.box = 1
        days = 1
    elif payload.rating == "good":
        card.box = min(5, card.box + 1)
        days = 2 ** (card.box - 1)
    else:  # easy
        card.box = min(5, card.box + 2)
        days = 2 ** card.box

    card.review_count += 1
    card.last_reviewed_at = now
    card.next_review_at = now + timedelta(days=days)
    db.commit()
    db.refresh(card)
    return _to_card_out(card)


@router.delete("/flashcards/{card_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_flashcard(
    card_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    card = (
        db.query(Flashcard)
        .filter(Flashcard.id == card_id, Flashcard.user_id == current_user.id)
        .first()
    )
    if not card:
        raise HTTPException(status_code=404, detail="A tanulókártya nem található.")
    db.delete(card)
    db.commit()


@router.post(
    "/flashcards/generate-from-doc/{doc_id}",
    response_model=list[FlashcardOut],
    status_code=status.HTTP_201_CREATED,
)
async def generate_flashcards_from_doc(
    doc_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = (
        db.query(KnowledgeDoc)
        .filter(KnowledgeDoc.id == doc_id, KnowledgeDoc.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="A dokumentum nem található.")

    config = get_runtime_provider_config(db)
    generated_pairs: list[tuple[str, str]] = []

    if config.ai_provider != "mock":
        try:
            prompt = (
                "Készíts 3 tömör magyar tanulókártyát (Kérdés / Válasz) az alábbi dokumentumból! "
                "Válaszolj pontosan JSON tömb formátumban: "
                '[{"front": "...", "back": "..."}]\n\n'
                f"Cím: {doc.title}\nTartalom:\n{doc.content[:3500]}"
            )
            res = await AIProviderService(config).chat(
                messages=[{"role": "user", "content": prompt}],
                model=config.default_model,
                temperature=0.3,
            )
            match = re.search(r"\[[\s\S]*\]", res.content)
            if match:
                parsed = json.loads(match.group(0))
                for item in parsed[:4]:
                    if item.get("front") and item.get("back"):
                        generated_pairs.append((str(item["front"]), str(item["back"])))
        except Exception:
            generated_pairs = []

    # Smart deterministic extraction for Mock mode or fallback
    if not generated_pairs:
        bullet_lines = [
            line.lstrip("-*• ").strip()
            for line in doc.content.splitlines()
            if line.strip().startswith(("-", "*", "•")) and len(line.strip()) > 15
        ]
        for line in bullet_lines[:3]:
            if ":" in line:
                k, v = line.split(":", 1)
                clean_k = k.replace("**", "").strip()
                clean_v = v.replace("**", "").strip()
                generated_pairs.append(
                    (f"Mit tartalmaz a(z) „{doc.title}” dokumentum erről: {clean_k}?", clean_v)
                )
        if not generated_pairs:
            snippet = " ".join(doc.content.split())[:220]
            generated_pairs.append(
                (f"Mi a fő lényege a(z) „{doc.title}” jegyzetnek?", snippet)
            )
            generated_pairs.append(
                (
                    f"Milyen kulcskifejezések / technológiák szerepelnek a(z) „{doc.title}” dokumentumban?",
                    f"Fájlnév: {doc.filename} · Tartalom kivonat: {snippet[:140]}...",
                )
            )

    now = datetime.now(timezone.utc)
    created_cards: list[Flashcard] = []
    for front, back in generated_pairs[:4]:
        card = Flashcard(
            user_id=current_user.id,
            topic=doc.title[:60],
            front=front,
            back=back,
            box=1,
            next_review_at=now,
        )
        db.add(card)
        db.flush()
        created_cards.append(card)

    db.commit()
    return [_to_card_out(c) for c in created_cards]


# --- Daily Habits ---


@router.get("/habits", response_model=list[DailyHabitOut])
def list_habits(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    habits = (
        db.query(DailyHabit)
        .filter(DailyHabit.user_id == current_user.id)
        .order_by(DailyHabit.id.asc())
        .all()
    )
    return [_to_habit_out(h) for h in habits]


@router.post("/habits", response_model=DailyHabitOut, status_code=status.HTTP_201_CREATED)
def create_habit(
    payload: DailyHabitCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    habit = DailyHabit(
        user_id=current_user.id,
        title=payload.title.strip(),
        category=payload.category.strip() or "learning",
        target_label=payload.target_label.strip() or "Napi 30 perc",
    )
    db.add(habit)
    db.commit()
    db.refresh(habit)
    return _to_habit_out(habit)


@router.post("/habits/{habit_id}/toggle-today", response_model=DailyHabitOut)
def toggle_habit_today(
    habit_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    habit = (
        db.query(DailyHabit)
        .filter(DailyHabit.id == habit_id, DailyHabit.user_id == current_user.id)
        .first()
    )
    if not habit:
        raise HTTPException(status_code=404, detail="A szokás nem található.")

    today = _today_str()
    if habit.last_completed_date == today:
        habit.last_completed_date = None
        habit.streak_days = max(0, habit.streak_days - 1)
        habit.total_completions = max(0, habit.total_completions - 1)
    else:
        habit.last_completed_date = today
        habit.streak_days += 1
        habit.total_completions += 1

    db.commit()
    db.refresh(habit)
    return _to_habit_out(habit)


@router.delete("/habits/{habit_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_habit(
    habit_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    habit = (
        db.query(DailyHabit)
        .filter(DailyHabit.id == habit_id, DailyHabit.user_id == current_user.id)
        .first()
    )
    if not habit:
        raise HTTPException(status_code=404, detail="A szokás nem található.")
    db.delete(habit)
    db.commit()


# --- Daily Micro-Challenge ---


@router.get("/challenge/today", response_model=DailyChallengeOut)
def get_today_challenge(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    latest = (
        db.query(DailyChallenge)
        .filter(DailyChallenge.user_id == current_user.id)
        .order_by(DailyChallenge.created_at.desc())
        .first()
    )
    if not latest:
        pick = CHALLENGE_POOL[0]
        latest = DailyChallenge(
            user_id=current_user.id,
            topic=pick["topic"],
            question=pick["question"],
            hint=pick["hint"],
            sample_solution=pick["sample_solution"],
            status="open",
        )
        db.add(latest)
        db.commit()
        db.refresh(latest)
    return DailyChallengeOut.model_validate(latest)


@router.post("/challenge/new", response_model=DailyChallengeOut, status_code=status.HTTP_201_CREATED)
def generate_new_challenge(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    count = (
        db.query(DailyChallenge)
        .filter(DailyChallenge.user_id == current_user.id)
        .count()
    )
    pick = CHALLENGE_POOL[count % len(CHALLENGE_POOL)]
    ch = DailyChallenge(
        user_id=current_user.id,
        topic=pick["topic"],
        question=pick["question"],
        hint=pick["hint"],
        sample_solution=pick["sample_solution"],
        status="open",
    )
    db.add(ch)
    db.commit()
    db.refresh(ch)
    return DailyChallengeOut.model_validate(ch)


@router.post("/challenge/{challenge_id}/submit", response_model=DailyChallengeOut)
async def submit_challenge_answer(
    challenge_id: int,
    payload: DailyChallengeSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ch = (
        db.query(DailyChallenge)
        .filter(
            DailyChallenge.id == challenge_id,
            DailyChallenge.user_id == current_user.id,
        )
        .first()
    )
    if not ch:
        raise HTTPException(status_code=404, detail="A napi kihívás nem található.")

    answer = payload.answer.strip()
    config = get_runtime_provider_config(db)

    if config.ai_provider == "mock":
        sol_words = {
            w.lower()
            for w in re.findall(r"[a-zA-Z0-9áéíóöőúüű]{4,}", ch.sample_solution)
        }
        ans_words = {
            w.lower() for w in re.findall(r"[a-zA-Z0-9áéíóöőúüű]{4,}", answer)
        }
        overlap = len(sol_words.intersection(ans_words))
        base_score = min(98, max(58, 55 + overlap * 9 + min(15, len(answer) // 15)))
        feedback = (
            f"**Mentor-GBrain értékelés ({base_score}/100):**\n\n"
            + (
                "Nagyon erős, lényegre törő válasz! Jól látod a technikai összefüggéseket."
                if base_score >= 80
                else "Jó irányba indultál el! Nézd meg az alábbi mintamegoldást a kulcsrészletekért, és érdemes elmenteni belőle egy tanulókártyát."
            )
            + f"\n\n**Mintamegoldás összehasonlításhoz:**\n{ch.sample_solution}"
        )
        score = base_score
    else:
        res = await AIProviderService(config).chat(
            messages=[
                {
                    "role": "system",
                    "content": (
                        "Te vagy a Mentor-GBrain, Gábor személyes tech mentora. Értékeld magyarul röviden "
                        "a választ 0-100 skálán (első sorban írd ki a számot), majd adj építő visszajelzést."
                    ),
                },
                {
                    "role": "user",
                    "content": f"Kérdés: {ch.question}\nMintamegoldás: {ch.sample_solution}\nGábor válasza: {answer}",
                },
            ],
            model=config.default_model,
            temperature=0.3,
        )
        m = re.search(r"\b(\d{1,3})\b", res.content)
        score = min(100, max(40, int(m.group(1)))) if m else 82
        feedback = res.content

    ch.user_answer = answer
    ch.ai_feedback = feedback
    ch.score = score
    ch.status = "completed"
    db.commit()
    db.refresh(ch)
    return DailyChallengeOut.model_validate(ch)
