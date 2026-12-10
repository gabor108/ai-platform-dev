"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BellRing,
  BookOpen,
  Bot,
  CalendarClock,
  Cpu,
  FolderKanban,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareCode,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Scale,
  ScrollText,
  Search,
  X,
} from "lucide-react";
import { CelebrationHost } from "@/components/CelebrationBurst";
import { CommandPalette } from "@/components/CommandPalette";
import { GBrainAvatar, type GBrainTheme } from "@/components/GBrainAvatar";
import { ToastHost, showToast } from "@/components/ToastProvider";
import { api, clearToken, getToken } from "@/lib/api";
import type { InboxSummary, ProviderSettings, User } from "@/lib/types";

interface AppShellProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

type AccentOption = "indigo" | "emerald" | "rose" | "cyan";

const ACCENT_THEMES: {
  id: AccentOption;
  label: string;
  dot: string;
  botTheme: GBrainTheme;
}[] = [
  { id: "indigo", label: "Cyber Indigo", dot: "bg-indigo-500", botTheme: "indigo" },
  { id: "emerald", label: "Matrix Emerald", dot: "bg-emerald-400", botTheme: "emerald" },
  { id: "rose", label: "Sunset Rose", dot: "bg-rose-500", botTheme: "rose" },
  { id: "cyan", label: "Arctic Cyan", dot: "bg-cyan-400", botTheme: "cyan" },
];

const NAV_ITEMS = [
  { href: "/", label: "AI Dashboard", icon: LayoutDashboard },
  { href: "/agents", label: "G-Brain Ügynökök", icon: Bot },
  { href: "/inbox", label: "Értesítések", icon: BellRing, showBadge: true },
  { href: "/bookings", label: "Időpontok", icon: CalendarClock },
  { href: "/learning", label: "Tanulás & Fejlődés", icon: GraduationCap },
  { href: "/knowledge", label: "Tudásbázis", icon: BookOpen },
  { href: "/integrations", label: "Integrációk", icon: Plug },
  { href: "/chat", label: "AI Chat & Canvas", icon: MessageSquareCode },
  { href: "/projects", label: "Projektek", icon: FolderKanban },
  { href: "/arena", label: "Modell Aréna", icon: Scale },
  { href: "/api-keys", label: "API-kulcsok", icon: KeyRound },
  { href: "/models", label: "Modellek & Szerver", icon: Cpu },
  { href: "/logs", label: "Használati napló", icon: ScrollText },
];

