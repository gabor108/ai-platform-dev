"use client";

import React, { useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  hint?: string;
  icon: LucideIcon;
  accent?: "indigo" | "cyan" | "emerald" | "amber";
}

const ACCENTS = {
  indigo:
    "from-indigo-500/20 to-indigo-500/5 text-indigo-400 border-indigo-500/20",
  cyan: "from-cyan-500/20 to-cyan-500/5 text-cyan-400 border-cyan-500/20",
  emerald:
    "from-emerald-500/20 to-emerald-500/5 text-emerald-400 border-emerald-500/20",
  amber: "from-amber-500/20 to-amber-500/5 text-amber-400 border-amber-500/20",
};

function useAnimatedValue(raw: string | number): string {
  const [display, setDisplay] = useState<string>(String(raw));

  useEffect(() => {
    const str = String(raw);
    const match = str.match(/^(\d[\d\s\u00a0]*)(\s*.*)$/);
    if (!match) {
      setDisplay(str);
      return;
    }
    const target = parseInt(match[1].replace(/[\s\u00a0]/g, ""), 10);
    const suffix = match[2] || "";
    if (Number.isNaN(target) || target === 0) {
      setDisplay(str);
      return;
    }

    const duration = 520;
    const start = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(target * eased);
      const formatted = new Intl.NumberFormat("hu-HU").format(current);
      setDisplay(`${formatted}${suffix}`);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [raw]);

  return display;
}

export function StatCard({
  title,
  value,
  hint,
  icon: Icon,
  accent = "indigo",
}: StatCardProps) {
  const animated = useAnimatedValue(value);
  const cardRef = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    setSpot({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setSpot((s) => ({ ...s, active: false }))}
      className="glass-panel card-interactive relative flex flex-col justify-between overflow-hidden p-5"
    >
      {/* Subtle mouse-tracking spotlight glow */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: spot.active ? 1 : 0,
          background: `radial-gradient(240px circle at ${spot.x}px ${spot.y}px, var(--spotlight-color), transparent 70%)`,
        }}
      />

      <div className="relative z-10 flex items-center justify-between gap-2">
        <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {title}
        </p>
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br ${ACCENTS[accent]}`}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="relative z-10 mt-3">
        <p className="font-mono text-2xl font-bold tracking-tight text-white">
          {animated}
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
