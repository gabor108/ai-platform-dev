"use client";

import React, { useEffect, useState } from "react";
import { Scale, SendHorizontal, Trophy, Zap } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  LivePreviewCanvas,
  type PreviewArtifact,
} from "@/components/LivePreviewCanvas";
import { MarkdownContent } from "@/components/MarkdownContent";
import { showToast } from "@/components/ToastProvider";
import { api } from "@/lib/api";
import type { ArenaCompareResult, ModelInfo } from "@/lib/types";

const ARENA_PROMPTS = [
  "Írj egy gyors async FastAPI végpontot validációval és hibakezeléssel!",
  "Készíts egy modern interaktív landing weboldalt élő előnézettel!",
  "Hogyan optimalizáljak egy több millió soros PostgreSQL naplótáblát?",
];

export default function ArenaPage() {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelA, setModelA] = useState("qwen2.5-coder:32b");
  const [modelB, setModelB] = useState("deepseek-r1:32b");
  const [prompt, setPrompt] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ArenaCompareResult | null>(null);
  const [winner, setWinner] = useState<"A" | "B" | null>(null);
  const [artifact, setArtifact] = useState<PreviewArtifact | null>(null);

  useEffect(() => {
    api
      .listModels()
      .then((list) => {
        setModels(list);
        if (list.length >= 2) {
          setModelA(list[0].id);
          setModelB(list[1].id);
        }
      })
      .catch(() => {});
  }, []);

  const handleCompare = async (overridePrompt?: string) => {
    const q = (overridePrompt ?? prompt).trim();
    if (!q || running) return;
    setRunning(true);
    setWinner(null);
    setPrompt(q);
    try {
      const res = await api.compareModelsArena({
        prompt: q,
        model_a: modelA,
        model_b: modelB,
      });
      setResult(res);
      showToast("Összehasonlítás kész! ⚖️");
    } finally {
      setRunning(false);
    }
  };

  return (
    <AppShell
      title="Modell Aréna"
      subtitle="Két AI modell párhuzamos összehasonlítása ugyanarra a feladatra (válaszidő, token, minőség)"
    >
      <div className="space-y-6">
        {/* Controls & Prompt */}
        <div className="glass-panel p-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-indigo-300">
                Modell A (Bal oldal)
              </label>
              <select
                value={modelA}
                onChange={(e) => setModelA(e.target.value)}
                className="input-dark font-mono text-xs"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.parameter_size})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-cyan-300">
                Modell B (Jobb oldal)
              </label>
              <select
                value={modelB}
                onChange={(e) => setModelB(e.target.value)}
                className="input-dark font-mono text-xs"
              >
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.parameter_size})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleCompare();
            }}
            className="mt-4 flex flex-col gap-2.5 sm:flex-row"
          >
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Írd be a tesztelendő promptot mindkét modell számára..."
              className="input-dark flex-1"
            />
            <button
              type="submit"
              disabled={running || !prompt.trim()}
              className="btn-primary shrink-0 px-5"
            >
              <SendHorizontal className="h-4 w-4" />
              {running ? "Futtatás..." : "Összehasonlítás"}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-2">
            {ARENA_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handleCompare(p)}
                className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[11px] text-slate-300 hover:border-indigo-500/40 hover:text-white transition"
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        {/* Results Side-by-Side */}
        {!result ? (
          <div className="glass-panel p-12 text-center">
            <Scale className="mx-auto mb-3 h-9 w-9 text-indigo-400/70" />
            <h2 className="text-sm font-semibold text-white">
              Teszteld egymás mellett a lokális modelljeidet!
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
              Amint megérkezik az erős géped, itt pillanatok alatt eldöntheted, hogy egy feladatra pl. a <code className="text-cyan-300">Qwen 2.5 Coder 32B</code> vagy a <code className="text-cyan-300">DeepSeek R1 32B</code> ad jobb választ.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 xl:grid-cols-2">
            {(
              [
                { side: "A" as const, data: result.result_a, accent: "indigo" },
                { side: "B" as const, data: result.result_b, accent: "cyan" },
              ] as const
            ).map(({ side, data, accent }) => {
              const isWinner = winner === side;
              return (
                <div
                  key={side}
                  className={`glass-panel flex min-w-0 flex-col justify-between p-5 transition ${
                    isWinner
                      ? "border-emerald-500/50 bg-emerald-500/[0.06]"
                      : ""
                  }`}
                >
                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`rounded-lg px-2 py-0.5 font-mono text-xs font-bold ${
                            accent === "indigo"
                              ? "bg-indigo-500/20 text-indigo-300"
                              : "bg-cyan-500/20 text-cyan-300"
                          }`}
                        >
                          Modell {side}
                        </span>
                        <span className="font-mono text-xs text-white">
                          {data.model}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Zap className="h-3 w-3 text-amber-400" />
                          {data.latency_ms} ms
                        </span>
                        <span>· {data.completion_tokens} tok</span>
                      </div>
                    </div>

                    <MarkdownContent
                      content={data.content}
                      onOpenPreview={(language, code) =>
                        setArtifact({ language, code })
                      }
                    />
                  </div>

                  <div className="mt-4 flex justify-end border-t border-white/[0.08] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setWinner(side);
                        showToast(`Győztes: Modell ${side} (${data.model}) 🏆`);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                        isWinner
                          ? "bg-emerald-500/20 text-emerald-200 border border-emerald-500/40"
                          : "btn-secondary"
                      }`}
                    >
                      <Trophy className="h-3.5 w-3.5 text-amber-400" />
                      {isWinner ? "Győztesnek jelölve" : "Ez a jobb válasz"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Optional Live Preview Modal from Arena */}
        {artifact && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
            <div className="h-[82vh] w-full max-w-5xl">
              <LivePreviewCanvas
                artifact={artifact}
                onChangeCode={(nextCode) =>
                  setArtifact((prev) =>
                    prev ? { ...prev, code: nextCode } : null
                  )
                }
                onClose={() => setArtifact(null)}
              />
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
