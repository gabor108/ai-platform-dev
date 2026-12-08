"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Mail, ShieldCheck } from "lucide-react";
import { GBrainAvatar } from "@/components/GBrainAvatar";
import { api, setToken } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@aiplatform.local");
  const [password, setPassword] = useState("Admin1234!");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(email, password);
      setToken(res.access_token);
      router.replace("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Sikertelen bejelentkezés."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md animate-page-in">
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <GBrainAvatar size="lg" mood={loading ? "thinking" : "idle"} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            G-Brain
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Személyi AI asszisztens és privát fejlesztői API-központ
          </p>
        </div>

        <div className="glass-panel p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                E-mail cím
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@aiplatform.local"
                  className="input-dark pl-10"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Jelszó
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-dark pl-10"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3"
            >
              {loading ? "Bejelentkezés..." : "Belépés a vezérlőpultba"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.06] p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-medium text-indigo-300">
              <ShieldCheck className="h-4 w-4" />
              Fejlesztői alapértelmezett fiók
            </div>
            <p className="mt-1 font-mono text-[11px] text-slate-400">
              admin@aiplatform.local / Admin1234!
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Éles telepítés előtt cseréld le a <code className="text-slate-300">.env</code> fájlban.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
