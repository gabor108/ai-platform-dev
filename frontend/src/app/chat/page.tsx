"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Bot,
  BookmarkPlus,
  Eye,
  FolderKanban,
  Globe,
  MessageSquarePlus,
  Mic,
  MicOff,
  Paperclip,
  SendHorizontal,
  Trash2,
  User as UserIcon,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { GBrainAvatar } from "@/components/GBrainAvatar";
import {
  LivePreviewCanvas,
  isRenderableLanguage,
  type PreviewArtifact,
} from "@/components/LivePreviewCanvas";
import { MarkdownContent } from "@/components/MarkdownContent";
import { showToast } from "@/components/ToastProvider";
import { api } from "@/lib/api";
import type {
  ChatAttachment,
  ChatMessage,
  ConversationSummary,
  DeveloperPreset,
  ModelInfo,
  ProjectItem,
} from "@/lib/types";

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const QUICK_PROMPTS = [
  "Készíts egy modern interaktív landing weboldalt élő előnézettel!",
  "Írj egy modern async FastAPI CRUD végpontot validációval!",
  "Hogyan indexeljek egy nagy PostgreSQL usage_logs táblát?",
  "Mutasd meg a Docker + Cloudflare Tunnel biztonságos telepítés lépéseit!",
];

const SLASH_TEMPLATES = [
  {
    cmd: "/web",
    label: "Élő weboldal (Live Preview)",
    text: "Készíts egy modern, interaktív landing weboldalt élő előnézettel (HTML + Tailwind CSS + JS): ",
  },
  {
    cmd: "/review",
    label: "Senior Code Review",
    text: "Csinálj alapos code review-t (biztonság, teljesítmény, tiszta kód) ezen a kódon:\n\n",
  },
  {
    cmd: "/bugfix",
    label: "Hibakeresés & Javítás",
    text: "Keresd meg a hiba gyökérokát és mutasd meg a javított kódot:\n\n",
  },
  {
    cmd: "/arch",
    label: "Rendszerarchitektúra terv",
    text: "Tervezz tiszta, skálázható architektúrát, adatbázis sémát és API-végpontokat ehhez: ",
  },
  {
    cmd: "/osszefoglalo",
    label: "Tömör 5 pontos összefoglaló",
    text: "Foglald össze 5 tömör bullet pontban és emeld ki a legfontosabb teendőket:\n\n",
  },
];

function extractFirstRenderableArtifact(markdown: string): PreviewArtifact | null {
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(markdown)) !== null) {
    const lang = match[1] || "code";
    const code = match[2].replace(/\n$/, "");
    if (isRenderableLanguage(lang, code)) {
      return { language: lang, code };
    }
  }
  return null;
}

