"use client";

import React, { useId, useRef, useState } from "react";

export type GBrainTheme =
  | "indigo"
  | "cyan"
  | "emerald"
  | "amber"
  | "violet"
  | "rose";

interface GBrainAvatarProps {
  size?: "sm" | "md" | "lg";
  mood?: "idle" | "thinking" | "alert" | "sleep";
  theme?: GBrainTheme;
  floatDelayMs?: number;
  interactive?: boolean;
  showSpeechOnClick?: boolean;
  speechLines?: string[];
  className?: string;
}

const SIZE_CLASSES = {
  sm: "h-10 w-10",
  md: "h-14 w-14",
  lg: "h-20 w-20",
};

const DEFAULT_QUIPS: Record<GBrainTheme, string[]> = {
  indigo: [
    "Készen állok egy kis kódolásra! 💻",
    "Tiszta architektúra, nulla bug! ⚡",
    "Szia Gábor! Mit építünk ma?",
  ],
  cyan: [
    "A postafiókod tiszta és rendezett! 📬",
    "Kiszűrtem a zajt, csak a fontosak maradtak!",
    "Naptár és levelek figyelés alatt! ✨",
  ],
  emerald: [
    "A pénztárcád ma biztonságban van! 💰",
    "Figyelem a számlákat és limiteket!",
    "Nulla gyanús terhelés ma! ✅",
  ],
  amber: [
    "Minden szerver és végpont zöld! 📡",
    "0% hibaarány, készen az új GPU gépre!",
    "Őrszem poszton — minden stabil! 🛡️",
  ],
  violet: [
    "Figyelem a fodrászod szabad helyeit! ✂️",
    "Nem fogsz lekésni egy időpontot sem! ⏰",
    "Szólok, amint nyílik jó idősáv! 📅",
  ],
  rose: [
    "5 perc tanulás ma = +100 XP! 🎓",
    "Pörgessük át a kártyákat, Gábor! 🔥",
    "Minden nap egy picivel profibb vagy! 🚀",
  ],
};

const THEME_PALETTES: Record<
  GBrainTheme,
  {
    stop0: string;
    stop50: string;
    stop100: string;
    antenna: string;
    spark: string;
    eye: string;
    smile: string;
    visorStroke: string;
    halo: string;
    orbitDot: string;
    shadow: string;
    bubbleBorder: string;
  }
> = {
  indigo: {
    stop0: "#818cf8",
    stop50: "#6366f1",
    stop100: "#06b6d4",
    antenna: "#67e8f9",
    spark: "#67e8f9",
    eye: "#67e8f9",
    smile: "#a5f3fc",
    visorStroke: "rgba(103,232,249,0.38)",
    halo: "from-indigo-500/50 via-violet-500/35 to-cyan-400/50",
    orbitDot: "bg-cyan-300 shadow-cyan-400",
    shadow: "drop-shadow-[0_6px_14px_rgba(99,102,241,0.45)]",
    bubbleBorder: "border-indigo-400/45 text-indigo-100",
  },
  cyan: {
    stop0: "#38bdf8",
    stop50: "#06b6d4",
    stop100: "#2563eb",
    antenna: "#bae6fd",
    spark: "#7dd3fc",
    eye: "#bae6fd",
    smile: "#e0f2fe",
    visorStroke: "rgba(125,211,252,0.42)",
    halo: "from-cyan-400/50 via-sky-500/35 to-blue-500/50",
    orbitDot: "bg-sky-300 shadow-sky-400",
    shadow: "drop-shadow-[0_6px_14px_rgba(6,182,212,0.45)]",
    bubbleBorder: "border-cyan-400/45 text-cyan-100",
  },
  emerald: {
    stop0: "#34d399",
    stop50: "#10b981",
    stop100: "#0d9488",
    antenna: "#a7f3d0",
    spark: "#6ee7b7",
    eye: "#6ee7b7",
    smile: "#a7f3d0",
    visorStroke: "rgba(110,231,183,0.42)",
    halo: "from-emerald-400/50 via-teal-500/35 to-green-400/45",
    orbitDot: "bg-emerald-300 shadow-emerald-400",
    shadow: "drop-shadow-[0_6px_14px_rgba(16,185,129,0.45)]",
    bubbleBorder: "border-emerald-400/45 text-emerald-100",
  },
  amber: {
    stop0: "#fbbf24",
    stop50: "#f59e0b",
    stop100: "#ea580c",
    antenna: "#fde68a",
    spark: "#fcd34d",
    eye: "#fde047",
    smile: "#fef08a",
    visorStroke: "rgba(252,211,77,0.45)",
    halo: "from-amber-400/50 via-orange-500/35 to-yellow-400/45",
    orbitDot: "bg-amber-300 shadow-amber-400",
    shadow: "drop-shadow-[0_6px_14px_rgba(245,158,11,0.45)]",
    bubbleBorder: "border-amber-400/45 text-amber-100",
  },
  violet: {
    stop0: "#c084fc",
    stop50: "#a855f7",
    stop100: "#ec4899",
    antenna: "#f5d0fe",
    spark: "#f0abfc",
    eye: "#f0abfc",
    smile: "#fae8ff",
    visorStroke: "rgba(240,171,252,0.42)",
    halo: "from-violet-500/50 via-fuchsia-500/35 to-pink-500/45",
    orbitDot: "bg-fuchsia-300 shadow-fuchsia-400",
    shadow: "drop-shadow-[0_6px_14px_rgba(168,85,247,0.45)]",
    bubbleBorder: "border-violet-400/45 text-violet-100",
  },
  rose: {
    stop0: "#fb7185",
    stop50: "#f43f5e",
    stop100: "#fb923c",
    antenna: "#fecdd3",
    spark: "#fda4af",
    eye: "#fda4af",
    smile: "#ffe4e6",
    visorStroke: "rgba(253,164,175,0.45)",
    halo: "from-rose-500/50 via-pink-500/35 to-orange-400/45",
    orbitDot: "bg-rose-300 shadow-rose-400",
    shadow: "drop-shadow-[0_6px_14px_rgba(244,63,94,0.45)]",
    bubbleBorder: "border-rose-400/45 text-rose-100",
  },
};

