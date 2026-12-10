"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";

export type ToastKind = "success" | "info" | "error";

interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  description?: string;
}

const TOAST_EVENT = "gbrain:toast";

export function showToast(
  title: string,
  options?: { kind?: ToastKind; description?: string }
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(TOAST_EVENT, {
      detail: {
        kind: options?.kind ?? "success",
        title,
        description: options?.description,
      },
    })
  );
}

export function ToastHost() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const handler = (evt: Event) => {
      const custom = evt as CustomEvent<{
        kind: ToastKind;
        title: string;
        description?: string;
      }>;
      const id = Date.now() + Math.floor(Math.random() * 1000);
      const item: ToastItem = {
        id,
        kind: custom.detail.kind || "info",
        title: custom.detail.title,
        description: custom.detail.description,
      };
      setToasts((prev) => [...prev.slice(-3), item]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3800);
    };

    window.addEventListener(TOAST_EVENT, handler);
    return () => window.removeEventListener(TOAST_EVENT, handler);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[80] flex w-full max-w-sm flex-col gap-2.5">
      {toasts.map((t) => {
        const style =
          t.kind === "success"
            ? {
                icon: CheckCircle2,
                cls: "border-emerald-500/40 bg-surface-900/95 text-emerald-200",
                iconCls: "text-emerald-400",
              }
            : t.kind === "error"
            ? {
                icon: XCircle,
                cls: "border-red-500/40 bg-surface-900/95 text-red-200",
                iconCls: "text-red-400",
              }
            : {
                icon: Info,
                cls: "border-cyan-500/40 bg-surface-900/95 text-cyan-100",
                iconCls: "text-cyan-400",
              };
        const Icon = style.icon;

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-2xl border px-4 py-3.5 shadow-2xl shadow-black/50 backdrop-blur-xl animate-toast-in ${style.cls}`}
          >
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconCls}`} />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
                  {t.description}
                </p>
              )}
            </div>
            <button
              onClick={() =>
                setToasts((prev) => prev.filter((item) => item.id !== t.id))
              }
              className="rounded-md p-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