export default function ChatPage() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [presets, setPresets] = useState<DeveloperPreset[]>([]);

  const [selectedModel, setSelectedModel] = useState("qwen2.5-coder:14b");
  const [selectedPreset, setSelectedPreset] = useState("developer");
  const [useKnowledge, setUseKnowledge] = useState(true);
  const [useWebSearch, setUseWebSearch] = useState(false);

  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  // Side-by-side Live Preview Canvas
  const [artifact, setArtifact] = useState<PreviewArtifact | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const loadInitial = useCallback(async () => {
    try {
      const urlProject =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("project")
          : null;
      const initialProjectId = urlProject ? Number(urlProject) || null : null;
      if (initialProjectId) setSelectedProjectId(initialProjectId);

      const [convList, modelList, presetList, projList] = await Promise.all([
        api.listConversations(initialProjectId),
        api.listModels(),
        api.listPresets(),
        api.listProjects().catch(() => []),
      ]);
      setConversations(convList);
      setModels(modelList);
      setPresets(presetList);
      setProjects(projList);

      const defaultModel =
        modelList.find((m) => m.is_default)?.id ||
        modelList[0]?.id ||
        "qwen2.5-coder:14b";
      setSelectedModel(defaultModel);

      if (convList.length > 0) {
        const first = convList[0];
        setActiveId(first.id);
        setSelectedModel(first.model || defaultModel);
        setSelectedPreset(first.preset_id || "developer");
        const detail = await api.getConversation(first.id);
        setMessages(detail.messages);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Nem sikerült betölteni a chat adatokat."
      );
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  const handleProjectFilter = async (projectId: number | null) => {
    setSelectedProjectId(projectId);
    const list = await api.listConversations(projectId);
    setConversations(list);
    if (list.length > 0) {
      const first = list[0];
      setActiveId(first.id);
      const detail = await api.getConversation(first.id);
      setMessages(detail.messages);
    } else {
      setActiveId(null);
      setMessages([]);
    }
  };

  const handleSelectConversation = async (conv: ConversationSummary) => {
    if (streaming) return;
    setError(null);
    setActiveId(conv.id);
    setSelectedModel(conv.model);
    setSelectedPreset(conv.preset_id);
    const detail = await api.getConversation(conv.id);
    setMessages(detail.messages);
  };

  const handleNewConversation = async () => {
    if (streaming) return;
    setError(null);
    const created = await api.createConversation({
      model: selectedModel,
      preset_id: selectedPreset,
      project_id: selectedProjectId,
    });
    setConversations((prev) => [created, ...prev]);
    setActiveId(created.id);
    setMessages([]);
    setArtifact(null);
  };

  const handleDeleteConversation = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (streaming) return;
    await api.deleteConversation(id);
    const nextList = conversations.filter((c) => c.id !== id);
    setConversations(nextList);
    if (activeId === id) {
      if (nextList.length > 0) {
        await handleSelectConversation(nextList[0]);
      } else {
        setActiveId(null);
        setMessages([]);
      }
    }
  };

  const handlePresetChange = async (presetId: string) => {
    setSelectedPreset(presetId);
    if (activeId) {
      await api.updateConversation(activeId, { preset_id: presetId });
    }
  };

  const readFilesToAttachments = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const loaded: ChatAttachment[] = [];
    for (const file of Array.from(fileList).slice(0, 4)) {
      const text = await file.text();
      loaded.push({ filename: file.name, content: text.slice(0, 16000) });
    }
    setAttachments((prev) => [...prev, ...loaded].slice(0, 4));
    showToast(`${loaded.length} fájl csatolva a chathez`);
  };

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError(
        "A jelenlegi böngésző nem támogatja a beépített hangfelismerést (Chrome / Edge ajánlott)."
      );
      return;
    }

    setError(null);
    const recognition = new SpeechRec();
    recognition.lang = "hu-HU";
    recognition.continuous = false;
    recognition.interimResults = true;

    const baseText = input.trim();
    recognition.onresult = (event) => {
      let transcript = "";
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0]?.transcript || "";
      }
      setInput(baseText ? `${baseText} ${transcript.trim()}` : transcript.trim());
    };
    recognition.onerror = (evt) => {
      if (evt.error && evt.error !== "aborted") {
        setError(`Hangfelismerési hiba: ${evt.error}`);
      }
      setListening(false);
    };
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const handleSaveToMemory = async (msg: ChatMessage) => {
    const clean = msg.content.replace(/```[\s\S]*?```/g, "").trim();
    const title = clean.slice(0, 64) || "Chat memória bejegyzés";
    await api.createMemory({
      title,
      content: clean.slice(0, 400) || msg.content.slice(0, 400),
      category: "general",
    });
    showToast("Elmentve a G-Brain memóriájába! 🧠", {
      description: "A jövőbeli válaszoknál már figyelembe veszi.",
    });
  };

  const handleSend = async (overrideText?: string) => {
    const content = (overrideText ?? input).trim();
    if (!content || streaming) return;

    const currentAttachments = [...attachments];
    setError(null);
    setInput("");
    setAttachments([]);
    setStreaming(true);
    setStreamingContent("");

    try {
      let convId = activeId;
      if (!convId) {
        const created = await api.createConversation({
          model: selectedModel,
          preset_id: selectedPreset,
          project_id: selectedProjectId,
        });
        convId = created.id;
        setActiveId(created.id);
        setConversations((prev) => [created, ...prev]);
      }

      const displayUserContent =
        currentAttachments.length > 0
          ? `${content}\n\n📎 *Csatolt fájlok:* \`${currentAttachments
              .map((a) => a.filename)
              .join(", ")}\``
          : content;

      const optimisticUser: ChatMessage = {
        id: Date.now(),
        role: "user",
        content: displayUserContent,
        model: selectedModel,
        prompt_tokens: 0,
        completion_tokens: 0,
        latency_ms: 0,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimisticUser]);

      let acc = "";
      await api.streamConversationMessage(
        convId,
        {
          content,
          model: selectedModel,
          use_knowledge: useKnowledge,
          use_web_search: useWebSearch,
          attachments: currentAttachments,
        },
        {
          onDelta: (chunk) => {
            acc += chunk;
            setStreamingContent(acc);
          },
          onDone: (assistantMsg, newTitle) => {
            setStreamingContent("");
            setMessages((prev) => [...prev, assistantMsg]);
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      title: newTitle || c.title,
                      model: selectedModel,
                      message_count: c.message_count + 2,
                    }
                  : c
              )
            );
            // Auto-open Live Preview Canvas if the reply generated an HTML/SVG webpage!
            const autoArt = extractFirstRenderableArtifact(assistantMsg.content);
            if (autoArt) {
              setArtifact(autoArt);
              showToast("G-Brain Live Preview megnyitva! 🖼️", {
                kind: "info",
                description: "Teszteld Desktop, Tablet és Mobil nézetben!",
              });
            }
          },
          onError: (errMsg) => {
            setError(errMsg);
            setStreamingContent("");
          },
        }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Üzenetküldési hiba.");
    } finally {
      setStreaming(false);
    }
  };

  const showSlashMenu =
    input.startsWith("/") && !input.includes(" ") && input.length <= 16;
  const matchingSlashes = showSlashMenu
    ? SLASH_TEMPLATES.filter((t) =>
        t.cmd.toLowerCase().startsWith(input.toLowerCase())
      )
    : [];

  return (
    <AppShell
      title="AI Chat & Canvas"
      subtitle="Streaming chat, élő weboldal-előnézet, webkeresés, projektek és fájlcsatolás"
      actions={
        <div className="flex items-center gap-2">
          {artifact && (
            <button
              onClick={() => setArtifact(null)}
              className="btn-secondary text-xs"
            >
              <Eye className="h-4 w-4 text-cyan-400" />
              <span className="hidden sm:inline">Preview bezárása</span>
            </button>
          )}
          <button onClick={handleNewConversation} className="btn-primary text-xs">
            <MessageSquarePlus className="h-4 w-4" />
            Új beszélgetés
          </button>
        </div>
      }
    >
      <div
        className={`grid h-[calc(100vh-8.5rem)] gap-4 ${
          artifact
            ? "lg:grid-cols-[1fr_1.05fr]"
            : "lg:grid-cols-[265px_1fr]"
        }`}
      >
        {/* Conversation & Project history sidebar (hidden while split-screen Live Preview is active for max workspace) */}
        {!artifact && (
          <div className="glass-panel hidden flex-col overflow-hidden lg:flex">
            {/* Project filter */}
            <div className="border-b border-white/[0.08] p-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 mb-1.5">
                <FolderKanban className="h-3.5 w-3.5 text-indigo-400" />
                Projekt szűrő
              </div>
              <select
                value={selectedProjectId ?? ""}
                onChange={(e) =>
                  handleProjectFilter(
                    e.target.value ? Number(e.target.value) : null
                  )
                }
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              >
                <option value="">Minden beszélgetés</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    📁 {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="border-b border-white/[0.06] px-4 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Beszélgetések ({conversations.length})
              </p>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto p-2.5">
              {conversations.length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-500">
                  Még nincs mentett beszélgetés ebben a nézetben.
                </p>
              ) : (
                conversations.map((conv) => (
                  <div
                    key={conv.id}
                    onClick={() => handleSelectConversation(conv)}
                    className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2.5 transition ${
                      activeId === conv.id
                        ? "border border-indigo-500/30 bg-indigo-500/15 text-white"
                        : "border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{conv.title}</p>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-slate-500">
                        {conv.model}
                      </p>
                    </div>
                    <button
                      onClick={(e) => handleDeleteConversation(conv.id, e)}
                      className="rounded-md p-1 text-slate-500 opacity-40 hover:bg-red-500/15 hover:text-red-300 group-hover:opacity-100 transition"
                      title="Törlés"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Main Chat Area */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            readFilesToAttachments(e.dataTransfer.files);
          }}
          className={`glass-panel relative flex flex-col overflow-hidden transition ${
            dragOver ? "border-cyan-400/70 ring-2 ring-cyan-400/30" : ""
          }`}
        >
          {/* Controls bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-white/[0.02] px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                title="AI modell kiválasztása"
                className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-xs text-cyan-300 focus:border-indigo-500 focus:outline-none"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.parameter_size})
                  </option>
                ))}
              </select>

              <select
                value={selectedPreset}
                onChange={(e) => handlePresetChange(e.target.value)}
                title="Fejlesztői profil"
                className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
              >
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setUseKnowledge((v) => !v)}
                title="Saját Tudásbázis dokumentumok bevonása (RAG)"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  useKnowledge
                    ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
                    : "border-white/10 bg-surface-950 text-slate-400 hover:text-slate-200"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Tudás: {useKnowledge ? "BE" : "KI"}
              </button>

              <button
                type="button"
                onClick={() => setUseWebSearch((v) => !v)}
                title="Élő internetes keresés forráslinkekkel"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  useWebSearch
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                    : "border-white/10 bg-surface-950 text-slate-400 hover:text-slate-200"
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Web: {useWebSearch ? "BE" : "KI"}
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
            {messages.length === 0 && !streamingContent ? (
              <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center">
                <div className="mb-4">
                  <GBrainAvatar size="lg" mood={streaming ? "thinking" : "idle"} />
                </div>
                <h2 className="text-lg font-semibold text-white">
                  Szia Gábor! Építsünk valami menőt!
                </h2>
                <p className="mt-1.5 max-w-md text-xs text-slate-400">
                  Írj be egy promptot, használj <code className="text-cyan-300">/web</code> parancsot élő weboldal-előnézethez, vagy húzz be egy kódfájlt!
                </p>

                <div className="mt-6 grid w-full gap-2.5 sm:grid-cols-2">
                  {QUICK_PROMPTS.map((prompt, idx) => (
                    <button
                      key={prompt}
                      onClick={() => handleSend(prompt)}
                      className={`rounded-xl border p-3.5 text-left text-xs transition ${
                        idx === 0
                          ? "border-cyan-500/35 bg-cyan-500/10 text-cyan-100 hover:bg-cyan-500/20"
                          : "border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-indigo-500/40 hover:bg-indigo-500/10 hover:text-white"
                      }`}
                    >
                      {idx === 0 && (
                        <span className="mb-1 inline-flex items-center gap-1 font-mono text-[10px] text-cyan-300">
                          <Eye className="h-3 w-3" /> LIVE PREVIEW DEMO
                        </span>
                      )}
                      <p>{prompt}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${
                      msg.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    {msg.role === "assistant" && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-md shadow-indigo-500/20">
                        <Bot className="h-4 w-4" />
                      </div>
                    )}

                    <div
                      className={`min-w-0 max-w-[90%] rounded-2xl px-4 py-3 ${
                        msg.role === "user"
                          ? "bg-indigo-600/90 text-white shadow-lg shadow-indigo-900/25"
                          : "border border-white/[0.08] bg-surface-950/70 text-slate-200"
                      }`}
                    >
                      {msg.role === "user" ? (
                        <p className="whitespace-pre-wrap text-sm">
                          {msg.content}
                        </p>
                      ) : (
                        <>
                          <MarkdownContent
                            content={msg.content}
                            onOpenPreview={(language, code) =>
                              setArtifact({ language, code })
                            }
                          />
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 font-mono text-[10px] text-slate-500">
                            <div className="flex flex-wrap items-center gap-3">
                              <span>{msg.model}</span>
                              {msg.completion_tokens > 0 && (
                                <span>{msg.completion_tokens} tok</span>
                              )}
                              {msg.latency_ms > 0 && (
                                <span>{msg.latency_ms} ms</span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSaveToMemory(msg)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-sans text-[11px] text-slate-400 hover:bg-white/10 hover:text-cyan-300 transition"
                              title="Mentés a G-Brain memóriájába"
                            >
                              <BookmarkPlus className="h-3 w-3" />
                              Memóriába
                            </button>
                          </div>
                        </>
                      )}
                    </div>

                    {msg.role === "user" && (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-slate-300">
                        <UserIcon className="h-4 w-4" />
                      </div>
                    )}
                  </div>
                ))}

                {streamingContent && (
                  <div className="flex gap-3">
                    <GBrainAvatar size="sm" mood="thinking" interactive={false} />
                    <div className="min-w-0 max-w-[90%] rounded-2xl border border-indigo-500/30 bg-surface-950/80 px-4 py-3">
                      <MarkdownContent
                        content={streamingContent}
                        onOpenPreview={(language, code) =>
                          setArtifact({ language, code })
                        }
                      />
                    </div>
                  </div>
                )}
              </>
            )}
            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="mx-4 mb-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          {/* Composer + /slash menu + file attachments */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="relative border-t border-white/[0.08] bg-surface-950/60 p-3.5"
          >
            {/* /slash quick template popover */}
            {matchingSlashes.length > 0 && (
              <div className="glass-panel absolute bottom-full left-3.5 right-3.5 z-40 mb-2 p-1.5 shadow-2xl shadow-black/60 animate-page-in">
                <p className="px-2.5 py-1 font-mono text-[10px] uppercase text-slate-500">
                  Gyors /slash sablonok
                </p>
                {matchingSlashes.map((tpl) => (
                  <button
                    key={tpl.cmd}
                    type="button"
                    onClick={() => setInput(tpl.text)}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-slate-200 hover:bg-indigo-500/20 hover:text-white transition"
                  >
                    <span className="font-mono text-cyan-300">{tpl.cmd}</span>
                    <span className="text-slate-400">{tpl.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* Attached files chips */}
            {attachments.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5">
                {attachments.map((att, i) => (
                  <span
                    key={`${att.filename}-${i}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-[11px] text-cyan-200"
                  >
                    📎 {att.filename}
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((_, idx) => idx !== i))
                      }
                      className="text-cyan-300 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.py,.ts,.tsx,.js,.jsx,.html,.css,.json,.csv,.sql,.log,.yml,.yaml"
              onChange={(e) => {
                readFilesToAttachments(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />

            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={streaming}
                title="Kód- vagy szövegfájl csatolása (vagy húzd ide)"
                className="inline-flex h-[48px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-300 hover:border-cyan-500/40 hover:bg-white/[0.08] hover:text-white transition"
              >
                <Paperclip className="h-4 w-4" />
              </button>

              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Írj parancsot (pl. /web) vagy húzz ide fájlt..."
                className="input-dark h-auto min-h-[48px] resize-none py-2.5 text-xs sm:text-sm"
                disabled={streaming}
              />

              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={streaming}
                title={
                  listening
                    ? "Hangfelvétel leállítása"
                    : "Magyar hangbevitel (mikrofon)"
                }
                className={`inline-flex h-[48px] w-[44px] shrink-0 items-center justify-center rounded-xl border transition ${
                  listening
                    ? "border-red-500/60 bg-red-500/20 text-red-300 animate-pulse"
                    : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-indigo-500/40 hover:bg-white/[0.08] hover:text-white"
                }`}
              >
                {listening ? (
                  <MicOff className="h-4 w-4" />
                ) : (
                  <Mic className="h-4 w-4" />
                )}
              </button>

              <button
                type="submit"
                disabled={streaming || !input.trim()}
                className="btn-primary h-[48px] shrink-0 px-4"
              >
                <SendHorizontal className="h-4 w-4" />
                <span className="hidden sm:inline">Küldés</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right Split-Screen: G-Brain Live Preview Canvas */}
        {artifact && (
          <LivePreviewCanvas
            artifact={artifact}
            onChangeCode={(nextCode) =>
              setArtifact((prev) => (prev ? { ...prev, code: nextCode } : null))
            }
            onClose={() => setArtifact(null)}
          />
        )}
      </div>
    </AppShell>
  );
}