export function GBrainAvatar({
  size = "md",
  mood = "idle",
  theme = "indigo",
  floatDelayMs = 0,
  interactive = true,
  showSpeechOnClick = true,
  speechLines,
  className = "",
}: GBrainAvatarProps) {
  const uid = useId().replace(/:/g, "");
  const [hopping, setHopping] = useState(false);
  const [speech, setSpeech] = useState<{ id: number; text: string } | null>(
    null
  );
  const quipIndexRef = useRef(0);

  const palette = THEME_PALETTES[theme] || THEME_PALETTES.indigo;
  const isSleep = mood === "sleep";
  const isEnergetic = !isSleep && (mood === "thinking" || hopping);
  const isAlert = mood === "alert";

  const handleClick = (e: React.MouseEvent) => {
    if (!interactive) return;
    if (showSpeechOnClick) {
      e.stopPropagation();
    }
    if (isSleep) {
      if (showSpeechOnClick) {
        const id = Date.now();
        setSpeech({ id, text: "Zzz... kapcsold be, hogy dolgozzak! 😴" });
        setTimeout(() => setSpeech((s) => (s?.id === id ? null : s)), 2900);
      }
      return;
    }

    setHopping(true);
    setTimeout(() => setHopping(false), 900);

    if (showSpeechOnClick) {
      const pool =
        speechLines && speechLines.length > 0
          ? speechLines
          : DEFAULT_QUIPS[theme] || DEFAULT_QUIPS.indigo;
      const text = pool[quipIndexRef.current % pool.length];
      quipIndexRef.current += 1;
      const id = Date.now();
      setSpeech({ id, text });
      setTimeout(() => setSpeech((s) => (s?.id === id ? null : s)), 2900);
    }
  };

  const bodyGradId = `gbrainBody-${uid}`;
  const hiGradId = `gbrainHi-${uid}`;

  return (
    <div
      onClick={handleClick}
      onMouseEnter={() => {
        if (interactive && !isSleep && !hopping) {
          setHopping(true);
          setTimeout(() => setHopping(false), 850);
        }
      }}
      title={
        isSleep
          ? "Szüneteltetve (alszik)"
          : interactive
          ? "Kattints rám!"
          : "G-Brain"
      }
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${
        interactive ? "cursor-pointer" : ""
      } ${SIZE_CLASSES[size]} ${className}`}
    >
      {/* Interactive speech bubble (left-anchored so it never clips on left-edge cards) */}
      {speech && (
        <div
          key={speech.id}
          className={`pointer-events-none absolute bottom-full left-0 z-50 mb-2 w-max max-w-[240px] rounded-xl border bg-surface-950/95 px-3 py-1.5 text-left text-[11px] font-medium shadow-xl shadow-black/50 backdrop-blur-md animate-bubble-pop ${palette.bubbleBorder}`}
        >
          {speech.text}
        </div>
      )}

      {/* Pulsing ambient neural halo */}
      <span
        className={`pointer-events-none absolute inset-0 rounded-2xl blur-md ${
          isSleep ? "opacity-20" : "animate-gbrain-glow"
        } bg-gradient-to-tr ${
          isAlert
            ? "from-amber-500/45 via-indigo-500/40 to-cyan-400/45"
            : palette.halo
        }`}
        style={
          !isSleep && floatDelayMs
            ? { animationDelay: `${floatDelayMs}ms` }
            : undefined
        }
      />

      {/* Orbiting neural spark */}
      {!isSleep && (size !== "sm" || isEnergetic) && (
        <span
          className="pointer-events-none absolute -inset-1 animate-gbrain-orbit"
          style={
            floatDelayMs ? { animationDelay: `${floatDelayMs}ms` } : undefined
          }
        >
          <span
            className={`absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full shadow-sm ${
              isAlert ? "bg-amber-300 shadow-amber-400" : palette.orbitDot
            }`}
          />
        </span>
      )}

      {/* Animated Brain SVG Mascot */}
      <div
        className={`relative z-10 flex h-full w-full items-center justify-center ${
          isSleep
            ? "opacity-70"
            : isEnergetic
            ? "animate-gbrain-hop"
            : "animate-gbrain-float"
        }`}
        style={
          !isSleep && !isEnergetic && floatDelayMs
            ? { animationDelay: `${floatDelayMs}ms` }
            : undefined
        }
      >
        <svg
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`h-full w-full ${palette.shadow}`}
        >
          <defs>
            <linearGradient
              id={bodyGradId}
              x1="10"
              y1="8"
              x2="54"
              y2="56"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor={palette.stop0} />
              <stop offset="50%" stopColor={palette.stop50} />
              <stop offset="100%" stopColor={palette.stop100} />
            </linearGradient>
            <linearGradient
              id={hiGradId}
              x1="16"
              y1="12"
              x2="48"
              y2="34"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Tiny glowing antenna spark on top */}
          <path
            d="M32 10V15"
            stroke={isSleep ? "#64748b" : palette.antenna}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle
            cx="32"
            cy="7.5"
            r="3"
            fill={isSleep ? "#64748b" : isAlert ? "#fbbf24" : palette.spark}
          />

          {/* Cute rounded neural brain cloud silhouette */}
          <path
            d="M21 17C14.5 17 10 21.8 10 28C10 31.2 11.4 34 13.6 36C12.2 38.1 11.8 41 12.8 43.8C14.3 48.2 18.7 51 23.8 51H40.2C45.3 51 49.7 48.2 51.2 43.8C52.2 41 51.8 38.1 50.4 36C52.6 34 54 31.2 54 28C54 21.8 49.5 17 43 17C40.4 17 38.1 17.9 36.2 19.3C34.9 16.7 33.5 15.5 32 15.5C30.5 15.5 29.1 16.7 27.8 19.3C25.9 17.9 23.6 17 21 17Z"
            fill={`url(#${bodyGradId})`}
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="1.5"
          />

          {/* Subtle glossy top shine */}
          <path
            d="M20 20.5C16.5 20.5 13.8 23.1 13.8 26.5C13.8 27.9 14.3 29.1 15.1 30.1C18.5 26 24.5 23.8 32 23.8C39.5 23.8 45.5 26 48.9 30.1C49.7 29.1 50.2 27.9 50.2 26.5C50.2 23.1 47.5 20.5 44 20.5C41.2 20.5 38.9 21.6 37 23.2C35.7 20.8 34 19.2 32 19.2C30 19.2 28.3 20.8 27 23.2C25.1 21.6 22.8 20.5 20 20.5Z"
            fill={`url(#${hiGradId})`}
          />

          {/* Neural crease lines */}
          <path
            d="M32 19V27M21 25C22.5 25 23.8 26 24.2 27.4M43 25C41.5 25 40.2 26 39.8 27.4"
            stroke="rgba(255,255,255,0.32)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />

          {/* Cute dark visor face plate */}
          <rect
            x="18.5"
            y="30.5"
            width="27"
            height="14.5"
            rx="7.25"
            fill="#090d16"
            fillOpacity="0.88"
            stroke={isSleep ? "rgba(148,163,184,0.25)" : palette.visorStroke}
            strokeWidth="1.2"
          />

          {/* Eyes: sleeping vs awake blinking */}
          {isSleep ? (
            <g>
              <path
                d="M24 37.5H29M35 37.5H40"
                stroke="#94a3b8"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M30.5 41.8H33.5"
                stroke="#64748b"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </g>
          ) : (
            <>
              <g
                className="animate-gbrain-blink"
                style={
                  floatDelayMs
                    ? { animationDelay: `${floatDelayMs}ms` }
                    : undefined
                }
              >
                <ellipse
                  cx="26.5"
                  cy="37.2"
                  rx="2.3"
                  ry={isEnergetic ? "2.8" : "2.4"}
                  fill={isAlert ? "#fbbf24" : palette.eye}
                />
                <ellipse
                  cx="37.5"
                  cy="37.2"
                  rx="2.3"
                  ry={isEnergetic ? "2.8" : "2.4"}
                  fill={isAlert ? "#fbbf24" : palette.eye}
                />
                <circle cx="27.3" cy="36.3" r="0.7" fill="#ffffff" />
                <circle cx="38.3" cy="36.3" r="0.7" fill="#ffffff" />
              </g>

              {/* Happy smile */}
              <path
                d={
                  isEnergetic
                    ? "M29.2 41.2Q32 43.8 34.8 41.2"
                    : "M29.8 41.5Q32 43 34.2 41.5"
                }
                stroke={palette.smile}
                strokeWidth="1.6"
                strokeLinecap="round"
                fill="none"
              />
            </>
          )}
        </svg>
      </div>
    </div>
  );
}
