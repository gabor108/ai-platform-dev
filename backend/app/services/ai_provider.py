import asyncio
import json
import math
import time
from collections.abc import AsyncIterator
from dataclasses import dataclass

import httpx

from app.schemas.schemas import ModelInfo, ProviderTestResponse, TelemetrySnapshot
from app.services.settings_service import RuntimeProviderConfig


MOCK_MODELS: list[dict] = [
    {
        "id": "qwen2.5-coder:32b",
        "name": "Qwen 2.5 Coder 32B",
        "parameter_size": "32B",
        "context_length": 32768,
        "quantization": "Q4_K_M",
        "category": "coding",
        "description": "Kiemelkedő kódgenerálás, refaktorálás és komplex fejlesztői feladatok.",
    },
    {
        "id": "qwen2.5-coder:14b",
        "name": "Qwen 2.5 Coder 14B",
        "parameter_size": "14B",
        "context_length": 32768,
        "quantization": "Q4_K_M",
        "category": "coding",
        "description": "Gyors, napi fejlesztői munkához ideális kódoló modell alacsony válaszidővel.",
    },
    {
        "id": "deepseek-r1:32b",
        "name": "DeepSeek R1 32B",
        "parameter_size": "32B",
        "context_length": 65536,
        "quantization": "Q4_K_M",
        "category": "reasoning",
        "description": "Mély érvelés, architektúra-tervezés és összetett hibakeresés.",
    },
    {
        "id": "llama3.3:70b",
        "name": "Llama 3.3 70B Instruct",
        "parameter_size": "70B",
        "context_length": 131072,
        "quantization": "Q4_K_M",
        "category": "general",
        "description": "Erős általános nyelvmodell dokumentációhoz, tervezéshez és elemzéshez.",
    },
    {
        "id": "qwen2.5:7b",
        "name": "Qwen 2.5 7B Fast",
        "parameter_size": "7B",
        "context_length": 32768,
        "quantization": "Q5_K_M",
        "category": "fast",
        "description": "Ultra-gyors válaszok automatizálásokhoz, osztályozáshoz és API-tesztekhez.",
    },
]


@dataclass
class ChatResult:
    content: str
    model: str
    prompt_tokens: int
    completion_tokens: int
    latency_ms: int


def estimate_tokens(text: str) -> int:
    if not text:
        return 0
    return max(1, math.ceil(len(text) / 3.8))


def estimate_messages_tokens(messages: list[dict[str, str]]) -> int:
    return sum(estimate_tokens(m.get("content", "")) + 4 for m in messages)


