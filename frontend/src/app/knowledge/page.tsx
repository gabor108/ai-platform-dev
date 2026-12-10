"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Brain,
  ChevronDown,
  ChevronUp,
  FileText,
  GraduationCap,
  Plus,
  Power,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { MarkdownContent } from "@/components/MarkdownContent";
import { showToast } from "@/components/ToastProvider";
import { api } from "@/lib/api";
import type { KnowledgeDoc, MemoryRule } from "@/lib/types";

const MEMORY_CATEGORIES: Record<string, { label: string; cls: string }> = {
  coding: {
    label: "Kódolás",
    cls: "border-indigo-500/30 bg-indigo-500/15 text-indigo-300",
  },
  schedule: {
    label: "Időpontok",
    cls: "border-violet-500/30 bg-violet-500/15 text-violet-300",
  },
  finance: {
    label: "Pénzügy",
    cls: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
  },
  preference: {
    label: "Preferencia",
    cls: "border-cyan-500/30 bg-cyan-500/15 text-cyan-300",
  },
  general: {
    label: "Általános",
    cls: "border-white/10 bg-white/[0.06] text-slate-300",
  },
};

export default function KnowledgePage() {
  const [memories, setMemories] = useState<MemoryRule[]>([]);
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [expandedDocIds, setExpandedDocIds] = useState<Record<number, boolean>>({});
  const [generatingDocId, setGeneratingDocId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // New Memory modal
  const [showMemModal, setShowMemModal] = useState(false);
  const [memTitle, setMemTitle] = useState("");
  const [memCategory, setMemCategory] = useState("preference");
  const [memContent, setMemContent] = useState("");

  // New Doc modal
  const [showDocModal, setShowDocModal] = useState(false);
  const [docTitle, setDocTitle] = useState("");
  const [docFilename, setDocFilename] = useState("jegyzet.md");
  const [docCategory, setDocCategory] = useState("notes");
  const [docTags, setDocTags] = useState("g-brain, jegyzet");
  const [docContent, setDocContent] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async (q?: string) => {
    try {
      const [memList, docList] = await Promise.all([
        api.listMemories(),
        api.listDocs(q ? { q } : undefined),
      ]);
      setMemories(memList);
      setDocs(docList);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSearch = async (value: string) => {
    setSearch(value);
    const list = await api.listDocs(value.trim() ? { q: value.trim() } : undefined);
    setDocs(list);
  };

  const handleCreateMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim()) return;
    const created = await api.createMemory({
      title: memTitle.trim(),
      content: memContent.trim(),
      category: memCategory,
    });
    setMemories((prev) => [created, ...prev]);
    setShowMemModal(false);
    setMemTitle("");
    setMemContent("");
  };

  const handleToggleMemory = async (rule: MemoryRule) => {
    const updated = await api.updateMemory(rule.id, { is_active: !rule.is_active });
    setMemories((prev) => prev.map((m) => (m.id === rule.id ? updated : m)));
  };

  const handleDeleteMemory = async (id: number) => {
    await api.deleteMemory(id);
    setMemories((prev) => prev.filter((m) => m.id !== id));
  };

  const handleCreateDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docTitle.trim() || !docContent.trim()) return;
    const created = await api.createDoc({
      title: docTitle.trim(),
      filename: docFilename.trim() || "jegyzet.md",
      category: docCategory,
      content: docContent.trim(),
      tags: docTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setDocs((prev) => [created, ...prev]);
    setShowDocModal(false);
    setDocTitle("");
    setDocContent("");
    setNotice(`„${created.title}” hozzáadva a G-Brain tudásbázishoz.`);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const title = file.name.replace(/\.[^.]+$/, "");
    const created = await api.createDoc({
      title,
      filename: file.name,
      category: "uploaded",
      content: text.slice(0, 60000),
      tags: ["feltöltött", file.name.split(".").pop() || "txt"],
    });
    setDocs((prev) => [created, ...prev]);
    setNotice(`Fájl sikeresen importálva: ${file.name} (${created.char_count} karakter)`);
    e.target.value = "";
  };

  const handleDeleteDoc = async (id: number) => {
    await api.deleteDoc(id);
    setDocs((prev) => prev.filter((d) => d.id !== id));
  };

  const handleGenerateCards = async (doc: KnowledgeDoc) => {
    setGeneratingDocId(doc.id);
    try {
      const created = await api.generateFlashcardsFromDoc(doc.id);
      setNotice(
        `${created.length} új Spaced Repetition tanulókártya generálva a(z) „${doc.title}” dokumentumból! Megtalálod a Tanulás & Fejlődés oldalon.`
      );
      showToast(`${created.length} új tanulókártya generálva! 🎓`, {
        description: doc.title,
      });
    } finally {
      setGeneratingDocId(null);
    }
  };

  const activeMemories = memories.filter((m) => m.is_active).length;

  return (
    <AppShell
      title="Tudásbázis & Memória"
      subtitle="Személyes G-Brain szabályok (Chat & Ügynök kontextus) és RAG-ra kész dokumentumtár"
      actions={
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.md,.json,.csv,.py,.ts,.tsx,.js,.sql,.yml,.yaml"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary text-xs"
          >
            <Upload className="h-4 w-4 text-cyan-400" />
            <span className="hidden sm:inline">Fájl feltöltése</span>
          </button>
          <button
            onClick={() => setShowMemModal(true)}
            className="btn-primary text-xs"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Új memória</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {notice && (
          <div className="glass-panel flex items-center justify-between gap-3 border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 animate-page-in">
            <span>{notice}</span>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/learning"
                className="font-medium text-rose-300 hover:underline"
              >
                Tanulás megnyitása →
              </Link>
              <button onClick={() => setNotice(null)} className="text-emerald-300 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <div className="grid gap-6 xl:grid-cols-2">
          {/* Left: Personal Memory Rules */}
          <div className="space-y-4">
            <div className="glass-panel p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-300">
                    <Brain className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Személyes G-Brain Memória ({activeMemories}/{memories.length} aktív)
                    </h2>
                    <p className="text-xs text-slate-400">
                      Minden aktív szabály automatikusan beépül a Chat és az ügynökök válaszába.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowMemModal(true)}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  + Szabály
                </button>
              </div>
            </div>

            {loading ? (
              <div className="glass-panel h-48 animate-pulse bg-surface-900/50" />
            ) : memories.length === 0 ? (
              <div className="glass-panel p-8 text-center text-xs text-slate-500">
                Még nincs mentett memória-szabály. Adj hozzá egyet, hogy a G-Brain emlékezzen a preferenciáidra!
              </div>
            ) : (
              <div className="space-y-3">
                {memories.map((rule) => {
                  const meta =
                    MEMORY_CATEGORIES[rule.category] || MEMORY_CATEGORIES.general;
                  return (
                    <div
                      key={rule.id}
                      className={`glass-panel card-interactive p-4 ${
                        !rule.is_active ? "opacity-60" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.cls}`}
                            >
                              {meta.label}
                            </span>
                            <h3 className="text-sm font-semibold text-white">
                              {rule.title}
                            </h3>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-slate-300">
                            {rule.content}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            onClick={() => handleToggleMemory(rule)}
                            title={rule.is_active ? "Kikapcsolás" : "Bekapcsolás"}
                            className={`rounded-lg border p-1.5 transition ${
                              rule.is_active
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                : "border-white/10 text-slate-500 hover:text-white"
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteMemory(rule.id)}
                            title="Törlés"
                            className="rounded-lg border border-white/10 p-1.5 text-slate-500 hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300 transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Knowledge Base Documents (RAG-ready) */}
          <div className="space-y-4">
            <div className="glass-panel space-y-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/15 text-cyan-300">
                    <BookOpen className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Dokumentumtár — RAG alap ({docs.length})
                    </h2>
                    <p className="text-xs text-slate-400">
                      Jegyzetek, kódfájlok, számla/szerződés szövegek — az új AI gépen vektoros kereséssel bővíthető.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowDocModal(true)}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  + Jegyzet
                </button>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  value={search}
                  onChange={(e) => handleSearch(e.target.value)}
                  placeholder="Keresés a feltöltött dokumentumokban és címkékben..."
                  className="input-dark pl-10"
                />
              </div>
            </div>

            {docs.length === 0 ? (
              <div className="glass-panel p-8 text-center text-xs text-slate-500">
                Nincs a keresésnek megfelelő dokumentum. Tölts fel egy `.md` / `.txt` fájlt vagy hozz létre új jegyzetet!
              </div>
            ) : (
              <div className="space-y-3">
                {docs.map((doc) => {
                  const expanded = Boolean(expandedDocIds[doc.id]);
                  return (
                    <div key={doc.id} className="glass-panel card-interactive p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0 text-cyan-400" />
                            <h3 className="text-sm font-semibold text-white">
                              {doc.title}
                            </h3>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500">
                            <span>{doc.filename}</span>
                            <span>·</span>
                            <span>{doc.char_count} karakter</span>
                          </div>
                          {doc.tags.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {doc.tags.map((t) => (
                                <span
                                  key={t}
                                  className="rounded-md border border-white/[0.07] bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-slate-400"
                                >
                                  #{t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            onClick={() => handleGenerateCards(doc)}
                            disabled={generatingDocId === doc.id}
                            title="Tanulókártyák generálása ebből a dokumentumból"
                            className="btn-secondary px-2.5 py-1.5 text-xs text-rose-200 hover:border-rose-500/40"
                          >
                            <GraduationCap className="h-3.5 w-3.5 text-rose-400" />
                            {generatingDocId === doc.id ? "Generálás..." : "Kártyák"}
                          </button>
                          <button
                            onClick={() =>
                              setExpandedDocIds((prev) => ({
                                ...prev,
                                [doc.id]: !prev[doc.id],
                              }))
                            }
                            className="btn-secondary px-2.5 py-1.5 text-xs"
                          >
                            {expanded ? (
                              <>
                                Elrejt
                                <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                Megnyit
                                <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => handleDeleteDoc(doc.id)}
                            title="Törlés"
                            className="rounded-lg border border-white/10 p-1.5 text-slate-500 hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300 transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {expanded && (
                        <div className="mt-3 rounded-xl border border-white/[0.08] bg-surface-950/75 p-4">
                          <MarkdownContent content={doc.content} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="glass-panel flex items-center gap-3 border-indigo-500/25 bg-indigo-500/[0.05] p-4 text-xs text-slate-300">
              <Sparkles className="h-4 w-4 shrink-0 text-indigo-300" />
              <span>
                <strong className="text-white">RAG kész architektúra:</strong> amint megérkezik az erős AI-géped, az Ollama `nomic-embed-text` modellel 1 lépésben bekapcsoljuk a szemantikus vektoros keresést is ugyanezekre a dokumentumokra.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* New Memory Modal */}
      {showMemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md p-6 animate-page-in">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-semibold text-white">
                Új G-Brain memória szabály
              </h3>
              <button
                onClick={() => setShowMemModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateMemory} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs text-slate-300">Cím</label>
                <input
                  required
                  value={memTitle}
                  onChange={(e) => setMemTitle(e.target.value)}
                  placeholder="pl. Fodrász & szabadidő szabály"
                  className="input-dark"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Kategória
                </label>
                <select
                  value={memCategory}
                  onChange={(e) => setMemCategory(e.target.value)}
                  className="input-dark"
                >
                  <option value="preference">Preferencia</option>
                  <option value="coding">Kódolás</option>
                  <option value="schedule">Időpontok</option>
                  <option value="finance">Pénzügy</option>
                  <option value="general">Általános</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Mire emlékezzen a G-Brain?
                </label>
                <textarea
                  required
                  rows={3}
                  value={memContent}
                  onChange={(e) => setMemContent(e.target.value)}
                  placeholder="pl. Keddenként ne javasolj délutáni időpontot, mert edzésem van."
                  className="input-dark h-auto py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMemModal(false)}
                  className="btn-secondary"
                >
                  Mégse
                </button>
                <button type="submit" className="btn-primary">
                  Memória mentése
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Doc Modal */}
      {showDocModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-lg p-6 animate-page-in">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-semibold text-white">
                Új tudásbázis dokumentum
              </h3>
              <button
                onClick={() => setShowDocModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateDoc} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">Cím</label>
                  <input
                    required
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="pl. Szerver telepítési jegyzet"
                    className="input-dark"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Fájlnév
                  </label>
                  <input
                    value={docFilename}
                    onChange={(e) => setDocFilename(e.target.value)}
                    className="input-dark font-mono text-xs"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Kategória
                  </label>
                  <select
                    value={docCategory}
                    onChange={(e) => setDocCategory(e.target.value)}
                    className="input-dark"
                  >
                    <option value="notes">Jegyzet</option>
                    <option value="architecture">Architektúra / Kód</option>
                    <option value="finance">Pénzügy / Számla</option>
                    <option value="personal">Személyes</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Címkék (vesszővel)
                  </label>
                  <input
                    value={docTags}
                    onChange={(e) => setDocTags(e.target.value)}
                    className="input-dark font-mono text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Tartalom (Markdown támogatott)
                </label>
                <textarea
                  required
                  rows={5}
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  placeholder="Írd vagy másold be ide a dokumentum szövegét..."
                  className="input-dark h-auto py-2 font-mono text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDocModal(false)}
                  className="btn-secondary"
                >
                  Mégse
                </button>
                <button type="submit" className="btn-primary">
                  Dokumentum mentése
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
