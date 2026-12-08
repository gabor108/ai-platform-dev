# G-Brain

Modern, saját üzemeltetésű **személyi AI asszisztens**, **AI API-platform** és **fejlesztői webes vezérlőpult** OpenAI-kompatibilis végpontokkal.

## Főbb funkciók

- **AI Dashboard**: napi forgalmi grafikon, modell-megoszlás, válaszidők, távoli AI szerver telemetria és élő kérésnapló.
- **Fejlesztői AI Chat**: valós idejű SSE streaming válaszok, kódblokk kiemelés + egykattintásos másolás, fejlesztői profilok (*Fejlesztői asszisztens*, *Code Review*, *Rendszerarchitektúra*, *Debug*, *SQL*), mentett beszélgetési előzmények.
- **API-kulcs kezelő**: kulcs generálás (egyszeri megjelenítéssel, SHA-256 hash tárolással), felfüggesztés/törlés, kulcsonkénti rate limit, kész **Python (OpenAI SDK)**, **cURL**, **TypeScript** és **VS Code (Continue.dev)** kódminták.
- **OpenAI-kompatibilis API**:
  - `GET /v1/models`
  - `POST /v1/chat/completions` (normál és `stream: true` SSE mód)
- **Modellek & Távoli AI Szerver**: 1 kattintásos váltás **Demo (Mock)**, **Ollama** és **OpenAI-kompatibilis (vLLM / llama.cpp)** motor között, beépített **Kapcsolat tesztelése** funkcióval.

---

## Gyors indítás Windows-on (0% helyi AI terheléssel)

Alapértelmezés szerint `AI_PROVIDER=mock` módban indul, így a jelenlegi gépedet nem terheli modellfuttatás.

### 1. Backend indítása (FastAPI)

```powershell
cd C:\Users\Gabor\Documents\Developer\ai-platform-dev\backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

- API dokumentáció (Swagger): http://127.0.0.1:8000/docs
- Health check: http://127.0.0.1:8000/health

### 2. Frontend indítása (Next.js)

Egy új PowerShell ablakban:

```powershell
cd C:\Users\Gabor\Documents\Developer\ai-platform-dev\frontend
npm install
npm run dev
```

- Webes felület: http://localhost:3000
- Alapértelmezett fejlesztői belépés: `admin@aiplatform.local` / `Admin1234!`

---

## Átállás az új erős AI-gépre

Amint megérkezik az erős géped és elindítottad rajta az Ollamát vagy egy vLLM / llama.cpp szervert:

1. Nyisd meg a webes felületen a **Modellek & Szerver** oldalt.
2. Válaszd ki az **Ollama Szerver** vagy **OpenAI-kompatibilis** opciót.
3. Add meg a gép belső/VPN címét (pl. `http://192.168.1.50:11434`).
4. Kattints a **Beállítások mentése** és a **Kapcsolat tesztelése** gombra.

Éles Docker Compose telepítéshez lásd az `infrastructure/docker-compose.yml` és a `docs/architecture.md` fájlokat.