def _build_mock_reply(messages: list[dict[str, str]], model: str) -> str:
    last_user = ""
    for msg in reversed(messages):
        if msg.get("role") == "user":
            last_user = msg.get("content", "").strip()
            break

    lower = last_user.lower()

    if any(
        k in lower
        for k in (
            "landing",
            "weboldal",
            "html",
            "preview",
            "előnézet",
            "oldalt",
            "portfólió",
            "kalkulátor",
            "/web",
        )
    ):
        return (
            f"Elkészítettem az interaktív weboldalt a **{model}** *(Demo mód)* profillal! "
            "Kattints a kódblokk fejlécében az **Élő Előnézet** gombra, és máris látod mellette működés közben:\n\n"
            "```html\n"
            "<!DOCTYPE html>\n"
            "<html lang=\"hu\">\n"
            "<head>\n"
            "  <meta charset=\"UTF-8\" />\n"
            "  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />\n"
            "  <title>G-Brain Live Preview</title>\n"
            "  <script src=\"https://cdn.tailwindcss.com\"></script>\n"
            "</head>\n"
            "<body class=\"min-h-screen bg-[#07090e] text-slate-100 font-sans antialiased\">\n"
            "  <div class=\"mx-auto max-w-4xl px-6 py-12\">\n"
            "    <nav class=\"flex items-center justify-between border-b border-white/10 pb-5\">\n"
            "      <div class=\"flex items-center gap-2.5\">\n"
            "        <span class=\"inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 font-bold text-white shadow-lg\">G</span>\n"
            "        <span class=\"font-bold tracking-tight text-white\">G-Brain Studio</span>\n"
            "      </div>\n"
            "      <span class=\"rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300\">Live Preview Aktív</span>\n"
            "    </nav>\n"
            "    <section class=\"mt-12 text-center\">\n"
            "      <h1 class=\"bg-gradient-to-r from-indigo-400 via-cyan-300 to-emerald-300 bg-clip-text text-4xl font-extrabold tracking-tight text-transparent sm:text-5xl\">\n"
            "        Saját AI által épített élő weboldal\n"
            "      </h1>\n"
            "      <p class=\"mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-400\">\n"
            "        Ez a felület élőben, interaktívan fut a G-Brain Canvas oldalsó panelben. Próbáld ki az alábbi számlálót vagy szerkeszd át a kódot!\n"
            "      </p>\n"
            "      <div class=\"mt-8 flex flex-wrap items-center justify-center gap-3\">\n"
            "        <button id=\"boostBtn\" class=\"rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 hover:brightness-110 transition\">\n"
            "          ⚡ Interaktív Boost (<span id=\"cnt\">0</span>)\n"
            "        </button>\n"
            "        <button id=\"themeBtn\" class=\"rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-slate-200 hover:bg-white/10 transition\">\n"
            "          🎨 Kiemelés váltása\n"
            "        </button>\n"
            "      </div>\n"
            "    </section>\n"
            "    <section class=\"mt-12 grid gap-4 sm:grid-cols-3\">\n"
            "      <div class=\"rounded-2xl border border-white/10 bg-white/[0.03] p-5\">\n"
            "        <p class=\"text-xs font-semibold uppercase tracking-wider text-indigo-300\">Gyorsaság</p>\n"
            "        <p class=\"mt-2 text-2xl font-bold text-white\">100% Lokális</p>\n"
            "        <p class=\"mt-1 text-xs text-slate-400\">Azonnali előnézet Desktop, Tablet és Mobil nézetben.</p>\n"
            "      </div>\n"
            "      <div class=\"rounded-2xl border border-white/10 bg-white/[0.03] p-5\">\n"
            "        <p class=\"text-xs font-semibold uppercase tracking-wider text-cyan-300\">Szerkeszthető</p>\n"
            "        <p class=\"mt-2 text-2xl font-bold text-white\">Élő Kód</p>\n"
            "        <p class=\"mt-1 text-xs text-slate-400\">Válts a Kód fülre, módosíts bármit és azonnal frissül!</p>\n"
            "      </div>\n"
            "      <div class=\"rounded-2xl border border-white/10 bg-white/[0.03] p-5\">\n"
            "        <p class=\"text-xs font-semibold uppercase tracking-wider text-emerald-300\">Export</p>\n"
            "        <p class=\"mt-2 text-2xl font-bold text-white\">1 Kattintás</p>\n"
            "        <p class=\"mt-1 text-xs text-slate-400\">Letölthető kész HTML fájlként vagy új böngészőfülön.</p>\n"
            "      </div>\n"
            "    </section>\n"
            "  </div>\n"
            "  <script>\n"
            "    let count = 0;\n"
            "    const btn = document.getElementById('boostBtn');\n"
            "    const cnt = document.getElementById('cnt');\n"
            "    btn.addEventListener('click', () => { count++; cnt.textContent = count; });\n"
            "    let alt = false;\n"
            "    document.getElementById('themeBtn').addEventListener('click', () => {\n"
            "      alt = !alt;\n"
            "      document.body.style.background = alt ? '#0b1120' : '#07090e';\n"
            "    });\n"
            "  </script>\n"
            "</body>\n"
            "</html>\n"
            "```\n\n"
            "Kattints a fenti **Élő Előnézet** gombra, és teszteld Desktop / Tablet / Mobil nézetben is!"
        )

    if any(k in lower for k in ("fastapi", "python", "endpoint", "api", "backend")):
        return (
            f"A **{model}** *(Demo mód)* válasza a Python/FastAPI kérésedre:\n\n"
            "Íme egy tiszta, async FastAPI végpont séma-validációval és hibakezeléssel:\n\n"
            "```python\n"
            "from fastapi import APIRouter, HTTPException\n"
            "from pydantic import BaseModel\n\n"
            "router = APIRouter(prefix=\"/api/tasks\", tags=[\"tasks\"])\n\n"
            "class TaskCreate(BaseModel):\n"
            "    title: str\n"
            "    priority: int = 1\n\n"
            "@router.post(\"/\", status_code=201)\n"
            "async def create_task(payload: TaskCreate):\n"
            "    if not payload.title.strip():\n"
            "        raise HTTPException(status_code=400, detail=\"A cím nem lehet üres.\")\n"
            "    return {\"id\": 1, \"title\": payload.title, \"priority\": payload.priority}\n"
            "```\n\n"
            "**Tipp:** Amint megérkezik az erős AI-géped, a *Modellek & AI Szerver* oldalon 1 kattintással átállíthatod "
            "a platformot `Ollama` vagy `OpenAI-kompatibilis` módra, és ugyanez a felület már a valódi modellt hívja."
        )

    if any(k in lower for k in ("react", "next", "typescript", "frontend", "css", "tailwind", "komponens")):
        return (
            f"A **{model}** *(Demo mód)* válasza a frontend kérdésedre:\n\n"
            "Íme egy újrafelhasználható TypeScript + Tailwind komponens minta:\n\n"
            "```tsx\n"
            "interface StatusBadgeProps {\n"
            "  label: string;\n"
            "  online?: boolean;\n"
            "}\n\n"
            "export function StatusBadge({ label, online = true }: StatusBadgeProps) {\n"
            "  return (\n"
            "    <span className=\"inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium\">\n"
            "      <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-amber-400'}`} />\n"
            "      {label}\n"
            "    </span>\n"
            "  );\n"
            "}\n"
            "```\n\n"
            "Ha szeretnéd, hogy egy konkrét oldalt vagy API-hívást is megírjak hozzá, csak írd le a pontos adatstruktúrát!"
        )

    if any(k in lower for k in ("sql", "postgres", "adatbázis", "database", "tábla", "query")):
        return (
            f"A **{model}** *(Demo mód)* válasza az adatbázis kérdésedre:\n\n"
            "PostgreSQL-hez érdemes időbélyeges indexet használni a gyors dashboard lekérdezésekhez:\n\n"
            "```sql\n"
            "CREATE INDEX CONCURRENTLY idx_usage_logs_created_model\n"
            "    ON usage_logs (created_at DESC, model);\n\n"
            "SELECT model, COUNT(*) AS requests, ROUND(AVG(latency_ms)) AS avg_ms\n"
            "FROM usage_logs\n"
            "WHERE created_at >= NOW() - INTERVAL '7 days'\n"
            "GROUP BY model\n"
            "ORDER BY requests DESC;\n"
            "```\n\n"
            "Ez a lekérdezés még több millió naplósor esetén is milliszekundumok alatt lefut."
        )

    if any(k in lower for k in ("docker", "deploy", "szerver", "cloudflare", "tunnel", "ubuntu")):
        return (
            f"A **{model}** *(Demo mód)* válasza a telepítésről:\n\n"
            "A biztonságos működéshez a távoli erős gépen **nem kell portot nyitnod** az internetre:\n\n"
            "1. Az AI szerveren fut az **Ollama** (vagy **vLLM**) belső hálózaton (`11434` / `8000`).\n"
            "2. A **FastAPI backend** + **Next.js frontend** Docker Compose-ban fut.\n"
            "3. A **Cloudflare Tunnel (`cloudflared`)** kifelé épít titkosított kapcsolatot a saját domainedhez.\n\n"
            "```bash\n"
            "# Távoli AI gépen - Ollama indítás és modell letöltés\n"
            "ollama pull qwen2.5-coder:14b\n"
            "ollama serve\n"
            "```\n\n"
            "A projekt `infrastructure/docker-compose.yml` fájlja már elő van készítve ehhez."
        )

    return (
        f"Üdv! A **G-Brain** jelenleg **Demo (Mock) módban** fut a `{model}` profillal, "
        "így a jelenlegi gépedet **0%-ban terheli** AI-számítás.\n\n"
        f"> **Beérkezett üzeneted:** {last_user[:240]}\n\n"
        "### Mit tudsz már most kipróbálni?\n"
        "- **Fejlesztői promptok**: kérdezz Python/FastAPI, React/TypeScript, SQL vagy Docker témában és lásd a szintaxiskiemelt kódblokkokat.\n"
        "- **OpenAI-kompatibilis API**: hozz létre egy kulcsot az **API-kulcsok** menüben, és hívd meg a `/v1/chat/completions` végpontot saját programodból.\n"
        "- **Éles szerver csatlakoztatás**: amint 2 hét múlva megjön az erős gép, a **Modellek & AI Szerver** menüben add meg a címét (`Ollama` vagy `OpenAI-kompatibilis`), és a teljes platform azonnal átáll a valódi GPU-s futtatásra."
    )


