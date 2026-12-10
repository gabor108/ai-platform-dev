"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  GitBranch,
  Mail,
  Plug,
  Save,
  Send,
  Smartphone,
  Webhook,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { showToast } from "@/components/ToastProvider";
import { api } from "@/lib/api";
import type {
  NotificationSettings,
  NotificationTestResult,
  SchedulerStatus,
} from "@/lib/types";

function formatTime(iso: string | null): string {
  if (!iso) return "Még nem futott";
  return new Date(iso).toLocaleTimeString("hu-HU", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function IntegrationsPage() {
  const [notif, setNotif] = useState<NotificationSettings | null>(null);
  const [sched, setSched] = useState<SchedulerStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramToken, setTelegramToken] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");
  const [webhookEnabled, setWebhookEnabled] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [notifyUrgent, setNotifyUrgent] = useState(true);
  const [notifyApproval, setNotifyApproval] = useState(true);
  const [notifyReminders, setNotifyReminders] = useState(true);

  const [schedEnabled, setSchedEnabled] = useState(true);
  const [schedInterval, setSchedInterval] = useState(60);

  const [savingNotif, setSavingNotif] = useState(false);
  const [savingSched, setSavingSched] = useState(false);
  const [testingChannel, setTestingChannel] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<NotificationTestResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [n, s] = await Promise.all([
        api.getNotificationSettings(),
        api.getSchedulerStatus(),
      ]);
      setNotif(n);
      setSched(s);
      setTelegramEnabled(n.telegram_enabled);
      setTelegramChatId(n.telegram_chat_id);
      setWebhookEnabled(n.webhook_enabled);
      setWebhookUrl(n.webhook_url);
      setNotifyUrgent(n.notify_on_urgent);
      setNotifyApproval(n.notify_on_approval);
      setNotifyReminders(n.notify_on_reminders);
      setSchedEnabled(s.enabled);
      setSchedInterval(s.interval_seconds);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveNotif = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNotif(true);
    setNotice(null);
    try {
      const updated = await api.updateNotificationSettings({
        telegram_enabled: telegramEnabled,
        ...(telegramToken.trim()
          ? { telegram_bot_token: telegramToken.trim() }
          : {}),
        telegram_chat_id: telegramChatId.trim(),
        webhook_enabled: webhookEnabled,
        webhook_url: webhookUrl.trim(),
        notify_on_urgent: notifyUrgent,
        notify_on_approval: notifyApproval,
        notify_on_reminders: notifyReminders,
      });
      setNotif(updated);
      setTelegramToken("");
      setNotice("Értesítési csatornák elmentve!");
    } finally {
      setSavingNotif(false);
    }
  };

  const handleTestChannel = async (channel: "telegram" | "webhook") => {
    setTestingChannel(channel);
    setTestResult(null);
    try {
      const res = await api.testNotification(channel);
      setTestResult(res);
    } finally {
      setTestingChannel(null);
    }
  };

  const handleSaveScheduler = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSched(true);
    setNotice(null);
    try {
      const updated = await api.updateSchedulerStatus({
        enabled: schedEnabled,
        interval_seconds: schedInterval,
      });
      setSched(updated);
      setNotice("Háttér-ütemező beállításai frissítve!");
      showToast("Háttér-ütemező frissítve!", {
        description: updated.enabled
          ? `Aktív (${updated.interval_seconds} mp ciklus)`
          : "Szüneteltetve",
      });
    } finally {
      setSavingSched(false);
    }
  };

  return (
    <AppShell
      title="Integrációk & Háttér-Ütemező"
      subtitle="Telefonos Telegram / Webhook push értesítők, automatikus ütemező és MCP csatlakozók"
    >
      {loading ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="glass-panel h-64 animate-pulse bg-surface-900/50" />
          <div className="glass-panel h-64 animate-pulse bg-surface-900/50" />
        </div>
      ) : (
        <div className="space-y-6">
          {notice && (
            <div className="glass-panel border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 animate-page-in">
              {notice}
            </div>
          )}

          {/* Background Scheduler Control */}
          <div className="glass-panel p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-300">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-white">
                      Automatikus Háttér-Ütemező (Scheduler)
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] ${
                        sched?.enabled && sched?.running
                          ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                          : "border border-amber-500/30 bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {sched?.enabled && sched?.running ? "AKTÍV" : "SZÜNETEL"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Automatikusan küldi a közelgő időpont-emlékeztetőket és lefuttatja az ütemezett G-Brain ügynököket.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-slate-400">
                <span>Ciklusok: {sched?.total_ticks ?? 0}</span>
                <span>Emlékeztetők: {sched?.auto_reminders_sent ?? 0}</span>
                <span>Utolsó tick: {formatTime(sched?.last_tick_at ?? null)}</span>
              </div>
            </div>

            <form
              onSubmit={handleSaveScheduler}
              className="mt-5 flex flex-wrap items-end gap-4 border-t border-white/[0.08] pt-4"
            >
              <label className="flex h-[42px] cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-surface-950/70 px-4 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={schedEnabled}
                  onChange={(e) => setSchedEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-surface-950 text-indigo-500"
                />
                Háttér-ütemező engedélyezése
              </label>

              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  Ellenőrzési időköz
                </label>
                <select
                  value={schedInterval}
                  onChange={(e) => setSchedInterval(Number(e.target.value))}
                  className="input-dark w-44 font-mono text-xs"
                >
                  <option value={30}>30 másodpercenként</option>
                  <option value={60}>60 másodpercenként</option>
                  <option value={120}>2 percenként</option>
                  <option value={300}>5 percenként</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={savingSched}
                className="btn-primary h-[42px] py-0 text-xs"
              >
                <Save className="h-4 w-4" />
                {savingSched ? "Mentés..." : "Ütemező mentése"}
              </button>
            </form>
          </div>

          {/* Telegram & Webhook Push Notifications */}
          <form onSubmit={handleSaveNotif} className="grid gap-6 lg:grid-cols-2">
            {/* Telegram Bot */}
            <div className="glass-panel flex flex-col justify-between p-6">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/15 text-cyan-300">
                      <Send className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-white">
                        Telegram Bot Push (Telefonra)
                      </h2>
                      <p className="text-xs text-slate-400">
                        Azonnali riasztások a telefonodra minden fontos ügynök-találatról.
                      </p>
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={telegramEnabled}
                      onChange={(e) => setTelegramEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-surface-950 text-cyan-500"
                    />
                    Aktív
                  </label>
                </div>

                <div className="rounded-xl border border-white/[0.07] bg-surface-950/70 p-3.5 text-[11px] leading-relaxed text-slate-400">
                  <p className="font-medium text-slate-200">
                    Gyors beállítás (2 perc):
                  </p>
                  <p className="mt-1">
                    1. Telegramon írj a <code className="text-cyan-300">@BotFather</code>-nak: <code className="text-slate-200">/newbot</code> → kapsz egy Bot Tokent.
                  </p>
                  <p>
                    2. Írj egy üzenetet az új botodnak, majd a <code className="text-cyan-300">@userinfobot</code> megmondja a Chat ID-dat.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Telegram Bot Token
                  </label>
                  <input
                    type="password"
                    value={telegramToken}
                    onChange={(e) => setTelegramToken(e.target.value)}
                    placeholder={
                      notif?.has_telegram_token
                        ? "•••••••• (token elmentve)"
                        : "123456789:AAH..."
                    }
                    className="input-dark font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Telegram Chat ID
                  </label>
                  <input
                    value={telegramChatId}
                    onChange={(e) => setTelegramChatId(e.target.value)}
                    placeholder="pl. 987654321"
                    className="input-dark font-mono text-xs"
                  />
                </div>
              </div>

              <div className="mt-5 flex justify-end border-t border-white/[0.08] pt-4">
                <button
                  type="button"
                  onClick={() => handleTestChannel("telegram")}
                  disabled={testingChannel === "telegram"}
                  className="btn-secondary text-xs"
                >
                  <Send className="h-3.5 w-3.5 text-cyan-400" />
                  {testingChannel === "telegram"
                    ? "Küldés..."
                    : "Teszt Telegram küldése"}
                </button>
              </div>
            </div>

            {/* Webhook + Trigger Filters */}
            <div className="glass-panel flex flex-col justify-between p-6">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-violet-500/30 bg-violet-500/15 text-violet-300">
                      <Webhook className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-white">
                        Discord / Egyedi Webhook & Szűrők
                      </h2>
                      <p className="text-xs text-slate-400">
                        Küldj JSON / Discord értesítést saját szerveredre vagy későbbi mobilappodnak.
                      </p>
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={webhookEnabled}
                      onChange={(e) => setWebhookEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-surface-950 text-violet-500"
                    />
                    Aktív
                  </label>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Webhook URL (Discord / n8n / Saját Push Gateway)
                  </label>
                  <input
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://discord.com/api/webhooks/..."
                    className="input-dark font-mono text-xs"
                  />
                </div>

                <div className="space-y-2.5 rounded-xl border border-white/[0.07] bg-surface-950/70 p-4">
                  <p className="text-xs font-semibold text-white">
                    Mikor küldjön azonnali értesítést?
                  </p>
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={notifyUrgent}
                      onChange={(e) => setNotifyUrgent(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-surface-950 text-indigo-500"
                    />
                    Sürgős riasztásoknál (pl. pénzügyi anomália, szerverhiba)
                  </label>
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={notifyApproval}
                      onChange={(e) => setNotifyApproval(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-surface-950 text-indigo-500"
                    />
                    Jóváhagyásra váró ügynök-javaslatoknál (Human-in-the-Loop)
                  </label>
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={notifyReminders}
                      onChange={(e) => setNotifyReminders(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 bg-surface-950 text-indigo-500"
                    />
                    Időpont-GBrain találatoknál és közelgő emlékeztetőknél
                  </label>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-4">
                <button
                  type="button"
                  onClick={() => handleTestChannel("webhook")}
                  disabled={testingChannel === "webhook"}
                  className="btn-secondary text-xs"
                >
                  <Webhook className="h-3.5 w-3.5 text-violet-400" />
                  {testingChannel === "webhook"
                    ? "Küldés..."
                    : "Teszt Webhook"}
                </button>
                <button
                  type="submit"
                  disabled={savingNotif}
                  className="btn-primary text-xs"
                >
                  <Save className="h-4 w-4" />
                  {savingNotif ? "Mentés..." : "Csatornák mentése"}
                </button>
              </div>
            </div>
          </form>

          {testResult && (
            <div
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-xs animate-page-in ${
                testResult.ok
                  ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-200"
                  : "border-red-500/35 bg-red-500/10 text-red-200"
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0 text-red-400" />
              )}
              <span>
                <strong>{testResult.channel.toUpperCase()}:</strong>{" "}
                {testResult.message}
              </span>
            </div>
          )}

          {/* Future MCP & Mobile Connectors */}
          <div className="glass-panel p-6">
            <div className="flex items-center gap-2.5">
              <Plug className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-white">
                MCP & Mobil Csatlakozók (Erős AI-gépre előkészítve)
              </h2>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  icon: GitBranch,
                  name: "GitHub MCP",
                  desc: "PR review, issue elemzés és repó figyelés a Kód-GBrain számára.",
                  status: "Előkészítve",
                },
                {
                  icon: Mail,
                  name: "Gmail / IMAP MCP",
                  desc: "Valódi beérkező levelek szűrése és válaszpiszkozatok a Postás-GBrain-hez.",
                  status: "Előkészítve",
                },
                {
                  icon: Clock,
                  name: "Google Naptár & Web Foglaló",
                  desc: "Valódi fodrász/orvosi foglaló oldalak figyelése az Időpont-GBrain-nel.",
                  status: "Előkészítve",
                },
                {
                  icon: Smartphone,
                  name: "G-Brain Mobilapp API",
                  desc: "JWT + `/api/inbox` + `/api/agents` készen áll Flutter / React Native apphoz.",
                  status: "API Kész",
                },
              ].map((conn) => {
                const Icon = conn.icon;
                return (
                  <div
                    key={conn.name}
                    className="rounded-xl border border-white/[0.07] bg-surface-950/70 p-4"
                  >
                    <div className="flex items-center justify-between">
                      <Icon className="h-4 w-4 text-indigo-400" />
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                          conn.status === "API Kész"
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : "bg-white/[0.06] text-slate-400 border border-white/10"
                        }`}
                      >
                        {conn.status}
                      </span>
                    </div>
                    <p className="mt-2.5 text-xs font-semibold text-white">
                      {conn.name}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                      {conn.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
