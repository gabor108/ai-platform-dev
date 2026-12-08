"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Bot,
  Code2,
  MessageSquarePlus,
  Mic,
  MicOff,
  SendHorizontal,
  Trash2,
  User as UserIcon,
} from "lucide-react";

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
import { AppShell } from "@/components/AppShell";
import { GBrainAvatar } from "@/components/GBrainAvatar";
import { MarkdownContent } from "@/components/MarkdownContent";
import { api } from "@/lib/api";
import type {
  ChatMessage,
  ConversationSummary,
  DeveloperPreset,
  ModelInfo,
} from "@/lib/types";

const QUICK_PROMPTS = [
  "Írj egy modern async FastAPI CRUD végpontot validációval!",
  "Készíts egy újrafelhasználható React + TypeScript + Tailwind státusz komponenst!",
  "Hogyan indexeljek egy nagy PostgreSQL usage_logs táblát?",
  "Mutasd meg a Docker + Cloudflare Tunnel biztonságos telepítés lépéseit!",
];

export default function ChatPage() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [presets, setPresets] = useState<DeveloperPreset[]>([]);

  const [selectedModel, setSelectedModel] = useState("qwen2.5-coder:14b");
  const [selectedPreset, setSelectedPreset] = useState("developer");
  const [useKnowledge, setUseKnowledge] = useState(true);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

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
    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  const loadInitial = useCallback(async () => {
    try {
      const [convList, modelList, presetList] = await Promise.all([
        api.listConversations(),
        api.listModels(),
        api.listPresets(),
      ]);
      setConversations(convList);
      setModels(modelList);
      setPresets(presetList);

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
    });
    setConversations((prev) => [created, ...prev]);
    setActiveId(created.id);
    setMessages([]);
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

  const handleSend = async (overrideText?: string) => {
    const content = (overrideText ?? input).trim();
    if (!content || streaming) return;

    setError(null);
    setInput("");
    setStreaming(true);
    setStreamingContent("");

    try {
      let convId = activeId;
      if (!convId) {
        const created = await api.createConversation({
          model: selectedModel,
          preset_id: selectedPreset,
        });
        convId = created.id;
        setActiveId(created.id);
        setConversations((prev) => [created, ...prev]);
      }

      const optimisticUser: ChatMessage = {
        id: Date.now(),
        role: "user",
        content,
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
        { content, model: selectedModel, use_knowledge: useKnowledge },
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

  return (
    <AppShell
      title="Fejlesztői AI Chat"
      subtitle="Streaming kódolási asszisztens előzményekkel és szakmai profilokkal"
      actions={
        <button onClick={handleNewConversation} className="btn-primary text-xs">
          <MessageSquarePlus className="h-4 w-4" />
          Új beszélgetés
        </button>
      }
    >
      <div className="grid h-[calc(100vh-8.5rem)] gap-4 lg:grid-cols-[270px_1fr]">
        {/* Conversation history sidebar */}
        <div className="glass-panel hidden flex-col overflow-hidden lg:flex">
          <div className="border-b border-white/[0.08] px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Beszélgetések ({conversations.length})
            </p>
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto p-2.5">
            {conversations.length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-500">
                Még nincs mentett beszélgetés.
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

        {/* Main Chat Area */}
        <div className="glass-panel flex flex-col overflow-hidden">
          {/* Controls bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-white/[0.02] px-4 py-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-slate-400">
                  Modell:
                </span>
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-mono text-xs text-cyan-300 focus:border-indigo-500 focus:outline-none"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.parameter_size})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-slate-400">
                  Profil:
                </span>
                <select
                  value={selectedPreset}
                  onChange={(e) => handlePresetChange(e.target.value)}
                  className="rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                >
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setUseKnowledge((v) => !v)}
                title="Saját Tudásbázis dokumentumok bevonása a válaszba (RAG)"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  useKnowledge
                    ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
                    : "border-white/10 bg-surface-950 text-slate-400 hover:text-slate-200"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Tudásbázis: {useKnowledge ? "BE" : "KI"}
              </button>
            </div>

            <span className="hidden items-center gap-1.5 whitespace-nowrap font-mono text-[11px] text-slate-500 xl:inline-flex">
              <Code2 className="h-3.5 w-3.5 text-indigo-400" />
              SSE Streaming aktív
            </span>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
            {messages.length === 0 && !streamingContent ? (
              <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center text-center">
                <div className="mb-4">
                  <GBrainAvatar size="lg" mood={streaming ? "thinking" : "idle"} />
                </div>
                <h2 className="text-lg font-semibold text-white">
                  Szia Gábor! Miben segíthet a G-Brain?
                </h2>
                <p className="mt-1.5 max-w-md text-xs text-slate-400">
                  Válassz egy gyors mintakérdést vagy írd be a saját feladatodat. A válaszok valós időben streamelődnek.
                </p>

                <div className="mt-6 grid w-full gap-2.5 sm:grid-cols-2">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => handleSend(prompt)}
                      className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5 text-left text-xs text-slate-300 hover:border-indigo-500/40 hover:bg-indigo-500/10 hover:text-white transition"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3.5 ${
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
                          <MarkdownContent content={msg.content} />
                          <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-2 font-mono text-[10px] text-slate-500">
                            <span>{msg.model}</span>
                            {msg.completion_tokens > 0 && (
                              <span>{msg.completion_tokens} tok</span>
                            )}
                            {msg.latency_ms > 0 && (
                              <span>{msg.latency_ms} ms</span>
                            )}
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
                  <div className="flex gap-3.5">
                    <GBrainAvatar size="sm" mood="thinking" interactive={false} />
                    <div className="min-w-0 max-w-[90%] rounded-2xl border border-indigo-500/30 bg-surface-950/80 px-4 py-3">
                      <MarkdownContent content={streamingContent} />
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

          {/* Input composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="border-t border-white/[0.08] bg-surface-950/60 p-3.5"
          >
            <div className="flex items-end gap-2.5">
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
                placeholder="Írj egy fejlesztői kérdést vagy kódrészletet... (Enter: küldés)"
                className="input-dark h-auto min-h-[48px] resize-none py-2.5"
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
                className={`inline-flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-xl border transition ${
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
      </div>
    </AppShell>
  );
}
