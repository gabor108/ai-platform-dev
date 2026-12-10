"use client";

import React, { useEffect, useState } from "react";

const CELEBRATE_EVENT = "gbrain:celebrate";

export function triggerCelebration() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(CELEBRATE_EVENT));
}

interface Particle {
  id: number;
  tx: string;
  ty: string;
  rot: string;
  color: string;
  size: number;
}

const COLORS = [
  "#818cf8",
  "#22d3ee",
  "#34d399",
  "#fbbf24",
  "#fb7185",
  "#c084fc",
];

export function CelebrationHost() {
  const [burstId, setBurstId] = useState<number | null>(null);
  const [particles, setParticles] = useState<Particle[]>([]);

  useEffect(() => {
    const onCelebrate = () => {
      const next: Particle[] = Array.from({ length: 28 }, (_, idx) => {
        const angle = (idx / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const dist = 90 + Math.random() * 170;
        return {
          id: idx,
          tx: `${Math.round(Math.cos(angle) * dist)}px`,
          ty: `${Math.round(Math.sin(angle) * dist - 40)}px`,
          rot: `${Math.round((Math.random() - 0.5) * 520)}deg`,
          color: COLORS[idx % COLORS.length],
          size: 6 + Math.round(Math.random() * 5),
        };
      });
      const id = Date.now();
      setParticles(next);
      setBurstId(id);
      setTimeout(() => {
        setBurstId((cur) => (cur === id ? null : cur));
      }, 1250);
    };

    window.addEventListener(CELEBRATE_EVENT, onCelebrate);
    return () => window.removeEventListener(CELEBRATE_EVENT, onCelebrate);
  }, []);

  if (!burstId) return null;

  return (
    <div
      key={burstId}
      className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center overflow-hidden"
    >
      <div className="relative h-0 w-0">
        {particles.map((p) => (
          <span
            key={p.id}
            className="animate-confetti-fly absolute block rounded-sm shadow-sm"
            style={
              {
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: p.color,
                "--tx": p.tx,
                "--ty": p.ty,
                "--rot": p.rot,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
