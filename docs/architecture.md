# G-Brain — Architektúra

## Áttekintés

A rendszer két fázisra van optimalizálva:
1. **Fejlesztési fázis (jelenlegi Windows gép, 0% helyi AI-terhelés)**:
   - A backend `AI_PROVIDER=mock` módban fut, így a teljes webes vezérlőpult, az OpenAI-kompatibilis API, az API-kulcs kezelés és a streaming chat a géped terhelése nélkül fejleszthető és tesztelhető.
2. **Éles fázis (új, erős GPU-s AI szerver)**:
   - A webes felület **Modellek & Távoli AI Szerver** oldalán vagy a `.env` fájlban átváltható `ollama` vagy `openai_compatible` (vLLM / llama.cpp) módra.

```mermaid
flowchart LR
    Client["Fejlesztői kliensek\n(VS Code, Python, Web App)"] -->|HTTPS / Bearer API Key| Tunnel["Cloudflare Tunnel\n(portnyitás nélkül)"]
    Browser["Webes böngésző"] -->|HTTPS / JWT| Tunnel
    Tunnel --> Frontend["Next.js Web Dashboard\n(:3000)"]
    Tunnel --> Backend["FastAPI AI Gateway\n(:8000)"]
    Frontend --> Backend
    Backend --> DB["SQLite (dev) /\nPostgreSQL (prod)"]
    Backend -->|Belső hálózat / VPN| Inference["Erős AI Szerver\nOllama / vLLM / llama.cpp"]
```

## Biztonsági rétegek

- **Nincs publikusan nyitott AI-motor port**: az Ollama / vLLM kizárólag belső hálózatról vagy VPN-ről érhető el a FastAPI gateway számára.
- **API-kulcs tárolás**: minden kulcs `sai_...` formátumú, és kizárólag SHA-256 hash formájában tárolódik az adatbázisban.
- **Jelszó hash**: `scrypt` véletlen sóval.
- **Rate limiting**: kulcsonként konfigurálható percenkénti csúszóablakos korlát (`429 Too Many Requests` + `X-RateLimit-*` fejlécek).
- **Naplózás**: minden külső API és webes chat kérés rögzítésre kerül (modell, token, válaszidő, HTTP státusz).
