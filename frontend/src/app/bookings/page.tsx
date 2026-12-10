"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Plus,
  Power,
  Radar,
  Scissors,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { GBrainAvatar } from "@/components/GBrainAvatar";
import { showToast } from "@/components/ToastProvider";
import { api } from "@/lib/api";
import type {
  BookingAppointment,
  BookingCheckResult,
  SlotWatcher,
} from "@/lib/types";

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("hu-HU", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getCountdownLabel(iso: string): { text: string; urgent: boolean } {
  const diffMs = new Date(iso).getTime() - Date.now();
  if (diffMs <= 0) return { text: "Elmúlt / Most", urgent: false };
  const hours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(hours / 24);
  if (hours < 2) {
    const mins = Math.max(1, Math.floor(diffMs / 60_000));
    return { text: `${mins} perc múlva!`, urgent: true };
  }
  if (hours < 24) {
    return { text: `${hours} óra múlva`, urgent: true };
  }
  const remHours = hours % 24;
  return {
    text: remHours > 0 ? `${days} nap ${remHours} óra múlva` : `${days} nap múlva`,
    urgent: days <= 1,
  };
}

function formatReminder(minutes: number): string {
  if (minutes >= 1440) {
    const days = Math.round(minutes / 1440);
    return `${days} nappal előtte`;
  }
  if (minutes >= 60) {
    return `${Math.round(minutes / 60)} órával előtte`;
  }
  return `${minutes} perccel előtte`;
}

export default function BookingsPage() {
  const [appointments, setAppointments] = useState<BookingAppointment[]>([]);
  const [watchers, setWatchers] = useState<SlotWatcher[]>([]);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<BookingCheckResult | null>(null);

  // New Appointment modal
  const [showApptModal, setShowApptModal] = useState(false);
  const [apptTitle, setApptTitle] = useState("");
  const [apptProvider, setApptProvider] = useState("");
  const [apptLocation, setApptLocation] = useState("");
  const [apptDateTime, setApptDateTime] = useState("");
  const [apptReminder, setApptReminder] = useState(1440);
  const [apptNotes, setApptNotes] = useState("");

  // New Watcher modal
  const [showWatcherModal, setShowWatcherModal] = useState(false);
  const [watcherName, setWatcherName] = useState("");
  const [watcherProvider, setWatcherProvider] = useState("");
  const [watcherUrl, setWatcherUrl] = useState("");
  const [watcherWindow, setWatcherWindow] = useState(
    "Hétköznap 16:30 után vagy szombat délelőtt"
  );
  const [watcherInterval, setWatcherInterval] = useState("30 percenként");

  const loadData = useCallback(async () => {
    try {
      const [appts, watchList] = await Promise.all([
        api.listAppointments(),
        api.listWatchers(),
      ]);
      setAppointments(appts);
      setWatchers(watchList);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCheckNow = async () => {
    setChecking(true);
    try {
      const res = await api.runBookingCheckNow();
      setCheckResult(res);
      await loadData();
      window.dispatchEvent(new Event("gbrain:inbox-updated"));
      showToast("Időpont-GBrain ellenőrzés kész!", {
        description: `${res.checked_watchers} figyelő · ${res.upcoming_appointments} közelgő foglalás`,
      });
    } finally {
      setChecking(false);
    }
  };

  const handleCreateAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptTitle.trim() || !apptProvider.trim() || !apptDateTime) return;
    const created = await api.createAppointment({
      title: apptTitle.trim(),
      provider_name: apptProvider.trim(),
      location: apptLocation.trim(),
      starts_at: new Date(apptDateTime).toISOString(),
      reminder_minutes_before: apptReminder,
      notes: apptNotes.trim(),
    });
    setAppointments((prev) =>
      [...prev, created].sort(
        (a, b) =>
          new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime()
      )
    );
    setShowApptModal(false);
    setApptTitle("");
    setApptProvider("");
    setApptLocation("");
    setApptDateTime("");
    setApptNotes("");
  };

  const handleMarkApptDone = async (appt: BookingAppointment) => {
    const nextStatus = appt.status === "completed" ? "confirmed" : "completed";
    const updated = await api.updateAppointment(appt.id, { status: nextStatus });
    setAppointments((prev) =>
      prev.map((a) => (a.id === appt.id ? updated : a))
    );
  };

  const handleDeleteAppt = async (id: number) => {
    await api.deleteAppointment(id);
    setAppointments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleCreateWatcher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!watcherName.trim() || !watcherProvider.trim()) return;
    const created = await api.createWatcher({
      name: watcherName.trim(),
      provider_name: watcherProvider.trim(),
      booking_url: watcherUrl.trim(),
      preferred_window: watcherWindow.trim(),
      check_interval_label: watcherInterval.trim(),
    });
    setWatchers((prev) => [created, ...prev]);
    setShowWatcherModal(false);
    setWatcherName("");
    setWatcherProvider("");
    setWatcherUrl("");
  };

  const handleToggleWatcher = async (w: SlotWatcher) => {
    const updated = await api.updateWatcher(w.id, { is_active: !w.is_active });
    setWatchers((prev) => prev.map((item) => (item.id === w.id ? updated : item)));
  };

  const handleDeleteWatcher = async (id: number) => {
    await api.deleteWatcher(id);
    setWatchers((prev) => prev.filter((item) => item.id !== id));
  };

  const activeWatchers = watchers.filter((w) => w.is_active).length;
  const upcomingCount = appointments.filter(
    (a) => a.status === "confirmed" && new Date(a.starts_at).getTime() > Date.now()
  ).length;

  return (
    <AppShell
      title="Időpontok & Foglalásfigyelő"
      subtitle="Időpont-GBrain: szabad helyek figyelése (pl. fodrász) és közelgő emlékeztetők"
      actions={
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowWatcherModal(true)}
            className="btn-secondary text-xs"
          >
            <Plus className="h-4 w-4 text-violet-400" />
            <span className="hidden sm:inline">Új figyelő</span>
          </button>
          <button
            onClick={() => setShowApptModal(true)}
            className="btn-primary text-xs"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Új időpont</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Időpont-GBrain Violet Hero */}
        <div className="glass-panel flex flex-col justify-between gap-4 border-violet-500/35 bg-gradient-to-r from-violet-500/15 via-surface-900/90 to-fuchsia-500/10 p-5 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <GBrainAvatar
              size="md"
              theme="violet"
              mood={checking ? "thinking" : "idle"}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-white">
                  Időpont-GBrain aktív
                </h2>
                <span className="rounded-full border border-violet-500/35 bg-violet-500/15 px-2.5 py-0.5 font-mono text-[10px] text-violet-200">
                  {activeWatchers} FIGYELŐ · {upcomingCount} KÖZELGŐ
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Add meg a fodrászod, orvosod vagy szervized foglalási oldalát és a kedvenc idősávodat. Amint talál szabad helyet vagy közeleg egy lefoglalt időpont, azonnal szól az{" "}
                <Link href="/inbox" className="text-violet-300 hover:underline">
                  Értesítések
                </Link>{" "}
                központban!
              </p>
            </div>
          </div>

          <button
            onClick={handleCheckNow}
            disabled={checking}
            className="btn-primary shrink-0 text-xs"
          >
            <Radar className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />
            {checking ? "Ellenőrzés..." : "Szabad helyek ellenőrzése"}
          </button>
        </div>

        {/* Live Check Banner */}
        {checkResult && (
          <div className="glass-panel flex flex-col justify-between gap-3 border-emerald-500/35 bg-emerald-500/[0.08] p-4 sm:flex-row sm:items-center animate-page-in">
            <div className="flex items-start gap-3 text-xs">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              <div>
                <p className="font-semibold text-emerald-200">
                  Időpont-GBrain ellenőrzés kész ({checkResult.checked_watchers}{" "}
                  figyelő, {checkResult.upcoming_appointments} közelgő foglalás)
                </p>
                <p className="mt-0.5 text-slate-300">{checkResult.summary}</p>
              </div>
            </div>
            <Link href="/inbox" className="btn-primary shrink-0 text-xs">
              Jóváhagyás az Inboxban
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}

        {/* Two Columns: Upcoming Bookings & Active Slot Watchers */}
        {loading ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="glass-panel h-64 animate-pulse bg-surface-900/50" />
            <div className="glass-panel h-64 animate-pulse bg-surface-900/50" />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Left: Booked Appointments */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-cyan-400" />
                  <h3 className="text-sm font-semibold text-white">
                    Foglalt időpontjaid ({appointments.length})
                  </h3>
                </div>
                <button
                  onClick={() => setShowApptModal(true)}
                  className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
                >
                  + Hozzáadás
                </button>
              </div>

              {appointments.length === 0 ? (
                <div className="glass-panel p-8 text-center text-xs text-slate-500">
                  Még nincs rögzített időpontod. Adj hozzá egyet, és az Időpont-GBrain időben emlékeztet!
                </div>
              ) : (
                <div className="space-y-3">
                  {appointments.map((appt) => {
                    const cd = getCountdownLabel(appt.starts_at);
                    const done = appt.status === "completed";
                    return (
                      <div
                        key={appt.id}
                        className={`glass-panel card-interactive p-4 ${
                          done ? "opacity-60" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-medium ${
                                  done
                                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                                    : cd.urgent
                                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/35"
                                    : "bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                                }`}
                              >
                                {done ? "Teljesítve" : cd.text}
                              </span>
                              <span className="font-mono text-[11px] text-slate-400">
                                {formatDateTime(appt.starts_at)}
                              </span>
                            </div>
                            <h4 className="mt-2 text-sm font-semibold text-white">
                              {appt.title}
                            </h4>
                            <p className="mt-0.5 text-xs text-indigo-300">
                              {appt.provider_name}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              onClick={() => handleMarkApptDone(appt)}
                              title={done ? "Visszaállítás" : "Teljesítve"}
                              className={`rounded-lg border p-1.5 transition ${
                                done
                                  ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                  : "border-white/10 text-slate-400 hover:bg-white/10 hover:text-white"
                              }`}
                            >
                              <CalendarCheck2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteAppt(appt.id)}
                              title="Törlés"
                              className="rounded-lg border border-white/10 p-1.5 text-slate-500 hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300 transition"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                          {appt.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-slate-500" />
                              {appt.location}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <Bell className="h-3 w-3 text-amber-400" />
                            Emlékeztető: {formatReminder(appt.reminder_minutes_before)}
                          </span>
                        </div>

                        {appt.notes && (
                          <p className="mt-2 text-xs text-slate-500">
                            {appt.notes}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Slot Watchers (e.g. Barber / Dentist) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Scissors className="h-4 w-4 text-violet-400" />
                  <h3 className="text-sm font-semibold text-white">
                    Szabad időpont figyelők ({watchers.length})
                  </h3>
                </div>
                <button
                  onClick={() => setShowWatcherModal(true)}
                  className="text-xs font-medium text-violet-400 hover:text-violet-300"
                >
                  + Új szolgáltató
                </button>
              </div>

              {watchers.length === 0 ? (
                <div className="glass-panel p-8 text-center text-xs text-slate-500">
                  Még nincs beállított figyelő. Add meg pl. a fodrászod foglalási oldalát!
                </div>
              ) : (
                <div className="space-y-3">
                  {watchers.map((w) => (
                    <div
                      key={w.id}
                      className={`glass-panel card-interactive p-4 ${
                        !w.is_active ? "opacity-60" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-semibold text-white">
                              {w.name}
                            </h4>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                w.is_active
                                  ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                                  : "border border-white/10 bg-white/[0.04] text-slate-400"
                              }`}
                            >
                              {w.is_active ? "Figyelés aktív" : "Szüneteltetve"}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-violet-300">
                            {w.provider_name}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            onClick={() => handleToggleWatcher(w)}
                            title={w.is_active ? "Szüneteltetés" : "Aktiválás"}
                            className={`rounded-lg border p-1.5 transition ${
                              w.is_active
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                                : "border-white/10 text-slate-500 hover:text-white"
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteWatcher(w.id)}
                            title="Törlés"
                            className="rounded-lg border border-white/10 p-1.5 text-slate-500 hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300 transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1.5 text-xs text-slate-400">
                        <p className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-slate-500" />
                          <span>
                            Preferált idősáv:{" "}
                            <strong className="text-slate-200">
                              {w.preferred_window}
                            </strong>
                          </span>
                        </p>
                        {w.booking_url && (
                          <p className="flex items-center gap-1.5 truncate font-mono text-[11px] text-cyan-300">
                            <ExternalLink className="h-3 w-3 shrink-0" />
                            <span className="truncate">{w.booking_url}</span>
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-[11px]">
                        <span className="font-mono text-slate-500">
                          Gyakoriság: {w.check_interval_label}
                        </span>
                        {w.last_found_slot && (
                          <span className="rounded-lg border border-violet-500/30 bg-violet-500/15 px-2 py-0.5 font-mono text-[11px] text-violet-200">
                            Találat: {w.last_found_slot}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* New Appointment Modal */}
      {showApptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md p-6 animate-page-in">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-semibold text-white">
                Új foglalt időpont rögzítése
              </h3>
              <button
                onClick={() => setShowApptModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAppointment} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Megnevezés
                </label>
                <input
                  required
                  value={apptTitle}
                  onChange={(e) => setApptTitle(e.target.value)}
                  placeholder="pl. Fodrász — Hajvágás"
                  className="input-dark"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Szolgáltató neve
                </label>
                <input
                  required
                  value={apptProvider}
                  onChange={(e) => setApptProvider(e.target.value)}
                  placeholder="pl. Kovács Barber Shop"
                  className="input-dark"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Időpont
                  </label>
                  <input
                    required
                    type="datetime-local"
                    value={apptDateTime}
                    onChange={(e) => setApptDateTime(e.target.value)}
                    className="input-dark font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    Emlékeztető
                  </label>
                  <select
                    value={apptReminder}
                    onChange={(e) => setApptReminder(Number(e.target.value))}
                    className="input-dark"
                  >
                    <option value={60}>1 órával előtte</option>
                    <option value={180}>3 órával előtte</option>
                    <option value={1440}>1 nappal előtte</option>
                    <option value={2880}>2 nappal előtte</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Helyszín (opcionális)
                </label>
                <input
                  value={apptLocation}
                  onChange={(e) => setApptLocation(e.target.value)}
                  placeholder="pl. Budapest, Fő utca 12."
                  className="input-dark"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Megjegyzés
                </label>
                <input
                  value={apptNotes}
                  onChange={(e) => setApptNotes(e.target.value)}
                  placeholder="Opcionális emlékeztető jegyzet"
                  className="input-dark"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowApptModal(false)}
                  className="btn-secondary"
                >
                  Mégse
                </button>
                <button type="submit" className="btn-primary">
                  Időpont mentése
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Watcher Modal */}
      {showWatcherModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md p-6 animate-page-in">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-semibold text-white">
                Új szabad időpont figyelő
              </h3>
              <button
                onClick={() => setShowWatcherModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateWatcher} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Figyelő elnevezése
                </label>
                <input
                  required
                  value={watcherName}
                  onChange={(e) => setWatcherName(e.target.value)}
                  placeholder="pl. Fodrászom szabad helyei"
                  className="input-dark"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Szolgáltató neve
                </label>
                <input
                  required
                  value={watcherProvider}
                  onChange={(e) => setWatcherProvider(e.target.value)}
                  placeholder="pl. Barber Shop / Fogászat / Autószerviz"
                  className="input-dark"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Foglalási oldal linkje (URL)
                </label>
                <input
                  value={watcherUrl}
                  onChange={(e) => setWatcherUrl(e.target.value)}
                  placeholder="https://salonic.hu/... vagy foglalási weboldal"
                  className="input-dark font-mono text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Mikor jó neked? (preferált idősáv)
                </label>
                <input
                  required
                  value={watcherWindow}
                  onChange={(e) => setWatcherWindow(e.target.value)}
                  className="input-dark"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Ellenőrzési gyakoriság
                </label>
                <select
                  value={watcherInterval}
                  onChange={(e) => setWatcherInterval(e.target.value)}
                  className="input-dark"
                >
                  <option value="15 percenként">15 percenként</option>
                  <option value="30 percenként">30 percenként</option>
                  <option value="Óránként">Óránként</option>
                  <option value="Naponta 08:00">Naponta 08:00</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowWatcherModal(false)}
                  className="btn-secondary"
                >
                  Mégse
                </button>
                <button type="submit" className="btn-primary">
                  Figyelő indítása
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
