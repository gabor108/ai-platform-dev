import json

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.db_models import KnowledgeDoc, MemoryRule, User
from app.schemas.schemas import (
    KnowledgeDocCreate,
    KnowledgeDocOut,
    MemoryRuleCreate,
    MemoryRuleOut,
    MemoryRuleUpdate,
)

router = APIRouter(prefix="/api/knowledge", tags=["knowledge-and-memory"])


def _to_doc_out(doc: KnowledgeDoc) -> KnowledgeDocOut:
    try:
        tags = json.loads(doc.tags_json) if doc.tags_json else []
    except Exception:
        tags = []
    return KnowledgeDocOut(
        id=doc.id,
        title=doc.title,
        filename=doc.filename,
        category=doc.category,
        content=doc.content,
        tags=tags,
        char_count=doc.char_count,
        created_at=doc.created_at,
    )


def build_memory_context(db: Session, user_id: int) -> str:
    rules = (
        db.query(MemoryRule)
        .filter(MemoryRule.user_id == user_id, MemoryRule.is_active.is_(True))
        .order_by(MemoryRule.id.asc())
        .all()
    )
    if not rules:
        return ""
    lines = [f"- [{r.category}] {r.title}: {r.content}" for r in rules]
    return "\n\nSzemélyes G-Brain memória és preferenciák:\n" + "\n".join(lines)


def build_knowledge_context(db: Session, user_id: int, query_text: str) -> tuple[str, list[str]]:
    docs = (
        db.query(KnowledgeDoc)
        .filter(KnowledgeDoc.user_id == user_id)
        .order_by(KnowledgeDoc.created_at.desc())
        .all()
    )
    if not docs:
        return "", []

    terms = [w.lower() for w in query_text.split() if len(w) >= 3]
    scored: list[tuple[int, KnowledgeDoc]] = []
    for doc in docs:
        haystack = f"{doc.title} {doc.filename} {doc.tags_json} {doc.content}".lower()
        score = sum(1 for t in terms if t in haystack)
        scored.append((score, doc))

    scored.sort(key=lambda item: item[0], reverse=True)
    top_docs = [d for s, d in scored[:3] if s > 0] or [d for _, d in scored[:2]]

    chunks = [
        f"### Forrás: {d.title} ({d.filename})\n{d.content[:900]}"
        for d in top_docs
    ]
    ctx = "\n\nKapcsolódó saját Tudásbázis dokumentumok:\n" + "\n\n".join(chunks)
    return ctx, [d.title for d in top_docs]


# --- Personal Memory Rules ---


@router.get("/memories", response_model=list[MemoryRuleOut])
def list_memories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rules = (
        db.query(MemoryRule)
        .filter(MemoryRule.user_id == current_user.id)
        .order_by(MemoryRule.created_at.desc())
        .all()
    )
    return [MemoryRuleOut.model_validate(r) for r in rules]


@router.post(
    "/memories", response_model=MemoryRuleOut, status_code=status.HTTP_201_CREATED
)
def create_memory(
    payload: MemoryRuleCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rule = MemoryRule(
        user_id=current_user.id,
        title=payload.title.strip(),
        content=payload.content.strip(),
        category=payload.category,
        is_active=payload.is_active,
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return MemoryRuleOut.model_validate(rule)


@router.patch("/memories/{memory_id}", response_model=MemoryRuleOut)
def update_memory(
    memory_id: int,
    payload: MemoryRuleUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rule = (
        db.query(MemoryRule)
        .filter(MemoryRule.id == memory_id, MemoryRule.user_id == current_user.id)
        .first()
    )
    if not rule:
        raise HTTPException(status_code=404, detail="A memória bejegyzés nem található.")

    if payload.title is not None:
        rule.title = payload.title.strip()
    if payload.content is not None:
        rule.content = payload.content.strip()
    if payload.category is not None:
        rule.category = payload.category
    if payload.is_active is not None:
        rule.is_active = payload.is_active

    db.commit()
    db.refresh(rule)
    return MemoryRuleOut.model_validate(rule)


@router.delete("/memories/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_memory(
    memory_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rule = (
        db.query(MemoryRule)
        .filter(MemoryRule.id == memory_id, MemoryRule.user_id == current_user.id)
        .first()
    )
    if not rule:
        raise HTTPException(status_code=404, detail="A memória bejegyzés nem található.")
    db.delete(rule)
    db.commit()


# --- Knowledge Base Documents (RAG-ready) ---


@router.get("/docs", response_model=list[KnowledgeDocOut])
def list_docs(
    q: str | None = Query(default=None),
    category: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(KnowledgeDoc).filter(KnowledgeDoc.user_id == current_user.id)
    if category and category != "all":
        query = query.filter(KnowledgeDoc.category == category)
    docs = query.order_by(KnowledgeDoc.created_at.desc()).all()

    if q and q.strip():
        needle = q.strip().lower()
        docs = [
            d
            for d in docs
            if needle in d.title.lower()
            or needle in d.content.lower()
            or needle in d.filename.lower()
            or needle in d.tags_json.lower()
        ]
    return [_to_doc_out(d) for d in docs]


@router.post(
    "/docs", response_model=KnowledgeDocOut, status_code=status.HTTP_201_CREATED
)
def create_doc(
    payload: KnowledgeDocCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    content = payload.content.strip()
    doc = KnowledgeDoc(
        user_id=current_user.id,
        title=payload.title.strip(),
        filename=payload.filename.strip() or "jegyzet.md",
        category=payload.category.strip() or "notes",
        content=content,
        tags_json=json.dumps([t.strip() for t in payload.tags if t.strip()]),
        char_count=len(content),
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return _to_doc_out(doc)


@router.delete("/docs/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_doc(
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
    db.delete(doc)
    db.commit()
