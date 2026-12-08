"use client";

import React, { useState } from "react";

interface GBrainAvatarProps {
  size?: "sm" | "md" | "lg";
  mood?: "idle" | "thinking" | "alert";
  interactive?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  sm: "h-10 w-10",
  md: "h-14 w-14",
  lg: "h-20 w-20",
};

export function GBrainAvatar({
  size = "md",
  mood = "idle",
  interactive = true,
  className = "",
}: GBrainAvatarProps) {
  const [hopping, setHopping] = useState(false);

  const triggerHop = () => {
    if (!interactive) return;
    setHopping(true);
    setTimeout(() => setHopping(false), 900);
  };

  const isEnergetic = mood === "thinking" || hopping;
  const isAlert = mood === "alert";

  return (
    <div
      onClick={triggerHop}
      onMouseEnter={() => {
        if (interactive && !hopping) {
          setHopping(true);
          setTimeout(() => setHopping(false), 850);
        }
      }}
      title={interactive ? "G-Brain (kattints rám!)" : "G-Brain"}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${
        interactive ? "cursor-pointer" : ""
      } ${SIZE_CLASSES[size]} ${className}`}
    >
      {/* Pulsing ambient neural halo */}
      <span
        className={`pointer-events-none absolute inset-0 rounded-2xl blur-md animate-gbrain-glow ${
          isAlert
            ? "bg-gradient-to-tr from-amber-500/45 via-indigo-500/40 to-cyan-400/45"
            : "bg-gradient-to-tr from-indigo-500/50 via-violet-500/35 to-cyan-400/50"
        }`}
      />

      {/* Orbiting neural spark */}
      {(size !== "sm" || isEnergetic) && (
        <span className="pointer-events-none absolute -inset-1 animate-gbrain-orbit">
          <span
            className={`absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 rounded-full shadow-sm ${
              isAlert
                ? "bg-amber-300 shadow-amber-400"
                : "bg-cyan-300 shadow-cyan-400"
            }`}
          />
        </span>
      )}

      {/* Animated Brain SVG Mascot */}
      <div
        className={`relative z-10 flex h-full w-full items-center justify-center ${
          isEnergetic ? "animate-gbrain-hop" : "animate-gbrain-float"
        }`}
      >
        <svg
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-full w-full drop-shadow-[0_6px_14px_rgba(99,102,241,0.45)]"
        >
          <defs>
            <linearGradient
              id="gbrainBodyGrad"
              x1="10"
              y1="8"
              x2="54"
              y2="56"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#818cf8" />
              <stop offset="50%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#06b6d4" />
            </linearGradient>
            <linearGradient
              id="gbrainHighlight"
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
            stroke="#67e8f9"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <circle
            cx="32"
            cy="7.5"
            r="3"
            fill={isAlert ? "#fbbf24" : "#67e8f9"}
          />

          {/* Cute rounded neural brain cloud silhouette */}
          <path
            d="M21 17C14.5 17 10 21.8 10 28C10 31.2 11.4 34 13.6 36C12.2 38.1 11.8 41 12.8 43.8C14.3 48.2 18.7 51 23.8 51H40.2C45.3 51 49.7 48.2 51.2 43.8C52.2 41 51.8 38.1 50.4 36C52.6 34 54 31.2 54 28C54 21.8 49.5 17 43 17C40.4 17 38.1 17.9 36.2 19.3C34.9 16.7 33.5 15.5 32 15.5C30.5 15.5 29.1 16.7 27.8 19.3C25.9 17.9 23.6 17 21 17Z"
            fill="url(#gbrainBodyGrad)"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="1.5"
          />

          {/* Subtle glossy top shine */}
          <path
            d="M20 20.5C16.5 20.5 13.8 23.1 13.8 26.5C13.8 27.9 14.3 29.1 15.1 30.1C18.5 26 24.5 23.8 32 23.8C39.5 23.8 45.5 26 48.9 30.1C49.7 29.1 50.2 27.9 50.2 26.5C50.2 23.1 47.5 20.5 44 20.5C41.2 20.5 38.9 21.6 37 23.2C35.7 20.8 34 19.2 32 19.2C30 19.2 28.3 20.8 27 23.2C25.1 21.6 22.8 20.5 20 20.5Z"
            fill="url(#gbrainHighlight)"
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
            stroke="rgba(103,232,249,0.35)"
            strokeWidth="1.2"
          />

          {/* Expressive blinking eyes */}
          <g className="animate-gbrain-blink">
            <ellipse
              cx="26.5"
              cy="37.2"
              rx="2.3"
              ry={isEnergetic ? "2.8" : "2.4"}
              fill={isAlert ? "#fbbf24" : "#67e8f9"}
            />
            <ellipse
              cx="37.5"
              cy="37.2"
              rx="2.3"
              ry={isEnergetic ? "2.8" : "2.4"}
              fill={isAlert ? "#fbbf24" : "#67e8f9"}
            />
            <circle cx="27.3" cy="36.3" r="0.7" fill="#ffffff" />
            <circle cx="38.3" cy="36.3" r="0.7" fill="#ffffff" />
          </g>

          {/* Happy smile */}
          <path
            d={isEnergetic ? "M29.2 41.2Q32 43.8 34.8 41.2" : "M29.8 41.5Q32 43 34.2 41.5"}
            stroke="#a5f3fc"
            strokeWidth="1.6"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      </div>
    </div>
  );
}