export function AppShell({ title, subtitle, actions, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [provider, setProvider] = useState<ProviderSettings | null>(null);
  const [inboxSummary, setInboxSummary] = useState<InboxSummary | null>(null);
  const [checking, setChecking] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [accent, setAccent] = useState<AccentOption>("indigo");
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);

  // Restore sidebar collapse & accent theme preferences
  useEffect(() => {
    try {
      const savedCollapsed = localStorage.getItem("gbrain_sidebar_collapsed");
      if (savedCollapsed === "true") setCollapsed(true);

      const savedAccent = localStorage.getItem("gbrain_accent") as AccentOption | null;
      if (
        savedAccent &&
        ["indigo", "emerald", "rose", "cyan"].includes(savedAccent)
      ) {
        setAccent(savedAccent);
        document.documentElement.dataset.accent = savedAccent;
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("gbrain_sidebar_collapsed", String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const selectAccent = (next: AccentOption) => {
    setAccent(next);
    document.documentElement.dataset.accent = next;
    setThemeMenuOpen(false);
    try {
      localStorage.setItem("gbrain_accent", next);
    } catch {
      // ignore
    }
    const label = ACCENT_THEMES.find((t) => t.id === next)?.label || next;
    showToast(`Téma váltva: ${label}`, { kind: "info" });
  };

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    let cancelled = false;
    Promise.all([
      api.me(),
      api.getProviderSettings(),
      api.getInboxSummary().catch(() => null),
    ])
      .then(([u, p, summary]) => {
        if (!cancelled) {
          setUser(u);
          setProvider(p);
          setInboxSummary(summary);
          setChecking(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearToken();
          router.replace("/login");
        }
      });

    const refreshSummary = () => {
      api
        .getInboxSummary()
        .then((s) => {
          if (!cancelled) setInboxSummary(s);
        })
        .catch(() => {});
    };
    window.addEventListener("gbrain:inbox-updated", refreshSummary);

    return () => {
      cancelled = true;
      window.removeEventListener("gbrain:inbox-updated", refreshSummary);
    };
  }, [router, pathname]);

  const handleLogout = () => {
    clearToken();
    router.replace("/login");
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <GBrainAvatar
            size="lg"
            theme={accent}
            mood="thinking"
            interactive={false}
          />
          <p className="font-mono text-xs text-slate-400">
            G-Brain ébresztése...
          </p>
        </div>
      </div>
    );
  }

  const badgeCount =
    (inboxSummary?.unread_count ?? 0) || (inboxSummary?.pending_approvals ?? 0);
  const brainMood =
    (inboxSummary?.pending_approvals ?? 0) > 0 ? "alert" : "idle";

  const providerBadge =
    provider?.ai_provider === "mock"
      ? {
          label: "Demo mód (0% helyi terhelés)",
          dot: "bg-amber-400",
          cls: "border-amber-500/25 bg-amber-500/10 text-amber-300",
        }
      : {
          label:
            provider?.ai_provider === "ollama"
              ? "Ollama szerver"
              : "OpenAI-kompatibilis szerver",
          dot: "bg-emerald-400",
          cls: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
        };

  return (
    <div className="flex min-h-screen">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar (collapsible on desktop) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-screen shrink-0 flex-col border-r border-white/[0.08] bg-surface-900/95 backdrop-blur-xl transition-all duration-200 lg:sticky lg:top-0 lg:translate-x-0 ${
          collapsed ? "lg:w-[76px] w-64" : "w-64"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div
          className={`flex h-16 items-center border-b border-white/[0.08] ${
            collapsed ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <GBrainAvatar
              size="sm"
              theme={accent}
              mood={brainMood}
              showSpeechOnClick={false}
            />
            {!collapsed && (
              <Link href="/" className="min-w-0">
                <p className="text-sm font-bold tracking-tight text-white">
                  G-Brain
                </p>
                <p className="text-[11px] font-mono text-slate-400">
                  v0.7 · Pro Workstation
                </p>
              </Link>
            )}
          </div>

          {!collapsed && (
            <button
              onClick={toggleCollapsed}
              title="Oldalsáv összecsukása"
              className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white lg:inline-flex transition"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
          <button
            className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-2.5">
          {collapsed && (
            <button
              onClick={toggleCollapsed}
              title="Oldalsáv kinyitása"
              className="mb-2 hidden w-full items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] py-2 text-slate-400 hover:bg-white/[0.08] hover:text-white lg:flex transition"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                onClick={() => setMobileOpen(false)}
                className={`relative flex items-center rounded-xl py-2.5 text-sm font-medium transition ${
                  collapsed
                    ? "justify-center px-2"
                    : "justify-between gap-2 px-3"
                } ${
                  active
                    ? "bg-gradient-to-r from-indigo-500/20 to-cyan-500/10 text-white border border-indigo-500/30 shadow-sm"
                    : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100 border border-transparent"
                }`}
              >
                <span
                  className={`flex min-w-0 items-center ${
                    collapsed ? "justify-center" : "gap-3"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-indigo-400" : "text-slate-500"
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {item.showBadge && badgeCount > 0 && (
                  collapsed ? (
                    <span className="absolute right-2.5 top-2 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-surface-900" />
                  ) : (
                    <span className="relative flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-amber-500/20 px-1.5 font-mono text-[10px] font-semibold text-amber-300 border border-amber-500/35">
                      {badgeCount > 99 ? "99+" : badgeCount}
                    </span>
                  )
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom engine card & user */}
        <div className="space-y-2 border-t border-white/[0.08] p-2.5">
          {!collapsed && (
            <Link
              href="/models"
              className="block rounded-xl border border-white/[0.07] bg-surface-950/70 p-2.5 hover:border-indigo-500/40 transition"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-slate-300">
                  <Activity className="h-3.5 w-3.5 text-cyan-400" />
                  AI Motor
                </span>
                <span className="font-mono text-[10px] uppercase text-slate-500">
                  {provider?.ai_provider || "mock"}
                </span>
              </div>
              <p className="mt-1 truncate font-mono text-xs text-indigo-300">
                {provider?.default_model || "qwen2.5-coder:14b"}
              </p>
            </Link>
          )}

          <div
            className={`flex items-center rounded-xl bg-white/[0.03] py-2 ${
              collapsed ? "justify-center px-1" : "justify-between px-3"
            }`}
          >
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-200">
                  {user?.name}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {user?.email}
                </p>
              </div>
            )}
            <button
              onClick={handleLogout}
              title="Kijelentkezés"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/10 hover:text-red-300 transition"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/[0.08] bg-surface-950/80 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/5 hover:text-white lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-white sm:text-lg">
                {title}
              </h1>
              {subtitle && (
                <p className="hidden truncate text-xs text-slate-400 2xl:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Ctrl+K Palette Trigger */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              title="Gyorsparancsok (Ctrl+K)"
              className="hidden h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs text-slate-400 hover:border-indigo-500/40 hover:bg-white/[0.06] hover:text-slate-200 transition md:inline-flex"
            >
              <Search className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden lg:inline">Parancsok...</span>
              <kbd className="rounded border border-white/10 bg-surface-950 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                Ctrl+K
              </kbd>
            </button>

            {/* Accent Theme Switcher */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setThemeMenuOpen((v) => !v)}
                title="Színtéma váltása"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.08] hover:text-white transition"
              >
                <Palette className="h-4 w-4" />
              </button>
              {themeMenuOpen && (
                <div className="glass-panel absolute right-0 top-11 z-50 w-44 p-1.5 shadow-2xl shadow-black/60 animate-page-in">
                  {ACCENT_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => selectAccent(t.id)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                        accent === t.id
                          ? "bg-white/10 text-white font-medium"
                          : "text-slate-300 hover:bg-white/[0.05]"
                      }`}
                    >
                      <span className={`h-2.5 w-2.5 rounded-full ${t.dot}`} />
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {badgeCount > 0 && pathname !== "/inbox" && (
              <Link
                href="/inbox"
                title="Olvasatlan ügynök értesítések"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 transition"
              >
                <BellRing className="h-4 w-4" />
                <span className="absolute -right-1.5 -top-1 flex h-4 min-w-[18px] items-center justify-center rounded-full bg-amber-400 px-1 font-mono text-[9px] font-bold text-surface-950">
                  {badgeCount > 99 ? "99+" : badgeCount}
                </span>
              </Link>
            )}

            <Link
              href="/models"
              className={`hidden items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium xl:inline-flex ${providerBadge.cls}`}
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${providerBadge.dot}`}
              />
              {providerBadge.label}
            </Link>
            {actions}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 animate-page-in">{children}</main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />
      <ToastHost />
      <CelebrationHost />
    </div>
  );
}
