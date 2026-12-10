"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Code2,
  GraduationCap,
  Mail,
  MessageSquareCode,
  Play,
  Plus,
  Power,
  Radar,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { GBrainAvatar, type GBrainTheme } from "@/components/GBrainAvatar";
import { showToast } from "@/components/ToastProvider";
import { api } from "@/lib/api";
import type { AgentItem, AgentRunResult, ModelInfo } from "@/lib/types";

function resolveAgentTheme(agent: AgentItem): GBrainTheme {
  if (
    agent.accent === "indigo" ||
    agent.accent === "cyan" ||
    agent.accent === "emerald" ||
    agent.accent === "amber" ||
    agent.accent === "violet" ||
    agent.accent === "rose"
  ) {
    return agent.accent;
  }
  switch (agent.category) {
    case "coding":
      return "indigo";
    case "email":
      return "cyan";
    case "finance":
      return "emerald";
    case "monitoring":
      return "amber";
    case "learning":
      return "rose";
    default:
      return "violet";
  }
}

const CATEGORY_META: Record<
  string,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge: string;
    border: string;
  }
> = {
  coding: {
    label: "Fejlesztés",
    icon: Code2,
    badge: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    border: "hover:border-indigo-500/45",
  },
  email: {
    label: "E-mail & Naptár",
    icon: Mail,
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    border: "hover:border-cyan-500/45",
  },
  finance: {
    label: "Pénzügy",
    icon: Wallet,
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    border: "hover:border-emerald-500/45",
  },
  monitoring: {
    label: "Figyelés",
    icon: Radar,
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    border: "hover:border-amber-500/45",
  },
  booking: {
    label: "Időpont & Foglalás",
    icon: CalendarClock,
    badge: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    border: "hover:border-violet-500/45",
  },
  learning: {
    label: "Tanulás & Mentor",
    icon: GraduationCap,
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    border: "hover:border-rose-500/45",
  },
  research: {
    label: "Kutatás",
    icon: Sparkles,
    badge: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    border: "hover:border-violet-500/45",
  },
  custom: {
    label: "Egyéni",
    icon: Sparkles,
    badge: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    border: "hover:border-violet-500/45",
  },
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "Még nem futott";
  return new Date(iso).toLocaleString("hu-HU", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AgentsPage() {
  const router = useRouter();
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [loading, setLoading] = useState(true);

  const [runningAgentId, setRunningAgentId] = useState<number | null>(null);
  const [runningAll, setRunningAll] = useState(false);
  const [instructions, setInstructions] = useState<Record<number, string>>({});
  const [lastResult, setLastResult] = useState<AgentRunResult | null>(null);
  const [batchCount, setBatchCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create modal state
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newCategory, setNewCategory] = useState("research");
  const [newAccent, setNewAccent] = useState<GBrainTheme>("violet");
  const [newModel, setNewModel] = useState("qwen2.5-coder:14b");
  const [newSchedule, setNewSchedule] = useState("Naponta 08:00");
  const [newDescription, setNewDescription] = useState("");
  const [newPrompt, setNewPrompt] = useState("");
  const [newTools, setNewTools] = useState("web_search, telegram_alert");
  const [newApproval, setNewApproval] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const [agentList, modelList] = await Promise.all([
        api.listAgents(),
        api.listModels().catch(() => []),
      ]);
      setAgents(agentList);
      setModels(modelList);
      if (modelList.length > 0) {
        const def = modelList.find((m) => m.is_default)?.id || modelList[0].id;
        setNewModel(def);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleRunAgent = async (agent: AgentItem) => {
    setError(null);
    setBatchCount(null);
    setRunningAgentId(agent.id);
    try {
      const res = await api.runAgent(agent.id, instructions[agent.id]?.trim());
      setAgents((prev) => prev.map((a) => (a.id === agent.id ? res.agent : a)));
      setLastResult(res);
      setInstructions((prev) => ({ ...prev, [agent.id]: "" }));
      window.dispatchEvent(new Event("gbrain:inbox-updated"));
      showToast(`${agent.name} lefutott (${res.run.latency_ms} ms)`, {
        description: res.inbox_item.title,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Ügynök futtatási hiba történt."
      );
    } finally {
      setRunningAgentId(null);
    }
  };

  const handleRunAll = async () => {
    setError(null);
    setLastResult(null);
    setRunningAll(true);
    try {
      const results = await api.runAllAgents();
      const map = new Map(results.map((r) => [r.agent.id, r.agent]));
      setAgents((prev) => prev.map((a) => map.get(a.id) ?? a));
      setBatchCount(results.length);
      if (results.length > 0) {
        setLastResult(results[0]);
      }
      window.dispatchEvent(new Event("gbrain:inbox-updated"));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Nem sikerült minden ügynököt futtatni."
      );
    } finally {
      setRunningAll(false);
    }
  };

  const handleToggleAgent = async (agent: AgentItem) => {
    const updated = await api.updateAgent(agent.id, {
      is_enabled: !agent.is_enabled,
    });
    setAgents((prev) => prev.map((a) => (a.id === agent.id ? updated : a)));
  };

  const handleDeleteAgent = async (id: number) => {
    await api.deleteAgent(id);
    setAgents((prev) => prev.filter((a) => a.id !== id));
  };

  const handleChatWithAgent = async (agent: AgentItem) => {
    await api.createConversation({
      title: `${agent.name} · munkamenet`,
      model: agent.model,
      preset_id: agent.category === "coding" ? "developer" : "architect",
      system_prompt: agent.system_prompt,
    });
    router.push("/chat");
  };

  const handleCreateAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newRole.trim() || !newPrompt.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const created = await api.createAgent({
        name: newName.trim(),
        role: newRole.trim(),
        category: newCategory,
        accent: newAccent,
        description: newDescription.trim(),
        system_prompt: newPrompt.trim(),
        model: newModel,
        schedule_label: newSchedule.trim() || "Manuális",
        tools: newTools
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        requires_approval: newApproval,
      });
      setAgents((prev) => [...prev, created]);
      setShowCreate(false);
      setNewName("");
      setNewRole("");
      setNewDescription("");
      setNewPrompt("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Nem sikerült létrehozni az ügynököt."
      );
    } finally {
      setCreating(false);
    }
  };

  const isAnyRunning = runningAll || runningAgentId !== null;
  const activeCount = agents.filter((a) => a.is_enabled).length;

  return (
    <AppShell
      title="G-Brain Ügynökök"
      subtitle="Szakosodott személyi AI asszisztensek"
      actions={
        <div className="flex items-center gap-2">
          <button
            onClick={handleRunAll}
            disabled={isAnyRunning || activeCount === 0}
            className="btn-secondary text-xs"
          >
            <Zap
              className={`h-4 w-4 text-cyan-400 ${
                runningAll ? "animate-pulse" : ""
              }`}
            />
            <span className="hidden sm:inline">
              {runningAll ? "Futtatás..." : "Összes futtatása"}
            </span>
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="btn-primary text-xs"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Új ügynök</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Animated G-Brain Coordinator Hero */}
        <div className="glass-panel flex flex-col justify-between gap-4 border-indigo-500/30 bg-gradient-to-r from-indigo-500/12 via-surface-900/90 to-cyan-500/10 p-5 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <GBrainAvatar
              size="md"
              mood={isAnyRunning ? "thinking" : "idle"}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-white">
                  G-Brain Multi-Agent Koordinátor
                </h2>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] text-emerald-300">
                  {activeCount} / {agents.length} AKTÍV ÜGYNÖK
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Minden ügynök saját feladatkörrel, modellel és jóváhagyási kapuval dolgozik. Ha találnak valami fontosat, azonnal küldik az{" "}
                <Link href="/inbox" className="text-cyan-300 hover:underline">
                  Értesítések & Jóváhagyás
                </Link>{" "}
                központba.
              </p>
            </div>
          </div>

          <Link href="/inbox" className="btn-secondary shrink-0 text-xs">
            Értesítések megnyitása
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Live run feedback banner */}
        {(lastResult || batchCount !== null) && (
          <div className="glass-panel flex flex-col justify-between gap-3 border-emerald-500/35 bg-emerald-500/[0.08] p-4 sm:flex-row sm:items-center animate-page-in">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div className="text-xs">
                <p className="font-semibold text-emerald-200">
                  {batchCount !== null
                    ? `${batchCount} ügynök sikeresen lefutott! Új értesítések érkeztek az Inboxba.`
                    : `${lastResult?.agent.name} lefutott (${lastResult?.run.latency_ms} ms)`}
                </p>
                {lastResult && (
                  <p className="mt-0.5 text-slate-300">
                    <span className="font-medium text-white">
                      {lastResult.inbox_item.title}
                    </span>{" "}
                    — {lastResult.inbox_item.summary}
                  </p>
                )}
              </div>
            </div>
            <Link href="/inbox" className="btn-primary shrink-0 text-xs">
              Megnézem az Inboxban
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Agents Grid */}
        {loading ? (
          <div className="grid gap-5 lg:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="glass-panel h-64 animate-pulse bg-surface-900/50"
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {agents.map((agent, index) => {
              const meta =
                CATEGORY_META[agent.category] || CATEGORY_META.custom;
              const Icon = meta.icon;
              const isRunning = runningAgentId === agent.id || runningAll;
              const botTheme = resolveAgentTheme(agent);
              const botMood = isRunning
                ? "thinking"
                : !agent.is_enabled
                ? "sleep"
                : "idle";

              return (
                <div
                  key={agent.id}
                  className={`glass-panel card-interactive flex flex-col justify-between p-5 ${
                    meta.border
                  } ${!agent.is_enabled ? "opacity-75" : ""}`}
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <GBrainAvatar
                          size="md"
                          theme={botTheme}
                          mood={botMood}
                          floatDelayMs={index * 450}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-white">
                              {agent.name}
                            </h3>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.badge}`}
                            >
                              <Icon className="h-3 w-3" />
                              {meta.label}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-400">
                            {agent.role}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          onClick={() => handleToggleAgent(agent)}
                          title={
                            agent.is_enabled
                              ? "Ügynök szüneteltetése"
                              : "Ügynök aktiválása"
                          }
                          className={`rounded-lg border p-1.5 transition ${
                            agent.is_enabled
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                              : "border-white/10 bg-white/[0.03] text-slate-500 hover:text-white"
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteAgent(agent.id)}
                          title="Ügynök törlése"
                          className="rounded-lg border border-white/10 p-1.5 text-slate-500 hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Description */}
                    <p className="mt-3 text-xs leading-relaxed text-slate-300">
                      {agent.description || agent.system_prompt}
                    </p>

                    {/* Meta chips */}
                    <div className="mt-4 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span className="rounded-lg border border-white/10 bg-surface-950/70 px-2.5 py-1 text-cyan-300">
                        {agent.model}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950/70 px-2.5 py-1 text-slate-300">
                        <Clock className="h-3 w-3 text-slate-500" />
                        {agent.schedule_label}
                      </span>
                      {agent.requires_approval && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-amber-300">
                          <ShieldCheck className="h-3 w-3" />
                          Jóváhagyás-köteles
                        </span>
                      )}
                    </div>

                    {/* Tools */}
                    {agent.tools.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {agent.tools.map((tool) => (
                          <span
                            key={tool}
                            className="rounded-md bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-slate-400 border border-white/[0.06]"
                          >
                            #{tool}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Quick run instruction + actions */}
                  <div className="mt-4 space-y-3 border-t border-white/[0.08] pt-4">
                    <div className="flex items-center justify-between font-mono text-[11px] text-slate-500">
                      <span>Futások: {agent.run_count}</span>
                      <span>Utolsó: {formatDateTime(agent.last_run_at)}</span>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={instructions[agent.id] || ""}
                        onChange={(e) =>
                          setInstructions((prev) => ({
                            ...prev,
                            [agent.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleRunAgent(agent);
                          }
                        }}
                        placeholder="Opcionális feladat az ügynöknek..."
                        className="input-dark h-9 flex-1 text-xs"
                        disabled={isRunning}
                      />
                      <button
                        onClick={() => handleRunAgent(agent)}
                        disabled={isRunning}
                        className="btn-primary h-9 px-3 text-xs"
                      >
                        <Play className="h-3.5 w-3.5" />
                        {isRunning ? "Fut..." : "Futtatás"}
                      </button>
                      <button
                        onClick={() => handleChatWithAgent(agent)}
                        title="Beszélgetés indítása ezzel az ügynökkel"
                        className="btn-secondary h-9 px-2.5 text-xs"
                      >
                        <MessageSquareCode className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Agent Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-lg p-6 animate-page-in">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
              <h2 className="text-base font-semibold text-white">
                Új G-Brain Ügynök létrehozása
              </h2>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAgent} className="mt-4 space-y-3.5">
              {/* Live Bot Color Preview */}
              <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.08] bg-surface-950/70 p-3.5">
                <div className="flex items-center gap-3">
                  <GBrainAvatar size="md" theme={newAccent} mood="idle" />
                  <div>
                    <p className="text-xs font-semibold text-white">
                      {newName.trim() || "Új G-Brain Bot"}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Válaszd ki az ügynököd színét!
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {(
                    [
                      { id: "indigo", cls: "bg-indigo-500" },
                      { id: "cyan", cls: "bg-cyan-400" },
                      { id: "emerald", cls: "bg-emerald-400" },
                      { id: "amber", cls: "bg-amber-400" },
                      { id: "violet", cls: "bg-fuchsia-500" },
                      { id: "rose", cls: "bg-rose-500" },
                    ] as { id: GBrainTheme; cls: string }[]
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setNewAccent(c.id)}
                      className={`h-6 w-6 rounded-full ${c.cls} transition ${
                        newAccent === c.id
                          ? "ring-2 ring-white ring-offset-2 ring-offset-surface-950 scale-110"
                          : "opacity-60 hover:opacity-100"
                      }`}
                      title={c.id}
                    />
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Ügynök neve
                  </label>
                  <input
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="pl. Kutató-GBrain"
                    className="input-dark"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Kategória
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="input-dark"
                  >
                    <option value="coding">Fejlesztés</option>
                    <option value="email">E-mail & Naptár</option>
                    <option value="finance">Pénzügy</option>
                    <option value="monitoring">Szerver & Figyelés</option>
                    <option value="booking">Időpont & Foglalás</option>
                    <option value="learning">Tanulás & Mentor</option>
                    <option value="research">Kutatás</option>
                    <option value="custom">Egyéni</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Szerepkör
                </label>
                <input
                  required
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  placeholder="pl. Napi AI & technológiai hírfigyelő asszisztens"
                  className="input-dark"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Modell
                  </label>
                  <select
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value)}
                    className="input-dark font-mono text-xs"
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Ütemezés
                  </label>
                  <input
                    value={newSchedule}
                    onChange={(e) => setNewSchedule(e.target.value)}
                    placeholder="pl. Naponta 08:00"
                    className="input-dark"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Rövid leírás
                </label>
                <input
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Mire figyeljen és mikor szóljon?"
                  className="input-dark"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Rendszerprompt (Utasítás)
                </label>
                <textarea
                  required
                  rows={3}
                  value={newPrompt}
                  onChange={(e) => setNewPrompt(e.target.value)}
                  placeholder="Te vagy Gábor szakosodott AI ügynöke..."
                  className="input-dark h-auto py-2"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Eszközök / MCP címkék (vesszővel elválasztva)
                </label>
                <input
                  value={newTools}
                  onChange={(e) => setNewTools(e.target.value)}
                  className="input-dark font-mono text-xs"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newApproval}
                  onChange={(e) => setNewApproval(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-surface-950 text-indigo-500"
                />
                Jóváhagyási kapu (Human-in-the-Loop): kérjen engedélyt a javasolt akciókhoz
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="btn-secondary"
                >
                  Mégse
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="btn-primary"
                >
                  {creating ? "Létrehozás..." : "Ügynök mentése"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
