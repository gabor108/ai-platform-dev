"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  GitFork,
  PlugZap,
  RefreshCw,
  Save,
  Server,
  Star,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { showToast } from "@/components/ToastProvider";
import { api } from "@/lib/api";
import type {
  ModelInfo,
  ModelRouting,
  ProviderSettings,
  ProviderTestResult,
} from "@/lib/types";

export default function ModelsPage() {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [settings, setSettings] = useState<ProviderSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const [aiProvider, setAiProvider] = useState<
    "mock" | "ollama" | "openai_compatible"
  >("mock");
  const [aiBaseUrl, setAiBaseUrl] = useState("http://127.0.0.1:11434");
  const [serverLabel, setServerLabel] = useState("Távoli AI Szerver (érkezik)");
  const [upstreamKey, setUpstreamKey] = useState("");

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Task-based & Hybrid Model Router
  const [routing, setRouting] = useState<ModelRouting | null>(null);
  const [codingModel, setCodingModel] = useState("qwen2.5-coder:32b");
  const [reasoningModel, setReasoningModel] = useState("deepseek-r1:32b");
  const [fastModel, setFastModel] = useState("qwen2.5:7b");
  const [cloudFallback, setCloudFallback] = useState(false);
  const [cloudUrl, setCloudUrl] = useState("https://api.openai.com/v1");
  const [cloudKey, setCloudKey] = useState("");
  const [savingRouting, setSavingRouting] = useState(false);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [prov, modelList, routeCfg] = await Promise.all([
        api.getProviderSettings(),
        api.listModels().catch(() => []),
        api.getModelRouting().catch(() => null),
      ]);
      setSettings(prov);
      setAiProvider(prov.ai_provider);
      setAiBaseUrl(prov.ai_base_url);
      setServerLabel(prov.server_label);
      setModels(modelList);
      if (routeCfg) {
        setRouting(routeCfg);
        setCodingModel(routeCfg.coding_model);
        setReasoningModel(routeCfg.reasoning_model);
        setFastModel(routeCfg.fast_model);
        setCloudFallback(routeCfg.cloud_fallback_enabled);
        setCloudUrl(routeCfg.cloud_fallback_url);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Nem sikerült betölteni a modellbeállításokat."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    setTestResult(null);
    try {
      const updated = await api.updateProviderSettings({
        ai_provider: aiProvider,
        ai_base_url: aiBaseUrl,
        server_label: serverLabel,
        ...(upstreamKey.trim() ? { ai_upstream_api_key: upstreamKey.trim() } : {}),
      });
      setSettings(updated);
      setUpstreamKey("");
      setNotice("A szerverbeállítások elmentve.");
      const list = await api.listModels().catch(() => []);
      setModels(list);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Mentési hiba történt."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testProviderConnection();
      setTestResult(res);
      if (res.ok) {
        const list = await api.listModels().catch(() => []);
        setModels(list);
      }
    } finally {
      setTesting(false);
    }
  };

  const handleSetDefault = async (modelId: string) => {
    await api.setDefaultModel(modelId);
    setModels((prev) =>
      prev.map((m) => ({ ...m, is_default: m.id === modelId }))
    );
    if (settings) {
      setSettings({ ...settings, default_model: modelId });
    }
  };

  const handleSaveRouting = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRouting(true);
    setNotice(null);
    try {
      const updated = await api.updateModelRouting({
        coding_model: codingModel,
        reasoning_model: reasoningModel,
        fast_model: fastModel,
        cloud_fallback_enabled: cloudFallback,
        cloud_fallback_url: cloudUrl,
        ...(cloudKey.trim() ? { cloud_fallback_key: cloudKey.trim() } : {}),
      });
      setRouting(updated);
      setCloudKey("");
      setNotice("Okos Modell-Router és Hybrid beállítások elmentve!");
      showToast("Modell-Router szabályok elmentve!");
    } finally {
      setSavingRouting(false);
    }
  };

  return (
    <AppShell
      title="Modellek & Távoli AI Szerver"
      subtitle="AI-motor csatlakozás (Demo / Ollama / vLLM) és alapértelmezett modell kezelése"
      actions={
        <button onClick={loadData} className="btn-secondary text-xs">
          <RefreshCw className="h-4 w-4" />
          Frissítés
        </button>
      }
    >
      <div className="space-y-6">
        {/* Remote AI Server Connector */}
        <div className="glass-panel p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 border border-indigo-500/25">
                <Server className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white">
                  AI Inference Szerver kapcsolat
                </h2>
                <p className="text-xs text-slate-400">
                  Jelenleg Demo módban fut 0% helyi terheléssel. Ha megérkezik az erős géped, itt tudod azonnal rákapcsolni.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="btn-secondary text-xs"
            >
              <PlugZap className="h-4 w-4 text-cyan-400" />
              {testing ? "Tesztelés..." : "Kapcsolat tesztelése"}
            </button>
          </div>

          <form onSubmit={handleSaveSettings} className="mt-5 space-y-4">
            {/* Provider selector cards */}
            <div className="grid gap-3 md:grid-cols-3">
              {[
                {
                  id: "mock" as const,
                  title: "Demo (Mock) mód",
                  desc: "Nulla GPU/CPU terhelés a jelenlegi gépeden, ideális web/API fejlesztéshez.",
                },
                {
                  id: "ollama" as const,
                  title: "Ollama Szerver",
                  desc: "Belső hálózaton / VPN-en futó Ollama (pl. http://10.0.0.5:11434).",
                },
                {
                  id: "openai_compatible" as const,
                  title: "OpenAI-kompatibilis (vLLM / llama.cpp)",
                  desc: "Nagy teljesítményű GPU inference szerver /v1 végponttal.",
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAiProvider(opt.id)}
                  className={`rounded-xl border p-4 text-left transition ${
                    aiProvider === opt.id
                      ? "border-indigo-500/60 bg-indigo-500/15"
                      : "border-white/[0.08] bg-white/[0.02] hover:border-white/20"
                  }`}
                >
                  <p className="text-xs font-semibold text-white">{opt.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Szerver elnevezése
                </label>
                <input
                  type="text"
                  value={serverLabel}
                  onChange={(e) => setServerLabel(e.target.value)}
                  placeholder="pl. Otthoni GPU AI Szerver"
                  className="input-dark"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  AI Szerver Base URL
                </label>
                <input
                  type="text"
                  value={aiBaseUrl}
                  onChange={(e) => setAiBaseUrl(e.target.value)}
                  placeholder="http://192.168.1.50:11434"
                  className="input-dark font-mono text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Upstream API-kulcs (opcionális)
                </label>
                <input
                  type="password"
                  value={upstreamKey}
                  onChange={(e) => setUpstreamKey(e.target.value)}
                  placeholder={
                    settings?.has_upstream_api_key
                      ? "•••••••• (beállítva)"
                      : "Csak ha a távoli szerver kéri"
                  }
                  className="input-dark font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs">
                {notice && <span className="text-emerald-300">{notice}</span>}
                {error && <span className="text-red-400">{error}</span>}
              </div>

              <button type="submit" disabled={saving} className="btn-primary">
                <Save className="h-4 w-4" />
                {saving ? "Mentés..." : "Beállítások mentése"}
              </button>
            </div>
          </form>

          {testResult && (
            <div
              className={`mt-4 flex items-center gap-3 rounded-xl border px-4 py-3 text-xs ${
                testResult.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                  : "border-red-500/30 bg-red-500/10 text-red-200"
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0 text-red-400" />
              )}
              <div>
                <p className="font-medium">{testResult.message}</p>
                <p className="mt-0.5 font-mono text-[11px] opacity-80">
                  {testResult.provider} · {testResult.base_url} ·{" "}
                  {testResult.latency_ms} ms
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Smart Task-based Model Router & Hybrid Cloud Fallback */}
        <div className="glass-panel p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/15 text-cyan-300">
              <GitFork className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Okos Modell-Router & Hybrid Mód (Lokális + Felhős Fallback)
              </h2>
              <p className="text-xs text-slate-400">
                Állíts be külön optimális modellt kódolásra, mély gondolkodásra/tanításra és gyors háttér-ügynökökre.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveRouting} className="mt-5 space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Kódolás & Refaktor modell
                </label>
                <select
                  value={codingModel}
                  onChange={(e) => setCodingModel(e.target.value)}
                  className="input-dark font-mono text-xs"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Mély elemzés & Mentor modell
                </label>
                <select
                  value={reasoningModel}
                  onChange={(e) => setReasoningModel(e.target.value)}
                  className="input-dark font-mono text-xs"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Gyors háttér-ügynökök modell
                </label>
                <select
                  value={fastModel}
                  onChange={(e) => setFastModel(e.target.value)}
                  className="input-dark font-mono text-xs"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-surface-950/70 p-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-200">
                <input
                  type="checkbox"
                  checked={cloudFallback}
                  onChange={(e) => setCloudFallback(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-surface-950 text-cyan-500"
                />
                Hybrid Felhős Fallback engedélyezése (extrém nehéz kérésnél vagy ha az otthoni gép épp alszik)
              </label>

              {cloudFallback && (
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Felhős OpenAI-kompatibilis API URL
                    </label>
                    <input
                      value={cloudUrl}
                      onChange={(e) => setCloudUrl(e.target.value)}
                      className="input-dark font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Felhős API-kulcs
                    </label>
                    <input
                      type="password"
                      value={cloudKey}
                      onChange={(e) => setCloudKey(e.target.value)}
                      placeholder={
                        routing?.has_cloud_fallback_key
                          ? "•••••••• (elmentve)"
                          : "sk-..."
                      }
                      className="input-dark font-mono text-xs"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingRouting}
                className="btn-secondary text-xs"
              >
                <Save className="h-3.5 w-3.5 text-cyan-400" />
                {savingRouting ? "Mentés..." : "Router szabályok mentése"}
              </button>
            </div>
          </form>
        </div>

        {/* Models catalog */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-cyan-400" />
              <h2 className="text-sm font-semibold text-white">
                Elérhető AI modellek ({models.length})
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-400">
              Alapértelmezett:{" "}
              <span className="text-indigo-300">
                {settings?.default_model}
              </span>
            </span>
          </div>

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="glass-panel h-40 animate-pulse bg-surface-900/50"
                />
              ))}
            </div>
          ) : models.length === 0 ? (
            <div className="glass-panel p-8 text-center text-sm text-slate-400">
              Nem található elérhető modell a megadott szerveren. Ellenőrizd a szerver URL-t és futtasd a kapcsolat tesztet!
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {models.map((m) => (
                <div
                  key={m.id}
                  className={`glass-panel flex flex-col justify-between p-5 transition ${
                    m.is_default
                      ? "border-indigo-500/50 bg-indigo-500/[0.06]"
                      : "hover:border-white/20"
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          {m.name}
                        </h3>
                        <p className="mt-0.5 font-mono text-[11px] text-cyan-300">
                          {m.id}
                        </p>
                      </div>
                      <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 font-mono text-[10px] uppercase text-slate-300">
                        {m.category}
                      </span>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-slate-400">
                      {m.description}
                    </p>
                  </div>

                  <div className="mt-4 space-y-3 border-t border-white/[0.08] pt-3.5">
                    <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
                      <span>Méret: {m.parameter_size}</span>
                      <span>
                        Context: {Math.round(m.context_length / 1024)}k
                      </span>
                      <span>{m.quantization}</span>
                    </div>

                    {m.is_default ? (
                      <div className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-xs font-medium text-indigo-200">
                        <Star className="h-3.5 w-3.5 fill-indigo-400 text-indigo-400" />
                        Alapértelmezett modell
                      </div>
                    ) : (
                      <button
                        onClick={() => handleSetDefault(m.id)}
                        className="btn-secondary h-9 w-full py-0 text-xs"
                      >
                        Beállítás alapértelmezettnek
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
