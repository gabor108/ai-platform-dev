"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  BellRing,
  Bot,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { MarkdownContent } from "@/components/MarkdownContent";
import { showToast } from "@/components/ToastProvider";
import { api } from "@/lib/api";
import type { InboxItem, InboxSummary } from "@/lib/types";

type FilterTab = "all" | "pending" | "unread" | "urgent";

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("hu-HU", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function InboxPage() {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [summary, setSummary] = useState<InboxSummary | null>(null);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadInbox = useCallback(async () => {
    setLoading(true);
    try {
      const [list, sum] = await Promise.all([
        api.listInbox({
          ...(filter === "pending" ? { pending_only: true } : {}),
          ...(filter === "unread" ? { unread_only: true } : {}),
          ...(filter === "urgent" ? { severity: "urgent" } : {}),
        }),
        api.getInboxSummary(),
      ]);
      setItems(list);
      setSummary(sum);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  const handleDecision = async (
    item: InboxItem,
    decision: "approved" | "rejected"
  ) => {
    setBusyId(item.id);
    try {
      const updated = await api.decideInboxItem(
        item.id,
        decision,
        notes[item.id]?.trim()
      );
      setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
      const sum = await api.getInboxSummary();
      setSummary(sum);
      window.dispatchEvent(new Event("gbrain:inbox-updated"));
      showToast(
        decision === "approved"
          ? "Művelet jóváhagyva!"
          : "Művelet elutasítva.",
        {
          kind: decision === "approved" ? "success" : "info",
          description: item.agent_name,
        }
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkRead = async (item: InboxItem) => {
    const updated = await api.markInboxRead(item.id, !item.is_read);
    setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)));
    const sum = await api.getInboxSummary();
    setSummary(sum);
    window.dispatchEvent(new Event("gbrain:inbox-updated"));
  };

  const handleMarkAllRead = async () => {
    await api.markAllInboxRead();
    setItems((prev) => prev.map((i) => ({ ...i, is_read: true })));
    const sum = await api.getInboxSummary();
    setSummary(sum);
    window.dispatchEvent(new Event("gbrain:inbox-updated"));
  };

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <AppShell
      title="Értesítések & Jóváhagyások"
      subtitle="Proaktív ügynök-riasztások és Human-in-the-Loop jóváhagyási központ"
      actions={
        <div className="flex items-center gap-2">
          <button
            onClick={handleMarkAllRead}
            disabled={!summary || summary.unread_count === 0}
            className="btn-secondary text-xs"
          >
            <CheckCheck className="h-4 w-4 text-emerald-400" />
            <span className="hidden sm:inline">Mind olvasott</span>
          </button>
          <button onClick={loadInbox} className="btn-secondary text-xs">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Summary & Filter Bar */}
        <div className="glass-panel flex flex-col justify-between gap-4 p-4 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "all" as const, label: "Összes", count: items.length },
              {
                id: "pending" as const,
                label: "Jóváhagyásra vár",
                count: summary?.pending_approvals ?? 0,
              },
              {
                id: "unread" as const,
                label: "Olvasatlan",
                count: summary?.unread_count ?? 0,
              },
              {
                id: "urgent" as const,
                label: "Sürgős",
                count: summary?.urgent_count ?? 0,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                  filter === tab.id
                    ? "border border-indigo-500/40 bg-indigo-500/20 text-white"
                    : "border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                }`}
              >
                {tab.label}
                <span className="rounded-full bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px]">
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          <Link href="/agents" className="btn-primary text-xs">
            <Bot className="h-4 w-4" />
            Ügynök futtatása
          </Link>
        </div>

        {/* Feed */}
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="glass-panel h-36 animate-pulse bg-surface-900/50"
              />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="glass-panel p-10 text-center">
            <BellRing className="mx-auto mb-3 h-8 w-8 text-slate-600" />
            <p className="text-sm font-medium text-slate-300">
              Nincs megjeleníthető értesítés ebben a nézetben.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Futtass le egy ügynököt a{" "}
              <Link href="/agents" className="text-indigo-400 hover:underline">
                G-Brain Ügynökök
              </Link>{" "}
              oldalon, és az új jelentése azonnal itt jelenik meg!
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => {
              const expanded = Boolean(expandedIds[item.id]);
              const isPending =
                item.requires_approval && item.approval_status === "pending";

              const severityBadge =
                item.severity === "urgent"
                  ? {
                      icon: ShieldAlert,
                      label: "Sürgős",
                      cls: "border-red-500/35 bg-red-500/15 text-red-300",
                    }
                  : item.severity === "warning"
                  ? {
                      icon: AlertTriangle,
                      label: "Figyelmeztetés",
                      cls: "border-amber-500/35 bg-amber-500/15 text-amber-300",
                    }
                  : {
                      icon: Info,
                      label: "Riport",
                      cls: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300",
                    };
              const SevIcon = severityBadge.icon;

              return (
                <div
                  key={item.id}
                  className={`glass-panel p-5 transition ${
                    !item.is_read
                      ? "border-indigo-500/35 bg-indigo-500/[0.04]"
                      : ""
                  }`}
                >
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.is_read && (
                          <span className="h-2 w-2 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400" />
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${severityBadge.cls}`}
                        >
                          <SevIcon className="h-3 w-3" />
                          {severityBadge.label}
                        </span>
                        <span className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] text-indigo-300">
                          {item.agent_name}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {formatDateTime(item.created_at)}
                        </span>
                      </div>

                      <h3 className="text-sm font-semibold text-white">
                        {item.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-300">
                        {item.summary}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        onClick={() => handleMarkRead(item)}
                        className="btn-secondary px-2.5 py-1.5 text-xs"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {item.is_read ? "Olvasatlanra" : "Olvasott"}
                      </button>
                      {item.details && (
                        <button
                          onClick={() => toggleExpand(item.id)}
                          className="btn-secondary px-2.5 py-1.5 text-xs"
                        >
                          Részletek
                          {expanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Markdown details */}
                  {expanded && item.details && (
                    <div className="mt-4 rounded-xl border border-white/[0.08] bg-surface-950/70 p-4">
                      <MarkdownContent content={item.details} />
                    </div>
                  )}

                  {/* Human-in-the-Loop Approval Gate */}
                  {item.proposed_action && (
                    <div
                      className={`mt-4 rounded-xl border p-4 ${
                        isPending
                          ? "border-amber-500/30 bg-amber-500/[0.06]"
                          : item.approval_status === "approved"
                          ? "border-emerald-500/30 bg-emerald-500/[0.06]"
                          : "border-red-500/25 bg-red-500/[0.05]"
                      }`}
                    >
                      <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            Javasolt művelet (Human-in-the-Loop)
                          </p>
                          <p className="mt-1 text-xs font-medium text-white">
                            {item.proposed_action}
                          </p>
                          {item.action_note && (
                            <p className="mt-1 font-mono text-[11px] text-slate-400">
                              Megjegyzés: {item.action_note}
                            </p>
                          )}
                        </div>

                        {isPending ? (
                          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
                            <input
                              type="text"
                              value={notes[item.id] || ""}
                              onChange={(e) =>
                                setNotes((prev) => ({
                                  ...prev,
                                  [item.id]: e.target.value,
                                }))
                              }
                              placeholder="Megjegyzés (opcionális)"
                              className="input-dark h-9 w-44 text-xs"
                            />
                            <button
                              onClick={() => handleDecision(item, "approved")}
                              disabled={busyId === item.id}
                              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-500/90 px-3.5 text-xs font-medium text-surface-950 hover:bg-emerald-400 transition"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Jóváhagyás
                            </button>
                            <button
                              onClick={() => handleDecision(item, "rejected")}
                              disabled={busyId === item.id}
                              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 text-xs font-medium text-red-200 hover:bg-red-500/25 transition"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Elutasítás
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                              item.approval_status === "approved"
                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                                : "bg-red-500/20 text-red-300 border border-red-500/35"
                            }`}
                          >
                            {item.approval_status === "approved" ? (
                              <>
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Jóváhagyva
                              </>
                            ) : (
                              <>
                                <XCircle className="h-3.5 w-3.5" />
                                Elutasítva
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Future Mobile / Telegram Bridge Readiness Note */}
        <div className="glass-panel flex flex-col justify-between gap-3 border-white/[0.06] bg-white/[0.02] p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-500/25 bg-cyan-500/10 text-cyan-300">
              <Smartphone className="h-4 w-4" />
            </div>
            <div className="text-xs">
              <p className="font-medium text-slate-200">
                Mobilapp & Telegram Push kompatibilis API
              </p>
              <p className="text-slate-500">
                A későbbi mobilappod ugyanebből a végpontból kapja az értesítéseket:{" "}
                <code className="font-mono text-cyan-300">
                  GET /api/inbox/summary
                </code>{" "}
                és{" "}
                <code className="font-mono text-cyan-300">
                  POST /api/inbox/&#123;id&#125;/decision
                </code>
              </p>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
