"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Monitor,
  RefreshCw,
  Smartphone,
  Tablet,
  X,
} from "lucide-react";
import { showToast } from "@/components/ToastProvider";

export interface PreviewArtifact {
  language: string;
  code: string;
  title?: string;
}

interface LivePreviewCanvasProps {
  artifact: PreviewArtifact;
  onChangeCode: (nextCode: string) => void;
  onClose: () => void;
}

type ViewportMode = "desktop" | "tablet" | "mobile";

function buildSrcDoc(language: string, code: string): string {
  const lang = language.toLowerCase();
  const trimmed = code.trim();

  if (lang === "svg" || trimmed.startsWith("<svg")) {
    return `<!DOCTYPE html>
<html lang="hu">
<head><meta charset="UTF-8" /><style>
  html,body{margin:0;height:100%;background:#090d16;display:flex;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;}
  svg{max-width:100%;max-height:100%;}
</style></head>
<body>${trimmed}</body></html>`;
  }

  if (
    trimmed.toLowerCase().startsWith("<!doctype html") ||
    trimmed.toLowerCase().startsWith("<html")
  ) {
    return trimmed;
  }

  // HTML fragment / CSS / JS snippet -> wrap nicely with Tailwind CDN & dark theme
  return `<!DOCTYPE html>
<html lang="hu">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="min-h-screen bg-[#07090e] text-slate-100 p-6 font-sans antialiased">
${trimmed}
</body>
</html>`;
}

export function isRenderableLanguage(lang: string, code: string): boolean {
  const l = (lang || "").toLowerCase();
  if (["html", "htm", "svg"].includes(l)) return true;
  const trimmed = code.trim().toLowerCase();
  return (
    trimmed.startsWith("<!doctype html") ||
    trimmed.startsWith("<html") ||
    trimmed.startsWith("<svg")
  );
}

export function LivePreviewCanvas({
  artifact,
  onChangeCode,
  onClose,
}: LivePreviewCanvasProps) {
  const canRender = isRenderableLanguage(artifact.language, artifact.code);
  const [tab, setTab] = useState<"preview" | "code">(
    canRender ? "preview" : "code"
  );
  const [viewport, setViewport] = useState<ViewportMode>("desktop");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [copied, setCopied] = useState(false);

  const srcDoc = useMemo(
    () => buildSrcDoc(artifact.language, artifact.code),
    [artifact.language, artifact.code]
  );

  const handleCopy = async () => {
    await navigator.clipboard.writeText(artifact.code);
    setCopied(true);
    showToast("Kód kimásolva a vágólapra!");
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const ext =
      artifact.language === "svg"
        ? "svg"
        : isRenderableLanguage(artifact.language, artifact.code)
        ? "html"
        : artifact.language || "txt";
    const content = ext === "html" ? srcDoc : artifact.code;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `g-brain-artifact.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Letöltve: g-brain-artifact.${ext}`);
  };

  const handleOpenNewTab = () => {
    const blob = new Blob([srcDoc], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const frameWidth =
    viewport === "mobile"
      ? "max-w-[390px]"
      : viewport === "tablet"
      ? "max-w-[768px]"
      : "max-w-full";

  return (
    <div className="glass-panel flex h-full flex-col overflow-hidden border-indigo-500/35 animate-page-in">
      {/* Canvas Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-white/10 bg-surface-950 p-0.5">
            {canRender && (
              <button
                type="button"
                onClick={() => setTab("preview")}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  tab === "preview"
                    ? "bg-indigo-500/25 text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Eye className="h-3.5 w-3.5 text-cyan-400" />
                Élő Előnézet
              </button>
            )}
            <button
              type="button"
              onClick={() => setTab("code")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                tab === "code"
                  ? "bg-indigo-500/25 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Code2 className="h-3.5 w-3.5 text-indigo-400" />
              Élő Kód
            </button>
          </div>

          {tab === "preview" && canRender && (
            <div className="hidden items-center gap-0.5 rounded-lg border border-white/10 bg-surface-950 p-0.5 sm:flex">
              {(
                [
                  { id: "desktop", icon: Monitor, label: "Desktop" },
                  { id: "tablet", icon: Tablet, label: "Tablet (768px)" },
                  { id: "mobile", icon: Smartphone, label: "Mobil (390px)" },
                ] as {
                  id: ViewportMode;
                  icon: React.ComponentType<{ className?: string }>;
                  label: string;
                }[]
              ).map((vp) => {
                const Icon = vp.icon;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    title={vp.label}
                    onClick={() => setViewport(vp.id)}
                    className={`rounded-md p-1.5 transition ${
                      viewport === vp.id
                        ? "bg-white/10 text-cyan-300"
                        : "text-slate-500 hover:text-slate-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          {tab === "preview" && canRender && (
            <>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                title="Előnézet újratöltése"
                className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleOpenNewTab}
                title="Megnyitás új böngészőfülön"
                className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleCopy}
            title="Kód másolása"
            className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            title="Letöltés fájlként"
            className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Canvas bezárása"
            className="rounded-lg border border-white/10 p-1.5 text-slate-400 hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300 transition"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Canvas Body */}
      <div className="relative flex-1 overflow-hidden bg-[#05070c]">
        {tab === "preview" && canRender ? (
          <div className="flex h-full w-full items-stretch justify-center overflow-auto p-3">
            <iframe
              key={reloadNonce}
              title="G-Brain Live Preview"
              sandbox="allow-scripts allow-forms allow-modals"
              srcDoc={srcDoc}
              className={`h-full w-full rounded-xl border border-white/10 bg-[#07090e] shadow-2xl transition-all duration-300 ${frameWidth}`}
            />
          </div>
        ) : (
          <textarea
            value={artifact.code}
            onChange={(e) => onChangeCode(e.target.value)}
            spellCheck={false}
            className="h-full w-full resize-none bg-[#06080d] p-4 font-mono text-xs leading-relaxed text-slate-200 focus:outline-none"
          />
        )}
      </div>

      {/* Footer status */}
      <div className="flex items-center justify-between border-t border-white/[0.06] bg-surface-950/80 px-3.5 py-1.5 font-mono text-[10px] text-slate-500">
        <span>G-Brain Canvas · {artifact.language.toUpperCase()}</span>
        <span>
          {tab === "code"
            ? "Módosítsd a kódot → válts vissza Élő Előnézetre!"
            : "Homokozott (sandbox) interaktív előnézet"}
        </span>
      </div>
    </div>
  );
}
