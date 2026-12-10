import os
import tempfile

# Use isolated temp SQLite DB for tests before importing app
_tmp_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_tmp_db.close()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db.name}"
os.environ["AI_PROVIDER"] = "mock"

from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402


def _auth_headers(client: TestClient) -> dict[str, str]:
    resp = client.post(
        "/api/auth/login",
        json={"email": "admin@aiplatform.local", "password": "Admin1234!"},
    )
    assert resp.status_code == 200
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_root():
    with TestClient(app) as client:
        r_root = client.get("/")
        assert r_root.status_code == 200
        assert r_root.json()["ai_provider"] == "mock"

        r_health = client.get("/health")
        assert r_health.status_code == 200
        assert r_health.json()["status"] == "healthy"


def test_auth_api_keys_and_openai_compat():
    with TestClient(app) as client:
        headers = _auth_headers(client)

        # Create API key
        create_res = client.post(
            "/api/keys",
            headers=headers,
            json={"name": "VS Code Dev Key", "rate_limit_per_min": 5},
        )
        assert create_res.status_code == 201
        key_data = create_res.json()
        secret_key = key_data["secret_key"]
        assert secret_key.startswith("sai_")

        # List API keys (secret must not leak in list)
        list_res = client.get("/api/keys", headers=headers)
        assert list_res.status_code == 200
        assert "secret_key" not in list_res.json()[0]

        # OpenAI-compatible /v1/models
        api_headers = {"Authorization": f"Bearer {secret_key}"}
        models_res = client.get("/v1/models", headers=api_headers)
        assert models_res.status_code == 200
        assert models_res.json()["object"] == "list"
        assert len(models_res.json()["data"]) >= 1

        # OpenAI-compatible /v1/chat/completions (non-streaming)
        chat_res = client.post(
            "/v1/chat/completions",
            headers=api_headers,
            json={
                "model": "qwen2.5-coder:14b",
                "messages": [{"role": "user", "content": "Írj egy FastAPI végpontot!"}],
                "stream": False,
            },
        )
        assert chat_res.status_code == 200
        body = chat_res.json()
        assert body["object"] == "chat.completion"
        assert "FastAPI" in body["choices"][0]["message"]["content"]
        assert body["usage"]["total_tokens"] > 0

        # OpenAI-compatible /v1/chat/completions (streaming)
        with client.stream(
            "POST",
            "/v1/chat/completions",
            headers=api_headers,
            json={
                "model": "qwen2.5-coder:14b",
                "messages": [{"role": "user", "content": "Adj egy React komponenst"}],
                "stream": True,
            },
        ) as stream_res:
            assert stream_res.status_code == 200
            raw_text = "".join(stream_res.iter_text())
            assert "chat.completion.chunk" in raw_text
            assert "[DONE]" in raw_text

        # Revoke API key and verify rejection
        patch_res = client.patch(
            f"/api/keys/{key_data['id']}",
            headers=headers,
            json={"is_active": False},
        )
        assert patch_res.status_code == 200
        rejected = client.get("/v1/models", headers=api_headers)
        assert rejected.status_code == 401


def test_conversations_and_dashboard():
    with TestClient(app) as client:
        headers = _auth_headers(client)

        conv_res = client.post(
            "/api/conversations",
            headers=headers,
            json={"preset_id": "developer"},
        )
        assert conv_res.status_code == 201
        conv_id = conv_res.json()["id"]

        msg_res = client.post(
            f"/api/conversations/{conv_id}/chat",
            headers=headers,
            json={"content": "Hogyan optimalizáljak PostgreSQL indexet?", "stream": False},
        )
        assert msg_res.status_code == 200
        assert "CREATE INDEX" in msg_res.json()["assistant_message"]["content"]

        stats_res = client.get("/api/dashboard/stats", headers=headers)
        assert stats_res.status_code == 200
        stats = stats_res.json()
        assert stats["total_requests"] >= 1
        assert stats["telemetry"]["status"] == "demo"
        assert len(stats["daily_series"]) == 7

        test_conn = client.post("/api/settings/provider/test", headers=headers)
        assert test_conn.status_code == 200
        assert test_conn.json()["ok"] is True


