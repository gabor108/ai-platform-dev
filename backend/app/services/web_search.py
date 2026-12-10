import html
import re
from dataclasses import dataclass

import httpx


@dataclass
class WebSearchHit:
    title: str
    url: str
    snippet: str


async def perform_web_search(query: str, max_results: int = 4) -> list[WebSearchHit]:
    cleaned = query.strip()
    if not cleaned:
        return []

    hits: list[WebSearchHit] = []
    try:
        # Lightweight DuckDuckGo HTML endpoint (no API key required)
        async with httpx.AsyncClient(
            timeout=8.0,
            follow_redirects=True,
            headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) G-Brain/0.7"
            },
        ) as client:
            resp = await client.get(
                "https://html.duckduckgo.com/html/",
                params={"q": cleaned},
            )
            if resp.is_success:
                body = resp.text
                # Extract result links and snippets
                link_matches = re.findall(
                    r'<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>',
                    body,
                    flags=re.IGNORECASE | re.DOTALL,
                )
                snippet_matches = re.findall(
                    r'<a[^>]*class="result__snippet"[^>]*>(.*?)</a>',
                    body,
                    flags=re.IGNORECASE | re.DOTALL,
                )
                for idx, (href, raw_title) in enumerate(link_matches[:max_results]):
                    title = html.unescape(re.sub(r"<[^>]+>", "", raw_title)).strip()
                    raw_snip = snippet_matches[idx] if idx < len(snippet_matches) else ""
                    snippet = html.unescape(re.sub(r"<[^>]+>", "", raw_snip)).strip()
                    url = html.unescape(href)
                    if title and url:
                        hits.append(WebSearchHit(title=title, url=url, snippet=snippet))
    except Exception:
        hits = []

    return hits


def format_web_context(hits: list[WebSearchHit]) -> str:
    if not hits:
        return ""
    lines = [
        f"- **{h.title}** ({h.url}): {h.snippet}"
        for h in hits
    ]
    return "\n\nFriss élő webkeresési találatok:\n" + "\n".join(lines)
