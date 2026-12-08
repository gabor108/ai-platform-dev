import React from "react";
import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  accent?: "indigo" | "cyan" | "emerald" | "amber";
}

const ACCENTS = {
  indigo: "from-indigo-500/20 to-indigo-500/5 text-indigo-400 border-indigo-500/20",
  cyan: "from-cyan-500/20 to-cyan-500/5 text-cyan-400 border-cyan-500/20",
  emerald: "from-emerald-500/20 to-emerald-500/5 text-emerald-400 border-emerald-500/20",
  amber: "from-amber-500/20 to-amber-500/5 text-amber-400 border-amber-500/20",
};

export function StatCard({
  title,
  value,
  hint,
  icon: Icon,
  accent = "indigo",
}: StatCardProps) {
  return (
    <div className="glass-panel card-interactive flex flex-col justify-between p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {title}
        </p>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br ${ACCENTS[accent]}`}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-3">
        <p className="font-mono text-2xl font-bold tracking-tight text-white">
          {value}
        </p>
        {hint && (
          <p className="mt-1 truncate text-xs text-slate-500" title={hint}>
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}