def test_agents_and_proactive_inbox():
    with TestClient(app) as client:
        headers = _auth_headers(client)

        # Starter agents seeded automatically
        agents_res = client.get("/api/agents", headers=headers)
        assert agents_res.status_code == 200
        agent_list = agents_res.json()
        assert len(agent_list) >= 4

        # Create custom agent
        create_res = client.post(
            "/api/agents",
            headers=headers,
            json={
                "name": "Kutató-GBrain",
                "role": "Tech hírfigyelő",
                "category": "research",
                "accent": "violet",
                "system_prompt": "Figyeld a legfrissebb AI híreket magyarul.",
                "schedule_label": "Naponta 09:00",
                "tools": ["web_search"],
                "requires_approval": True,
            },
        )
        assert create_res.status_code == 201
        custom_id = create_res.json()["id"]

        # Run single agent
        run_res = client.post(
            f"/api/agents/{custom_id}/run",
            headers=headers,
            json={"instruction": "Nézd meg a legújabb lokális LLM trendeket!"},
        )
        assert run_res.status_code == 200
        run_data = run_res.json()
        assert run_data["agent"]["run_count"] == 1
        item_id = run_data["inbox_item"]["id"]
        assert run_data["inbox_item"]["approval_status"] == "pending"

        # Inbox summary & decision
        summary_res = client.get("/api/inbox/summary", headers=headers)
        assert summary_res.status_code == 200
        assert summary_res.json()["pending_approvals"] >= 1

        decide_res = client.post(
            f"/api/inbox/{item_id}/decision",
            headers=headers,
            json={"decision": "approved", "note": "Mehet!"},
        )
        assert decide_res.status_code == 200
        assert decide_res.json()["approval_status"] == "approved"
        assert decide_res.json()["is_read"] is True


def test_bookings_and_slot_watchers():
    with TestClient(app) as client:
        headers = _auth_headers(client)

        watchers_res = client.get("/api/bookings/watchers", headers=headers)
        assert watchers_res.status_code == 200
        assert len(watchers_res.json()) >= 1

        appts_res = client.get("/api/bookings/appointments", headers=headers)
        assert appts_res.status_code == 200
        assert len(appts_res.json()) >= 1

        # Create a custom hairdresser watcher
        new_w = client.post(
            "/api/bookings/watchers",
            headers=headers,
            json={
                "name": "Borbélyom figyelés",
                "provider_name": "Kovács Barber",
                "category": "fodrasz",
                "booking_url": "https://kovacsbarber.hu/foglalas",
                "preferred_window": "Csütörtök vagy péntek 17:00 után",
                "check_interval_label": "15 percenként",
            },
        )
        assert new_w.status_code == 201

        # Run Időpont-GBrain check-now
        check_res = client.post("/api/bookings/check-now", headers=headers)
        assert check_res.status_code == 200
        data = check_res.json()
        assert data["checked_watchers"] >= 2
        assert data["created_notifications"] == 1
        assert len(data["inbox_items"]) == 1


def test_knowledge_integrations_scheduler_and_briefing():
    with TestClient(app) as client:
        headers = _auth_headers(client)

        # Starter memories & knowledge docs
        mem_res = client.get("/api/knowledge/memories", headers=headers)
        assert mem_res.status_code == 200
        assert len(mem_res.json()) >= 3

        create_mem = client.post(
            "/api/knowledge/memories",
            headers=headers,
            json={
                "title": "Kedvenc kávé",
                "content": "Reggel erős eszpresszót iszom.",
                "category": "preference",
            },
        )
        assert create_mem.status_code == 201

        create_doc = client.post(
            "/api/knowledge/docs",
            headers=headers,
            json={
                "title": "Projekt jegyzet",
                "filename": "notes.md",
                "category": "notes",
                "content": "G-Brain RAG dokumentum teszt tartalom.",
                "tags": ["rag", "teszt"],
            },
        )
        assert create_doc.status_code == 201

        search_docs = client.get("/api/knowledge/docs?q=RAG", headers=headers)
        assert search_docs.status_code == 200
        assert len(search_docs.json()) >= 1

        # Integrations & Scheduler
        notif_get = client.get("/api/integrations/notifications", headers=headers)
        assert notif_get.status_code == 200

        sched_get = client.get("/api/integrations/scheduler", headers=headers)
        assert sched_get.status_code == 200
        assert sched_get.json()["running"] is True

        sched_put = client.put(
            "/api/integrations/scheduler",
            headers=headers,
            json={"enabled": True, "interval_seconds": 120},
        )
        assert sched_put.status_code == 200
        assert sched_put.json()["interval_seconds"] == 120

        # Daily Briefing
        briefing_res = client.get("/api/dashboard/briefing", headers=headers)
        assert briefing_res.status_code == 200
        briefing = briefing_res.json()
        assert briefing["active_agents"] >= 5
        assert briefing["active_memories"] >= 4
        assert briefing["knowledge_docs"] >= 2


