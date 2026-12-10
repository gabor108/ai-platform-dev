"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BellRing,
  BookOpen,
  Bot,
  CalendarClock,
  CheckCheck,
  Cpu,
  FolderKanban,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  MessageSquareCode,
  Plug,
  Radar,
  Scale,
  ScrollText,
  Search,
  Zap,
} from "lucide-react";
import { api } from "@/lib/api";

interface CommandAction {
  id: string;
  label: string;
  hint: string;
  group: "Oldalak" | "Gyors műveletek";
  icon: React.ComponentType<{ className?: string }>;
  keywords: string;
  run: () => Promise<void> | void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [runningId, setRunningId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const actions: CommandAction[] = useMemo(
    () => [
      {
        id: "act-run-all",
        label: "Összes G-Brain ügynök futtatása",
        hint: "Napi proaktív ellenőrzés indítása",
        group: "Gyors műveletek",
        icon: Zap,
        keywords: "run agents futtatás ellenőrzés napi briefing",
        run: async () => {
          await api.runAllAgents();
          window.dispatchEvent(new Event("gbrain:inbox-updated"));
          router.push("/inbox");
        },
      },
      {
        id: "act-booking-check",
        label: "Szabad időpontok ellenőrzése (Időpont-GBrain)",
        hint: "Fodrász / foglalásfigyelők futtatása most",
        group: "Gyors műveletek",
        icon: Radar,
        keywords: "fodrász booking idopont szabad hely ellenőrzés",
        run: async () => {
          await api.runBookingCheckNow();
          window.dispatchEvent(new Event("gbrain:inbox-updated"));
          router.push("/bookings");
        },
      },
      {
        id: "act-new-chat",
        label: "Új Fejlesztői AI Chat indítása",
        hint: "Friss beszélgetés nyitása G-Brain-nel",
        group: "Gyors műveletek",
        icon: MessageSquareCode,
        keywords: "chat új beszélgetés kódolás",
        run: async () => {
          await api.createConversation({ preset_id: "developer" });
          router.push("/chat");
        },
      },
      {
        id: "act-mark-read",
        label: "Összes értesítés olvasottnak jelölése",
        hint: "Inbox számláló nullázása",
        group: "Gyors műveletek",
        icon: CheckCheck,
        keywords: "inbox olvasott értesítés törlés",
        run: async () => {
          await api.markAllInboxRead();
          window.dispatchEvent(new Event("gbrain:inbox-updated"));
        },
      },
      {
        id: "nav-dashboard",
        label: "AI Dashboard",
        hint: "Napi összefoglaló, grafikonok és telemetria",
        group: "Oldalak",
        icon: LayoutDashboard,
        keywords: "dashboard főoldal statisztika",
        run: () => router.push("/"),
      },
      {
        id: "nav-agents",
        label: "G-Brain Ügynökök",
        hint: "Kód, Postás, Pénz, Őrszem, Időpont botok",
        group: "Oldalak",
        icon: Bot,
        keywords: "agents ügynökök botok csapat",
        run: () => router.push("/agents"),
      },
      {
        id: "nav-inbox",
        label: "Értesítések & Jóváhagyások",
        hint: "Human-in-the-Loop akcióközpont",
        group: "Oldalak",
        icon: BellRing,
        keywords: "inbox értesítések jóváhagyás riasztás",
        run: () => router.push("/inbox"),
      },
      {
        id: "nav-bookings",
        label: "Időpontok & Foglalásfigyelő",
        hint: "Fodrász, orvos, szerviz időpontok",
        group: "Oldalak",
        icon: CalendarClock,
        keywords: "időpontok fodrász foglalás naptár",
        run: () => router.push("/bookings"),
      },
      {
        id: "nav-learning",
        label: "Tanulás & Fejlődés (Mentor-GBrain)",
        hint: "Útvonalak, napi kvíz, kártyák, szokások, Pomodoro",
        group: "Oldalak",
        icon: GraduationCap,
        keywords: "tanulás fejlődés mentor kvíz flashcard kártya pomodoro szokás",
        run: () => router.push("/learning"),
      },
      {
        id: "nav-knowledge",
        label: "Tudásbázis & Memória",
        hint: "Személyes szabályok és feltöltött dokumentumok",
        group: "Oldalak",
        icon: BookOpen,
        keywords: "tudásbázis memória rag dokumentum jegyzet",
        run: () => router.push("/knowledge"),
      },
      {
        id: "nav-integrations",
        label: "Integrációk & Ütemező",
        hint: "Telegram Bot push, Webhook és háttér-ütemező",
        group: "Oldalak",
        icon: Plug,
        keywords: "telegram push webhook scheduler ütemező mcp telefon",
        run: () => router.push("/integrations"),
      },
      {
        id: "nav-chat",
        label: "AI Chat & Live Preview Canvas",
        hint: "Streaming chat, élő weboldal-előnézet, webkeresés, /slash",
        group: "Oldalak",
        icon: MessageSquareCode,
        keywords: "chat beszélgetés hang mikrofon preview canvas html",
        run: () => router.push("/chat"),
      },
      {
        id: "nav-projects",
        label: "Projektek & Munkaterületek",
        hint: "Claude Projects stílusú elkülönített terek",
        group: "Oldalak",
        icon: FolderKanban,
        keywords: "projektek projects munkaterület mappa",
        run: () => router.push("/projects"),
      },
      {
        id: "nav-arena",
        label: "Modell Aréna (2 modell egymás mellett)",
        hint: "Párhuzamos modell összehasonlítás",
        group: "Oldalak",
        icon: Scale,
        keywords: "arena összehasonlítás modellek split view",
        run: () => router.push("/arena"),
      },
      {
        id: "nav-keys",
        label: "API-kulcsok",
        hint: "OpenAI-kompatibilis /v1 kulcsok és kódminták",
        group: "Oldalak",
        icon: KeyRound,
        keywords: "api keys kulcs openai python curl",
        run: () => router.push("/api-keys"),
      },
      {
        id: "nav-models",
        label: "Modellek & AI Szerver",
        hint: "Ollama / vLLM csatlakozás és alapértelmezett modell",
        group: "Oldalak",
        icon: Cpu,
        keywords: "modellek ollama vllm szerver gpu",
        run: () => router.push("/models"),
      },
      {
        id: "nav-logs",
        label: "Használati napló",
        hint: "Minden API, Chat és Ügynök hívás részletei",
        group: "Oldalak",
        icon: ScrollText,
        keywords: "napló logs monitoring token",
        run: () => router.push("/logs"),
      },
    ],
    [router]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.hint.toLowerCase().includes(q) ||
        a.keywords.toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const execute = async (action: CommandAction) => {
    setRunningId(action.id);
    try {
      await action.run();
      onClose();
    } finally {
      setRunningId(null);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length ? (prev + 1) % filtered.length : 0
        );
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === "Enter" && filtered[selectedIndex]) {
        e.preventDefault();
        execute(filtered[selectedIndex]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="glass-panel w-full max-w-xl overflow-hidden border-indigo-500/35 bg-surface-900/95 shadow-2xl shadow-black/60 animate-page-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-indigo-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="G-Brain gyorsparancs... (pl. fodrász, telegram, futtatás, memória)"
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
          />
          <kbd className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[380px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Nincs találat erre: „{query}”
            </p>
          ) : (
            <div className="space-y-1">
              {filtered.map((item, idx) => {
                const Icon = item.icon;
                const active = idx === selectedIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={runningId !== null}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => execute(item)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                      active
                        ? "bg-indigo-500/20 text-white border border-indigo-500/35"
                        : "text-slate-300 hover:bg-white/[0.04] border border-transparent"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? "text-cyan-300" : "text-slate-500"
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium">
                          {runningId === item.id ? "Folyamatban..." : item.label}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">
                          {item.hint}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-md bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-slate-500">
                      {item.group}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.06] bg-surface-950/60 px-4 py-2 font-mono text-[10px] text-slate-500">
          <span>↑↓ navigáció · Enter futtatás</span>
          <span>G-Brain Command Palette</span>
        </div>
      </div>
    </div>
  );
}
