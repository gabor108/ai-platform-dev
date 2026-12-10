"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  BellRing,
  BookOpen,
  CalendarClock,
  Clock,
  Cpu,
  Gauge,
  HardDrive,
  KeyRound,
  MessageSquareCode,
  RefreshCw,
  Server,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { GBrainAvatar } from "@/components/GBrainAvatar";
import { StatCard } from "@/components/StatCard";
import { showToast } from "@/components/ToastProvider";
import { api } from "@/lib/api";
import type { DailyBriefing, DashboardStats } from "@/lib/types";

function formatNumber(n: number): string {
  return new Intl.NumberFormat("hu-HU").format(n);
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("hu-HU", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function MeterBar({
  label,
  valueText,
  percent,
  colorClass,
}: {
  label: string;
  valueText: string;
  percent: number;
  colorClass: string;
}) {
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono text-slate-200">{valueText}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [briefing, setBriefing] = useState<DailyBriefing | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [runningDaily, setRunningDaily] = useState(false);

  const loadStats = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [data, brief] = await Promise.all([
        api.getDashboardStats(),
        api.getDailyBriefing().catch(() => null),
      ]);
      setStats(data);
      setBriefing(brief);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const handleDailyRun = async () => {
    setRunningDaily(true);
    try {
      const results = await api.runAllAgents();
      window.dispatchEvent(new Event("gbrain:inbox-updated"));
      await loadStats(true);
      showToast(`Napi G-Brain ellenőrzés kész (${results.length} ügynök)!`, {
        description: "Az új jelentések megérkeztek az Értesítések közé.",
      });
    } finally {
      setRunningDaily(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const maxDailyReq = Math.max(
    1,
    ...(stats?.daily_series.map((d) => d.requests) ?? [1])
  );

  return (
    <AppShell
      title="AI Dashboard"
      subtitle="Rendszerállapot, API-forgalom és távoli AI-szerver telemetria"
      actions={
        <div className="flex items-center gap-2">
          <button
            onClick={() => loadStats(true)}
            disabled={refreshing}
            className="btn-secondary"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Frissítés</span>
          </button>
          <Link href="/chat" className="btn-primary">
            <MessageSquareCode className="h-4 w-4" />
            <span className="hidden sm:inline">AI Chat</span>
          </Link>
        </div>
      }
    >
      {loading || !stats ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="glass-panel h-28 animate-pulse bg-surface-900/50"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* G-Brain Daily Briefing Hero */}
          {briefing && (
            <div className="glass-panel border-indigo-500/30 bg-gradient-to-r from-indigo-500/12 via-surface-900/90 to-cyan-500/10 p-5">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                <div className="flex items-center gap-4">
                  <GBrainAvatar
                    size="md"
                    mood={
                      runningDaily
                        ? "thinking"
                        : briefing.pending_approvals > 0
                        ? "alert"
                        : "idle"
                    }
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-white">
                        {briefing.greeting}
                      </h2>
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300">
                        {briefing.active_agents} ÜGYNÖK AKTÍV
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] ${
                          briefing.scheduler_enabled
                            ? "border-cyan-500/30 bg-cyan-500/15 text-cyan-300"
                            : "border-white/10 bg-white/[0.04] text-slate-400"
                        }`}
                      >
                        ÜTEMEZŐ: {briefing.scheduler_enabled ? "BE" : "KI"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-300">
                      {briefing.headline}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    onClick={handleDailyRun}
                    disabled={runningDaily}
                    className="btn-primary text-xs"
                  >
                    <Zap className="h-3.5 w-3.5" />
                    {runningDaily ? "Ellenőrzés..." : "Napi G-Brain Ellenőrzés"}
                  </button>
                  <Link href="/models" className="btn-secondary text-xs">
                    <Server className="h-3.5 w-3.5 text-amber-300" />
                    Szerver
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              {/* 3 quick briefing highlights */}
              <div className="mt-4 grid gap-3 border-t border-white/[0.08] pt-4 md:grid-cols-3">
                <Link
                  href="/bookings"
                  className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-surface-950/60 px-3.5 py-2.5 hover:border-violet-500/40 transition"
                >
                  <CalendarClock className="h-4 w-4 shrink-0 text-violet-400" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">
                      Következő időpont
                    </p>
                    <p className="truncate text-xs font-medium text-white">
                      {briefing.upcoming_appointments[0]
                        ? briefing.upcoming_appointments[0].title
                        : "Nincs közelgő foglalás"}
                    </p>
                  </div>
                </Link>

                <Link
                  href="/inbox"
                  className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-surface-950/60 px-3.5 py-2.5 hover:border-amber-500/40 transition"
                >
                  <BellRing className="h-4 w-4 shrink-0 text-amber-400" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">
                      Jóváhagyásra vár
                    </p>
                    <p className="truncate text-xs font-medium text-white">
                      {briefing.pending_approvals > 0
                        ? `${briefing.pending_approvals} ügynök-javaslat (${briefing.unread_notifications} olvasatlan)`
                        : "Minden jóváhagyás rendezve"}
                    </p>
                  </div>
                </Link>

                <Link
                  href="/knowledge"
                  className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-surface-950/60 px-3.5 py-2.5 hover:border-cyan-500/40 transition"
                >
                  <BookOpen className="h-4 w-4 shrink-0 text-cyan-400" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-400">
                      Memória & Tudásbázis
                    </p>
                    <p className="truncate text-xs font-medium text-white">
                      {briefing.active_memories} aktív szabály ·{" "}
                      {briefing.knowledge_docs} dokumentum
                    </p>
                  </div>
                </Link>
              </div>
            </div>
          )}

          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="API & Chat hívások"
              value={formatNumber(stats.total_requests)}
              hint={`Ma: ${formatNumber(stats.requests_today)} kérés`}
              icon={Activity}
              accent="indigo"
            />
            <StatCard
              title="Összes token"
              value={formatNumber(stats.total_tokens)}
              hint={`Hibaarány: ${stats.error_rate_percent}%`}
              icon={Zap}
              accent="cyan"
            />
            <StatCard
              title="Átlagos válaszidő"
              value={`${stats.avg_latency_ms} ms`}
              hint={`${stats.total_conversations} mentett beszélgetés`}
              icon={Clock}
              accent="emerald"
            />
            <StatCard
              title="Aktív API-kulcsok"
              value={stats.active_api_keys}
              hint="OpenAI-kompatibilis /v1"
              icon={KeyRound}
              accent="amber"
            />
          </div>

          {/* Charts & Server Telemetry */}
          <div className="grid gap-6 xl:grid-cols-3">
            {/* 7-day traffic chart */}
            <div className="glass-panel flex flex-col justify-between p-5 xl:col-span-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      7 napos API-forgalom
                    </h3>
                    <p className="text-xs text-slate-400">
                      Napi kérésszám és tokenforgalom alakulása
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-slate-400">
                    Utolsó 7 nap
                  </span>
                </div>

                <div className="relative mt-6 h-52 pt-4">
                  {/* Subtle background grid lines */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-7 top-4 flex flex-col justify-between">
                    <div className="border-t border-dashed border-white/[0.06]" />
                    <div className="border-t border-dashed border-white/[0.06]" />
                    <div className="border-t border-dashed border-white/[0.06]" />
                    <div className="border-t border-white/[0.08]" />
                  </div>

                  <div className="relative z-10 grid h-full grid-cols-7 gap-3">
                    {stats.daily_series.map((point, idx) => {
                      const barHeightPx =
                        point.requests === 0
                          ? 6
                          : Math.max(
                              18,
                              Math.round((point.requests / maxDailyReq) * 124)
                            );
                      const shortDate = point.date.slice(5);
                      return (
                        <div
                          key={point.date}
                          className="group flex h-full flex-col items-center justify-end"
                        >
                          <div className="flex w-full flex-1 flex-col items-center justify-end pb-2">
                            <span
                              className={`mb-1.5 font-mono text-[11px] transition ${
                                point.requests > 0
                                  ? "font-medium text-cyan-300"
                                  : "text-slate-600 group-hover:text-slate-400"
                              }`}
                            >
                              {point.requests}
                            </span>
                            <div
                              className="animate-bar-grow w-full max-w-[68px] rounded-t-lg bg-gradient-to-t from-indigo-600/85 to-cyan-400/95 transition-all duration-300 group-hover:brightness-125"
                              style={{
                                height: `${barHeightPx}px`,
                                opacity: point.requests === 0 ? 0.22 : 1,
                                animationDelay: `${idx * 55}ms`,
                              }}
                              title={`${point.date}: ${point.requests} kérés, ${point.tokens} token`}
                            />
                          </div>
                          <span className="font-mono text-[11px] text-slate-500">
                            {shortDate}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Model breakdown */}
              <div className="mt-6 border-t border-white/[0.08] pt-4">
                <p className="mb-3 text-xs font-medium text-slate-400">
                  Használat modellek szerint
                </p>
                {stats.model_breakdown.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Még nincs rögzített hívás. Próbáld ki az{" "}
                    <Link
                      href="/chat"
                      className="text-indigo-400 hover:underline"
                    >
                      AI Chatet
                    </Link>{" "}
                    vagy egy API-hívást!
                  </p>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {stats.model_breakdown.map((m) => (
                      <div
                        key={m.model}
                        className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                      >
                        <span className="truncate font-mono text-xs text-slate-200">
                          {m.model}
                        </span>
                        <span className="ml-2 shrink-0 font-mono text-xs text-cyan-300">
                          {m.requests} hívás · {formatNumber(m.tokens)} tok
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* AI Server Telemetry */}
            <div className="glass-panel flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-cyan-400" />
                    <h3 className="text-sm font-semibold text-white">
                      AI Szerver Telemetria
                    </h3>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase ${
                      stats.telemetry.status === "online"
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : stats.telemetry.status === "demo"
                        ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                        : "bg-red-500/15 text-red-300 border border-red-500/30"
                    }`}
                  >
                    {stats.telemetry.status}
                  </span>
                </div>

                <div className="mt-3 rounded-xl border border-white/[0.06] bg-surface-950/70 p-3">
                  <p className="text-xs font-medium text-slate-200">
                    {stats.telemetry.server_label}
                  </p>
                  <p className="mt-1 break-words font-mono text-[11px] leading-snug text-slate-500">
                    {stats.telemetry.endpoint}
                  </p>
                  <p className="mt-1.5 text-[11px] text-indigo-300">
                    {stats.telemetry.gpu_name}
                  </p>
                </div>

                <div className="mt-5 space-y-3.5">
                  <MeterBar
                    label="GPU kihasználtság"
                    valueText={
                      stats.telemetry.is_simulated
                        ? `${stats.telemetry.gpu_util_percent}% (demo)`
                        : "Távoli node"
                    }
                    percent={stats.telemetry.gpu_util_percent}
                    colorClass="bg-gradient-to-r from-indigo-500 to-cyan-400"
                  />
                  <MeterBar
                    label="VRAM memória"
                    valueText={
                      stats.telemetry.vram_total_gb > 0
                        ? `${stats.telemetry.vram_used_gb} / ${stats.telemetry.vram_total_gb} GB`
                        : "N/A"
                    }
                    percent={
                      stats.telemetry.vram_total_gb > 0
                        ? (stats.telemetry.vram_used_gb /
                            stats.telemetry.vram_total_gb) *
                          100
                        : 0
                    }
                    colorClass="bg-gradient-to-r from-violet-500 to-fuchsia-400"
                  />
                  <MeterBar
                    label="CPU terhelés"
                    valueText={
                      stats.telemetry.is_simulated
                        ? `${stats.telemetry.cpu_percent}% (demo)`
                        : "N/A"
                    }
                    percent={stats.telemetry.cpu_percent}
                    colorClass="bg-gradient-to-r from-emerald-500 to-teal-400"
                  />
                  <MeterBar
                    label="Rendszer RAM"
                    valueText={
                      stats.telemetry.ram_total_gb > 0
                        ? `${stats.telemetry.ram_used_gb} / ${stats.telemetry.ram_total_gb} GB`
                        : "N/A"
                    }
                    percent={
                      stats.telemetry.ram_total_gb > 0
                        ? (stats.telemetry.ram_used_gb /
                            stats.telemetry.ram_total_gb) *
                          100
                        : 0
                    }
                    colorClass="bg-gradient-to-r from-amber-500 to-orange-400"
                  />
                </div>
              </div>

              <div className="mt-5 border-t border-white/[0.08] pt-4">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <HardDrive className="h-3.5 w-3.5 text-slate-500" />
                    Aktív / Betöltött modellek
                  </span>
                  <Gauge className="h-3.5 w-3.5 text-slate-500" />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {stats.telemetry.loaded_models.length === 0 ? (
                    <span className="text-xs text-slate-500">Nincs aktív modell</span>
                  ) : (
                    stats.telemetry.loaded_models.map((m) => (
                      <span
                        key={m}
                        className="rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-1 font-mono text-[11px] text-indigo-200"
                      >
                        {m}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Recent Requests */}
          <div className="glass-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Legutóbbi API-hívások
                </h3>
                <p className="text-xs text-slate-400">
                  Valós idejű napló a webes chatről és a külső API-kliensekről
                </p>
              </div>
              <Link
                href="/logs"
                className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
              >
                Teljes napló →
              </Link>
            </div>

            {stats.recent_logs.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Még nem történt API-hívás. Indíts egy beszélgetést az{" "}
                <Link href="/chat" className="text-indigo-400 hover:underline">
                  AI Chat
                </Link>{" "}
                oldalon, vagy teszteld az API-t!
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.06] bg-white/[0.02] text-[11px] uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-5 py-3">Idő</th>
                      <th className="px-5 py-3">Forrás / Kulcs</th>
                      <th className="px-5 py-3">Modell</th>
                      <th className="px-5 py-3">Tokenek</th>
                      <th className="px-5 py-3">Válaszidő</th>
                      <th className="px-5 py-3">Státusz</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {stats.recent_logs.map((log) => (
                      <tr key={log.id} className="hover:bg-white/[0.02]">
                        <td className="whitespace-nowrap px-5 py-3 font-mono text-slate-400">
                          {formatTime(log.created_at)}
                        </td>
                        <td className="px-5 py-3">
                          <span className="font-medium text-slate-200">
                            {log.api_key_name}
                          </span>
                          <span className="ml-2 font-mono text-[10px] text-slate-500">
                            {log.endpoint}
                          </span>
                        </td>
                        <td className="px-5 py-3 font-mono text-cyan-300">
                          {log.model}
                        </td>
                        <td className="px-5 py-3 font-mono text-slate-300">
                          {formatNumber(log.total_tokens)}
                        </td>
                        <td className="px-5 py-3 font-mono text-slate-400">
                          {log.latency_ms} ms
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 font-mono text-[10px] ${
                              log.status_code < 400
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-red-500/15 text-red-300"
                            }`}
                          >
                            {log.status_code}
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
      )}
    </AppShell>
  );
}