def test_learning_rag_chat_and_model_routing():
    with TestClient(app) as client:
        headers = _auth_headers(client)

        # Learning summary & seeded data
        sum_res = client.get("/api/learning/summary", headers=headers)
        assert sum_res.status_code == 200
        assert sum_res.json()["total_goals"] >= 2
        assert sum_res.json()["total_flashcards"] >= 4

        # Spaced repetition flashcard review
        cards = client.get("/api/learning/flashcards", headers=headers).json()
        review_res = client.post(
            f"/api/learning/flashcards/{cards[0]['id']}/review",
            headers=headers,
            json={"rating": "good"},
        )
        assert review_res.status_code == 200
        assert review_res.json()["box"] >= 2

        # Generate flashcards from uploaded knowledge doc
        docs = client.get("/api/knowledge/docs", headers=headers).json()
        gen_res = client.post(
            f"/api/learning/flashcards/generate-from-doc/{docs[0]['id']}",
            headers=headers,
        )
        assert gen_res.status_code == 201
        assert len(gen_res.json()) >= 1

        # Toggle daily habit
        habits = client.get("/api/learning/habits", headers=headers).json()
        tog = client.post(
            f"/api/learning/habits/{habits[0]['id']}/toggle-today",
            headers=headers,
        )
        assert tog.status_code == 200
        assert tog.json()["completed_today"] is True

        # Daily micro-challenge submit
        ch = client.get("/api/learning/challenge/today", headers=headers).json()
        sub = client.post(
            f"/api/learning/challenge/{ch['id']}/submit",
            headers=headers,
            json={"answer": "A blokkoló hívás leállítja az asyncio event loop-ot, ezért httpx.AsyncClient kell."},
        )
        assert sub.status_code == 200
        assert sub.json()["status"] == "completed"
        assert sub.json()["score"] >= 50

        # Knowledge-augmented chat
        conv = client.post("/api/conversations", headers=headers, json={}).json()
        rag_chat = client.post(
            f"/api/conversations/{conv['id']}/chat",
            headers=headers,
            json={
                "content": "Mit írtam a szerver tervben az Ollamáról?",
                "stream": False,
                "use_knowledge": True,
            },
        )
        assert rag_chat.status_code == 200
        assert "Tudásbázis források" in rag_chat.json()["assistant_message"]["content"]

        # Model Routing
        route_res = client.put(
            "/api/settings/routing",
            headers=headers,
            json={
                "coding_model": "qwen2.5-coder:32b",
                "reasoning_model": "deepseek-r1:32b",
                "fast_model": "qwen2.5:7b",
                "cloud_fallback_enabled": True,
            },
        )
        assert route_res.status_code == 200
        assert route_res.json()["cloud_fallback_enabled"] is True


def test_projects_arena_and_chat_pro_features():
    with TestClient(app) as client:
        headers = _auth_headers(client)

        # Seeded projects
        proj_res = client.get("/api/projects", headers=headers)
        assert proj_res.status_code == 200
        projects = proj_res.json()
        assert len(projects) >= 2

        # Create custom project + conversation inside project
        new_p = client.post(
            "/api/projects",
            headers=headers,
            json={
                "name": "Ügyfél Landing",
                "description": "Weboldal live preview teszt",
                "color": "emerald",
                "custom_instructions": "Mindig adj HTML kódot.",
            },
        )
        assert new_p.status_code == 201
        pid = new_p.json()["id"]

        conv = client.post(
            "/api/conversations",
            headers=headers,
            json={"project_id": pid, "title": "Landing próba"},
        )
        assert conv.status_code == 201
        assert conv.json()["project_id"] == pid

        # Send HTML landing request with file attachment
        chat_res = client.post(
            f"/api/conversations/{conv.json()['id']}/chat",
            headers=headers,
            json={
                "content": "Készíts egy modern landing weboldalt live preview-val!",
                "stream": False,
                "attachments": [{"filename": "brand.txt", "content": "Brand: G-Brain"}],
            },
        )
        assert chat_res.status_code == 200
        assert "```html" in chat_res.json()["assistant_message"]["content"]

        # Side-by-side 2-Model Arena
        arena_res = client.post(
            "/api/arena/compare",
            headers=headers,
            json={
                "prompt": "Írj egy FastAPI végpontot!",
                "model_a": "qwen2.5-coder:32b",
                "model_b": "deepseek-r1:32b",
            },
        )
        assert arena_res.status_code == 200
        assert arena_res.json()["result_a"]["model"] == "qwen2.5-coder:32b"
        assert arena_res.json()["result_b"]["model"] == "deepseek-r1:32b"