class AIProviderService:
    def __init__(self, config: RuntimeProviderConfig):
        self.config = config

    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.config.ai_upstream_api_key:
            headers["Authorization"] = f"Bearer {self.config.ai_upstream_api_key}"
        return headers

    async def list_models(self) -> list[ModelInfo]:
        provider = self.config.ai_provider
        default_model = self.config.default_model

        if provider == "mock":
            return [
                ModelInfo(
                    id=m["id"],
                    name=m["name"],
                    provider="mock",
                    parameter_size=m["parameter_size"],
                    context_length=m["context_length"],
                    quantization=m["quantization"],
                    category=m["category"],
                    description=m["description"],
                    status="demo",
                    is_default=(m["id"] == default_model),
                )
                for m in MOCK_MODELS
            ]

        if provider == "ollama":
            url = f"{self.config.ai_base_url}/api/tags"
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.get(url, headers=self._headers())
                resp.raise_for_status()
                data = resp.json()
            models: list[ModelInfo] = []
            for item in data.get("models", []):
                model_id = item.get("name", "unknown")
                details = item.get("details") or {}
                models.append(
                    ModelInfo(
                        id=model_id,
                        name=model_id,
                        provider="ollama",
                        parameter_size=details.get("parameter_size", "N/A"),
                        context_length=32768,
                        quantization=details.get("quantization_level", "N/A"),
                        category="coding" if "coder" in model_id.lower() else "general",
                        description=f"Ollama lokális/távoli modell ({details.get('family', 'LLM')})",
                        status="ready",
                        is_default=(model_id == default_model),
                    )
                )
            return models

        # openai_compatible (vLLM, llama.cpp, LM Studio, LiteLLM)
        base = self.config.ai_base_url
        url = f"{base}/models" if base.endswith("/v1") else f"{base}/v1/models"
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(url, headers=self._headers())
            resp.raise_for_status()
            data = resp.json()

        models = []
        for item in data.get("data", []):
            model_id = item.get("id", "unknown")
            models.append(
                ModelInfo(
                    id=model_id,
                    name=model_id,
                    provider="openai_compatible",
                    parameter_size="Remote",
                    context_length=int(item.get("max_model_len") or 32768),
                    quantization="API",
                    category="coding" if "coder" in model_id.lower() else "general",
                    description=f"OpenAI-kompatibilis szerver modell ({item.get('owned_by', 'remote')})",
                    status="ready",
                    is_default=(model_id == default_model),
                )
            )
        return models

    async def test_connection(self) -> ProviderTestResponse:
        started = time.perf_counter()
        if self.config.ai_provider == "mock":
            elapsed = max(12, int((time.perf_counter() - started) * 1000))
            return ProviderTestResponse(
                ok=True,
                provider="mock",
                base_url="internal://mock-engine",
                latency_ms=elapsed,
                models_found=len(MOCK_MODELS),
                message="Demo (Mock) motor aktív – 0% helyi erőforrás-terhelés.",
            )

        try:
            models = await self.list_models()
            elapsed = max(1, int((time.perf_counter() - started) * 1000))
            return ProviderTestResponse(
                ok=True,
                provider=self.config.ai_provider,
                base_url=self.config.ai_base_url,
                latency_ms=elapsed,
                models_found=len(models),
                message=f"Sikeres kapcsolat! {len(models)} elérhető modell található.",
            )
        except Exception as exc:
            elapsed = max(1, int((time.perf_counter() - started) * 1000))
            return ProviderTestResponse(
                ok=False,
                provider=self.config.ai_provider,
                base_url=self.config.ai_base_url,
                latency_ms=elapsed,
                models_found=0,
                message=f"Nem sikerült csatlakozni a szerverhez: {exc}",
            )

    async def get_telemetry(self) -> TelemetrySnapshot:
        if self.config.ai_provider == "mock":
            return TelemetrySnapshot(
                provider="mock",
                server_label=self.config.server_label,
                status="demo",
                is_simulated=True,
                endpoint="internal://mock-engine (várakozás az új gépre)",
                gpu_name="Demo profil (NVIDIA GPU – szimulált)",
                cpu_percent=14.0,
                ram_used_gb=8.4,
                ram_total_gb=64.0,
                vram_used_gb=11.2,
                vram_total_gb=24.0,
                gpu_util_percent=22.0,
                loaded_models=[self.config.default_model],
            )

        loaded: list[str] = []
        status_str = "offline"
        try:
            if self.config.ai_provider == "ollama":
                async with httpx.AsyncClient(timeout=4.0) as client:
                    ps_resp = await client.get(
                        f"{self.config.ai_base_url}/api/ps", headers=self._headers()
                    )
                    if ps_resp.is_success:
                        status_str = "online"
                        loaded = [m.get("name", "") for m in ps_resp.json().get("models", []) if m.get("name")]
                    else:
                        tags_resp = await client.get(
                            f"{self.config.ai_base_url}/api/tags", headers=self._headers()
                        )
                        if tags_resp.is_success:
                            status_str = "online"
            else:
                models = await self.list_models()
                status_str = "online"
                loaded = [m.id for m in models[:4]]
        except Exception:
            status_str = "offline"

        return TelemetrySnapshot(
            provider=self.config.ai_provider,
            server_label=self.config.server_label,
            status=status_str,
            is_simulated=False,
            endpoint=self.config.ai_base_url,
            gpu_name="Távoli GPU szerver",
            cpu_percent=0.0,
            ram_used_gb=0.0,
            ram_total_gb=0.0,
            vram_used_gb=0.0,
            vram_total_gb=0.0,
            gpu_util_percent=0.0,
            loaded_models=loaded,
        )

    async def chat(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        temperature: float = 0.3,
        max_tokens: int | None = None,
    ) -> ChatResult:
        selected_model = model or self.config.default_model
        started = time.perf_counter()

        if self.config.ai_provider == "mock":
            await asyncio.sleep(0.18)
            content = _build_mock_reply(messages, selected_model)
            elapsed_ms = max(25, int((time.perf_counter() - started) * 1000))
            return ChatResult(
                content=content,
                model=selected_model,
                prompt_tokens=estimate_messages_tokens(messages),
                completion_tokens=estimate_tokens(content),
                latency_ms=elapsed_ms,
            )

        if self.config.ai_provider == "ollama":
            payload: dict = {
                "model": selected_model,
                "messages": messages,
                "stream": False,
                "options": {"temperature": temperature},
            }
            if max_tokens is not None:
                payload["options"]["num_predict"] = max_tokens

            async with httpx.AsyncClient(timeout=180.0) as client:
                resp = await client.post(
                    f"{self.config.ai_base_url}/api/chat",
                    json=payload,
                    headers=self._headers(),
                )
                resp.raise_for_status()
                data = resp.json()

            content = data.get("message", {}).get("content", "")
            elapsed_ms = max(1, int((time.perf_counter() - started) * 1000))
            return ChatResult(
                content=content,
                model=data.get("model", selected_model),
                prompt_tokens=int(data.get("prompt_eval_count") or estimate_messages_tokens(messages)),
                completion_tokens=int(data.get("eval_count") or estimate_tokens(content)),
                latency_ms=elapsed_ms,
            )

        # openai_compatible
        base = self.config.ai_base_url
        url = f"{base}/chat/completions" if base.endswith("/v1") else f"{base}/v1/chat/completions"
        payload = {
            "model": selected_model,
            "messages": messages,
            "temperature": temperature,
            "stream": False,
        }
        if max_tokens is not None:
            payload["max_tokens"] = max_tokens

        async with httpx.AsyncClient(timeout=180.0) as client:
            resp = await client.post(url, json=payload, headers=self._headers())
            resp.raise_for_status()
            data = resp.json()

        choices = data.get("choices") or []
        content = choices[0].get("message", {}).get("content", "") if choices else ""
        usage = data.get("usage") or {}
        elapsed_ms = max(1, int((time.perf_counter() - started) * 1000))
        return ChatResult(
            content=content,
            model=data.get("model", selected_model),
            prompt_tokens=int(usage.get("prompt_tokens") or estimate_messages_tokens(messages)),
            completion_tokens=int(usage.get("completion_tokens") or estimate_tokens(content)),
            latency_ms=elapsed_ms,
        )

    async def stream_chat(
        self,
        messages: list[dict[str, str]],
        model: str | None = None,
        temperature: float = 0.3,
        max_tokens: int | None = None,
    ) -> AsyncIterator[str]:
        selected_model = model or self.config.default_model

        if self.config.ai_provider == "mock":
            full_text = _build_mock_reply(messages, selected_model)
            # Stream in smooth small chunks
            chunk_size = 12
            for idx in range(0, len(full_text), chunk_size):
                yield full_text[idx : idx + chunk_size]
                await asyncio.sleep(0.018)
            return

        if self.config.ai_provider == "ollama":
            payload: dict = {
                "model": selected_model,
                "messages": messages,
                "stream": True,
                "options": {"temperature": temperature},
            }
            if max_tokens is not None:
                payload["options"]["num_predict"] = max_tokens

            async with httpx.AsyncClient(timeout=None) as client:
                async with client.stream(
                    "POST",
                    f"{self.config.ai_base_url}/api/chat",
                    json=payload,
                    headers=self._headers(),
                ) as resp:
                    resp.raise_for_status()
                    async for line in resp.aiter_lines():
                        if not line:
                            continue
                        data = json.loads(line)
                        delta = data.get("message", {}).get("content", "")
                        if delta:
                            yield delta
                        if data.get("done"):
                            break
            return

        # openai_compatible SSE
        base = self.config.ai_base_url
        url = f"{base}/chat/completions" if base.endswith("/v1") else f"{base}/v1/chat/completions"
        payload = {
            "model": selected_model,
            "messages": messages,
            "temperature": temperature,
            "stream": True,
        }
        if max_tokens is not None:
            payload["max_tokens"] = max_tokens

        async with httpx.AsyncClient(timeout=None) as client:
            async with client.stream("POST", url, json=payload, headers=self._headers()) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line or not line.startswith("data:"):
                        continue
                    raw = line.removeprefix("data:").strip()
                    if raw == "[DONE]":
                        break
                    data = json.loads(raw)
                    choices = data.get("choices") or []
                    if choices:
                        delta = choices[0].get("delta", {}).get("content", "")
                        if delta:
                            yield delta
