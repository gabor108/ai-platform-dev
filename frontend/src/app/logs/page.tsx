"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, ScrollText, Search } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";
import type { UsageLogItem } from "@/lib/types";

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("hu-HU", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function LogsPage() {
  const [logs, setLogs] = useState<UsageLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getLogs({
        limit: 200,
        ...(sourceFilter !== "all" ? { source: sourceFilter } : {}),
      });
      setLogs(data);
    } finally {
      setLoading(false);
    }
  }, [sourceFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const filtered = logs.filter((item) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      item.model.toLowerCase().includes(q) ||
      item.api_key_name.toLowerCase().includes(q) ||
      item.endpoint.toLowerCase().includes(q)
    );
  });

  return (
    <AppShell
      title="Használati napló"
      subtitle="Minden API-hívás, token-fogyasztás és válaszidő részletes nyomon követése"
      actions={
        <button onClick={loadLogs} className="btn-secondary text-xs">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Frissítés
        </button>
      }
    >
      <div className="space-y-4">
        {/* Filter bar */}
        <div className="glass-panel flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Keresés modell, API-kulcs vagy végpont szerint..."
              className="input-dark pl-10"
            />
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { id: "all", label: "Összes" },
              { id: "api", label: "Külső API (/v1)" },
              { id: "web_chat", label: "Web AI Chat" },
              { id: "agent", label: "G-Brain Ügynökök" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSourceFilter(tab.id)}
                className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                  sourceFilter === tab.id
                    ? "border border-indigo-500/40 bg-indigo-500/20 text-white"
                    : "border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="glass-panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <ScrollText className="h-4 w-4 text-indigo-400" />
              Naplóbejegyzések ({filtered.length})
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Napló betöltése...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Nincs a szűrésnek megfelelő naplóbejegyzés.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/[0.06] bg-white/[0.02] text-[11px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3">Időpont</th>
                    <th className="whitespace-nowrap px-4 py-3">Forrás</th>
                    <th className="whitespace-nowrap px-4 py-3">Kulcs / Kliens</th>
                    <th className="whitespace-nowrap px-4 py-3">Végpont</th>
                    <th className="whitespace-nowrap px-4 py-3">Modell</th>
                    <th className="whitespace-nowrap px-4 py-3">Prompt / Válasz</th>
                    <th className="whitespace-nowrap px-4 py-3">Válaszidő</th>
                    <th className="whitespace-nowrap px-4 py-3">HTTP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-white/[0.02]">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-400">
                        {formatDateTime(item.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[10px] ${
                            item.source === "api"
                              ? "bg-cyan-500/15 text-cyan-300"
                              : item.source === "agent"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-indigo-500/15 text-indigo-300"
                          }`}
                        >
                          {item.source === "api"
                            ? "API"
                            : item.source === "agent"
                            ? "AGENT"
                            : "CHAT"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-200">
                        {item.api_key_name}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-400">
                        {item.endpoint}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-cyan-300">
                        {item.model}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-300">
                        {item.prompt_tokens} / {item.completion_tokens}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-slate-400">
                        {item.latency_ms} ms
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 font-mono text-[10px] ${
                            item.status_code < 400
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-red-500/15 text-red-300"
                          }`}
                        >
                          {item.status_code}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
