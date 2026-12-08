"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  Power,
  ShieldAlert,
  Terminal,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { API_BASE_URL, api } from "@/lib/api";
import type { ApiKeyCreated, ApiKeyItem } from "@/lib/types";

type SnippetTab = "curl" | "python" | "typescript" | "continue";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("hu-HU", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ApiKeysPage() {
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const [name, setName] = useState("");
  const [rateLimit, setRateLimit] = useState(60);
  const [expiresDays, setExpiresDays] = useState("");

  const [createdKey, setCreatedKey] = useState<ApiKeyCreated | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [snippetTab, setSnippetTab] = useState<SnippetTab>("python");
  const [error, setError] = useState<string | null>(null);

  const loadKeys = useCallback(async () => {
    try {
      const list = await api.listApiKeys();
      setKeys(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadKeys();
  }, [loadKeys]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setCreating(true);
    try {
      const created = await api.createApiKey({
        name: name.trim(),
        rate_limit_per_min: rateLimit,
        expires_in_days: expiresDays ? Number(expiresDays) : null,
      });
      setCreatedKey(created);
      setKeys((prev) => [created, ...prev]);
      setName("");
      setExpiresDays("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Nem sikerült létrehozni a kulcsot."
      );
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (item: ApiKeyItem) => {
    const updated = await api.updateApiKey(item.id, {
      is_active: !item.is_active,
    });
    setKeys((prev) => prev.map((k) => (k.id === item.id ? updated : k)));
  };

  const handleDelete = async (id: number) => {
    await api.deleteApiKey(id);
    setKeys((prev) => prev.filter((k) => k.id !== id));
  };

  const sampleKey = createdKey?.secret_key || "YOUR_API_KEY";
  const snippets: Record<SnippetTab, { label: string; code: string }> = {
    python: {
      label: "Python (OpenAI SDK)",
      code: `from openai import OpenAI

client = OpenAI(
    base_url="${API_BASE_URL}/v1",
    api_key="${sampleKey}",
)

response = client.chat.completions.create(
    model="qwen2.5-coder:14b",
    messages=[
        {"role": "system", "content": "Tapasztalt fejlesztő asszisztens vagy."},
        {"role": "user", "content": "Írj egy FastAPI health check végpontot!"},
    ],
)
print(response.choices[0].message.content)`,
    },
    curl: {
      label: "cURL",
      code: `curl -X POST "${API_BASE_URL}/v1/chat/completions" \\
  -H "Authorization: Bearer ${sampleKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "qwen2.5-coder:14b",
    "messages": [
      {"role": "user", "content": "Működik a G-Brain AI API?"}
    ]
  }'`,
    },
    typescript: {
      label: "TypeScript / Fetch",
      code: `const res = await fetch("${API_BASE_URL}/v1/chat/completions", {
  method: "POST",
  headers: {
    "Authorization": "Bearer ${sampleKey}",
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    model: "qwen2.5-coder:14b",
    messages: [{ role: "user", content: "Adj egy TypeScript segédfüggvényt!" }],
  }),
});
const data = await res.json();
console.log(data.choices[0].message.content);`,
    },
    continue: {
      label: "VS Code (Continue.dev)",
      code: `{
  "models": [
    {
      "title": "G-Brain (Qwen Coder)",
      "provider": "openai",
      "model": "qwen2.5-coder:14b",
      "apiBase": "${API_BASE_URL}/v1",
      "apiKey": "${sampleKey}"
    }
  ]
}`,
    },
  };

  const copySecret = async () => {
    if (!createdKey) return;
    await navigator.clipboard.writeText(createdKey.secret_key);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  };

  const copySnippet = async () => {
    await navigator.clipboard.writeText(snippets[snippetTab].code);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 2000);
  };

  return (
    <AppShell
      title="API-kulcsok"
      subtitle="OpenAI-kompatibilis API-hozzáférés kezelése rate limitinggel és SHA-256 hash tárolással"
    >
      <div className="space-y-6">
        {/* One-time secret reveal */}
        {createdKey && (
          <div className="glass-panel border-emerald-500/40 bg-emerald-500/[0.08] p-5">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                  <ShieldAlert className="h-4 w-4" />
                  Új API-kulcs létrehozva: {createdKey.name}
                </div>
                <p className="text-xs text-slate-300">
                  Másold ki most! Biztonsági okokból a teljes kulcsot csak egyszer jelenítjük meg, az adatbázisban csak a hash szerepel.
                </p>
              </div>
              <button
                onClick={() => setCreatedKey(null)}
                className="btn-secondary text-xs"
              >
                Bezárás
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <code className="flex-1 overflow-x-auto rounded-xl border border-emerald-500/30 bg-surface-950 px-3.5 py-2.5 font-mono text-xs text-emerald-200">
                {createdKey.secret_key}
              </code>
              <button onClick={copySecret} className="btn-primary shrink-0 text-xs">
                {copiedSecret ? (
                  <>
                    <Check className="h-4 w-4" />
                    Kimásolva
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Kulcs másolása
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Create new key form */}
        <div className="glass-panel p-5">
          <h2 className="text-sm font-semibold text-white">
            Új API-kulcs létrehozása
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Minden alkalmazáshoz vagy fejlesztői eszközhöz (VS Code, Python script, saját webalkalmazás) célszerű külön kulcsot készíteni.
          </p>

          <form
            onSubmit={handleCreate}
            className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]"
          >
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Kulcs neve
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="pl. VS Code Asszisztens / Saját Backend"
                className="input-dark"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Limit (kérés / perc)
              </label>
              <input
                type="number"
                min={1}
                max={10000}
                value={rateLimit}
                onChange={(e) => setRateLimit(Number(e.target.value))}
                className="input-dark font-mono"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-400">
                Lejárat (nap, opcionális)
              </label>
              <input
                type="number"
                min={1}
                max={3650}
                value={expiresDays}
                onChange={(e) => setExpiresDays(e.target.value)}
                placeholder="Nem jár le"
                className="input-dark font-mono"
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={creating || !name.trim()}
                className="btn-primary h-[42px] w-full py-0"
              >
                <Plus className="h-4 w-4" />
                {creating ? "Generálás..." : "Kulcs generálása"}
              </button>
            </div>
          </form>

          {error && (
            <p className="mt-3 text-xs text-red-400">{error}</p>
          )}
        </div>

        {/* Keys list table */}
        <div className="glass-panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-400" />
              <h2 className="text-sm font-semibold text-white">
                Meglévő API-kulcsok ({keys.length})
              </h2>
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Betöltés...
            </div>
          ) : keys.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Még nem hoztál létre API-kulcsot. Generálj egyet fent a kezdéshez!
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.06] bg-white/[0.02] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-3">Név</th>
                    <th className="px-5 py-3">Prefix</th>
                    <th className="px-5 py-3">Limit</th>
                    <th className="px-5 py-3">Hívások</th>
                    <th className="px-5 py-3">Utoljára használva</th>
                    <th className="px-5 py-3">Állapot</th>
                    <th className="px-5 py-3 text-right">Műveletek</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {keys.map((k) => (
                    <tr key={k.id} className="hover:bg-white/[0.02]">
                      <td className="px-5 py-3.5 font-medium text-white">
                        {k.name}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-cyan-300">
                        {k.key_prefix}••••••••
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-300">
                        {k.rate_limit_per_min}/perc
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-300">
                        {k.request_count}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-400">
                        {formatDate(k.last_used_at)}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                            k.is_active
                              ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                              : "border border-slate-500/30 bg-slate-500/15 text-slate-400"
                          }`}
                        >
                          {k.is_active ? "Aktív" : "Felfüggesztve"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleToggleActive(k)}
                            title={k.is_active ? "Felfüggesztés" : "Aktiválás"}
                            className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(k.id)}
                            title="Végleges törlés"
                            className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300 transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Integration code snippets */}
        <div className="glass-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-white">
                Gyors fejlesztői integráció (OpenAI-kompatibilis API)
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(snippets) as SnippetTab[]).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setSnippetTab(tab)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                    snippetTab === tab
                      ? "bg-indigo-500/20 text-indigo-200 border border-indigo-500/35"
                      : "text-slate-400 hover:bg-white/[0.05] hover:text-white border border-transparent"
                  }`}
                >
                  {snippets[tab].label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between border-b border-white/[0.06] bg-[#080b12] px-5 py-2.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
              {snippets[snippetTab].label}
            </span>
            <button
              onClick={copySnippet}
              className="btn-secondary px-2.5 py-1 text-xs"
            >
              {copiedSnippet ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Másolva
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Másolás
                </>
              )}
            </button>
          </div>
          <div className="bg-[#06080d] p-5">
            <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-slate-200">
              <code>{snippets[snippetTab].code}</code>
            </pre>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
