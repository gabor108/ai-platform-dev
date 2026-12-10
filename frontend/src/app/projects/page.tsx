"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  FolderKanban,
  MessageSquareCode,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { showToast } from "@/components/ToastProvider";
import { api } from "@/lib/api";
import type { ProjectItem } from "@/lib/types";

const COLOR_STYLES: Record<string, { badge: string; border: string; dot: string }> = {
  indigo: {
    badge: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
    border: "hover:border-indigo-500/45",
    dot: "bg-indigo-500",
  },
  cyan: {
    badge: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30",
    border: "hover:border-cyan-500/45",
    dot: "bg-cyan-400",
  },
  emerald: {
    badge: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    border: "hover:border-emerald-500/45",
    dot: "bg-emerald-400",
  },
  amber: {
    badge: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    border: "hover:border-amber-500/45",
    dot: "bg-amber-400",
  },
  violet: {
    badge: "bg-violet-500/15 text-violet-300 border-violet-500/30",
    border: "hover:border-violet-500/45",
    dot: "bg-violet-400",
  },
  rose: {
    badge: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    border: "hover:border-rose-500/45",
    dot: "bg-rose-500",
  },
};

export default function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("indigo");
  const [instructions, setInstructions] = useState("");

  const loadProjects = useCallback(async () => {
    try {
      const list = await api.listProjects();
      setProjects(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const created = await api.createProject({
      name: name.trim(),
      description: description.trim(),
      color,
      custom_instructions: instructions.trim(),
    });
    setProjects((prev) => [...prev, created]);
    setShowModal(false);
    setName("");
    setDescription("");
    setInstructions("");
    showToast(`Projekt létrehozva: ${created.name}`);
  };

  const handleDelete = async (id: number) => {
    await api.deleteProject(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
    showToast("Projekt törölve", { kind: "info" });
  };

  return (
    <AppShell
      title="Projektek & Munkaterületek"
      subtitle="Claude Projects stílusú elkülönített terek saját utasításokkal és beszélgetésekkel"
      actions={
        <button
          onClick={() => setShowModal(true)}
          className="btn-primary text-xs"
        >
          <Plus className="h-4 w-4" />
          Új projekt
        </button>
      }
    >
      <div className="space-y-6">
        <div className="glass-panel flex flex-col justify-between gap-4 border-indigo-500/30 bg-gradient-to-r from-indigo-500/12 via-surface-900/90 to-cyan-500/10 p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-300">
              <FolderKanban className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Elkülönített AI Munkaterületek ({projects.length})
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Minden projekt saját rendszerutasítást ad hozzá automatikusan a benne indított Chat beszélgetésekhez, így külön tarthatod a fejlesztéseidet, weboldalaidat és üzleti projektjeidet.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="btn-secondary shrink-0 text-xs"
          >
            <Plus className="h-4 w-4" />
            Projekt létrehozása
          </button>
        </div>

        {loading ? (
          <div className="grid gap-5 md:grid-cols-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="glass-panel h-52 animate-pulse bg-surface-900/50"
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {projects.map((p) => {
              const style = COLOR_STYLES[p.color] || COLOR_STYLES.indigo;
              return (
                <div
                  key={p.id}
                  className={`glass-panel card-interactive flex flex-col justify-between p-5 ${style.border}`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span className={`h-3 w-3 rounded-full ${style.dot}`} />
                        <h3 className="text-base font-semibold text-white">
                          {p.name}
                        </h3>
                      </div>
                      <button
                        onClick={() => handleDelete(p.id)}
                        title="Projekt törlése"
                        className="rounded-lg border border-white/10 p-1.5 text-slate-500 hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300 transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {p.description && (
                      <p className="mt-2 text-xs leading-relaxed text-slate-400">
                        {p.description}
                      </p>
                    )}

                    {p.custom_instructions && (
                      <div className="mt-3.5 rounded-xl border border-white/[0.07] bg-surface-950/70 p-3">
                        <p className="mb-1 flex items-center gap-1.5 font-mono text-[10px] uppercase text-slate-500">
                          <Sparkles className="h-3 w-3 text-cyan-400" />
                          Projekt utasítások
                        </p>
                        <p className="line-clamp-3 text-xs text-slate-300">
                          {p.custom_instructions}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-white/[0.08] pt-3.5">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${style.badge}`}
                    >
                      <MessageSquareCode className="h-3 w-3" />
                      {p.conversation_count} beszélgetés
                    </span>

                    <Link
                      href={`/chat?project=${p.id}`}
                      className="btn-primary px-3.5 py-1.5 text-xs"
                    >
                      Megnyitás Chatben
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create Project Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md p-6 animate-page-in">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-semibold text-white">
                Új projekt létrehozása
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Projekt neve
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="pl. Saját Webshop / Ügyfél Portál"
                  className="input-dark"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Rövid leírás
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Miről szól ez a projekt?"
                  className="input-dark"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs text-slate-300">
                  Színkód
                </label>
                <div className="flex gap-2">
                  {Object.entries(COLOR_STYLES).map(([id, s]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setColor(id)}
                      className={`h-6 w-6 rounded-full ${s.dot} transition ${
                        color === id
                          ? "ring-2 ring-white ring-offset-2 ring-offset-surface-950 scale-110"
                          : "opacity-60 hover:opacity-100"
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Projekt-specifikus AI utasítások
                </label>
                <textarea
                  rows={3}
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="pl. Mindig TypeScript + Tailwind kódot írj, és HTML blokkban add az előnézetet..."
                  className="input-dark h-auto py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn-secondary"
                >
                  Mégse
                </button>
                <button type="submit" className="btn-primary">
                  Projekt mentése
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
