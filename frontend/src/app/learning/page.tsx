"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Flame,
  GraduationCap,
  Layers,
  Lightbulb,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Target,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { triggerCelebration } from "@/components/CelebrationBurst";
import { GBrainAvatar } from "@/components/GBrainAvatar";
import { MarkdownContent } from "@/components/MarkdownContent";
import { showToast } from "@/components/ToastProvider";
import { api } from "@/lib/api";
import type {
  DailyChallengeItem,
  DailyHabitItem,
  FlashcardItem,
  LearningGoal,
  LearningSummary,
} from "@/lib/types";

type LearningTab = "daily" | "flashcards" | "roadmaps";

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function LearningPage() {
  const [tab, setTab] = useState<LearningTab>("daily");
  const [summary, setSummary] = useState<LearningSummary | null>(null);
  const [goals, setGoals] = useState<LearningGoal[]>([]);
  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [habits, setHabits] = useState<DailyHabitItem[]>([]);
  const [challenge, setChallenge] = useState<DailyChallengeItem | null>(null);
  const [loading, setLoading] = useState(true);

  // Challenge state
  const [answerText, setAnswerText] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Flashcard study state
  const [flipped, setFlipped] = useState(false);
  const [showCardModal, setShowCardModal] = useState(false);
  const [cardTopic, setCardTopic] = useState("FastAPI");
  const [cardFront, setCardFront] = useState("");
  const [cardBack, setCardBack] = useState("");

  // Goal modal state
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalDesc, setGoalDesc] = useState("");
  const [goalMilestones, setGoalMilestones] = useState(
    "Alapok elsajátítása\nElső gyakorlati projekt\nÉles telepítés és tesztelés"
  );

  // Habit quick add
  const [newHabitTitle, setNewHabitTitle] = useState("");
  const [newHabitTarget, setNewHabitTarget] = useState("Napi 20 perc");

  // Pomodoro Focus Timer (25m focus / 5m break)
  const [pomoMode, setPomoMode] = useState<"focus" | "break">("focus");
  const [pomoSeconds, setPomoSeconds] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [sum, gList, cList, hList, ch] = await Promise.all([
        api.getLearningSummary(),
        api.listLearningGoals(),
        api.listFlashcards(),
        api.listHabits(),
        api.getTodayChallenge(),
      ]);
      setSummary(sum);
      setGoals(gList);
      setCards(cList);
      setHabits(hList);
      setChallenge(ch);
      if (ch.user_answer) {
        setAnswerText(ch.user_answer);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!pomoRunning) return;
    const timer = setInterval(() => {
      setPomoSeconds((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [pomoRunning]);

  const switchPomoMode = (mode: "focus" | "break") => {
    setPomoRunning(false);
    setPomoMode(mode);
    setPomoSeconds(mode === "focus" ? 25 * 60 : 5 * 60);
  };

  const refreshSummary = async () => {
    const sum = await api.getLearningSummary();
    setSummary(sum);
  };

  const handleSubmitChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge || !answerText.trim()) return;
    setSubmitting(true);
    try {
      const updated = await api.submitChallengeAnswer(
        challenge.id,
        answerText.trim()
      );
      setChallenge(updated);
      await refreshSummary();
      if ((updated.score ?? 0) >= 80) {
        triggerCelebration();
        showToast(`Kiváló megoldás: ${updated.score}/100 pont! 🎉`, {
          description: "Mentor-GBrain büszke rád!",
        });
      } else {
        showToast(`Kiértékelés kész: ${updated.score ?? 0}/100 pont`, {
          kind: "info",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextChallenge = async () => {
    const next = await api.generateNewChallenge();
    setChallenge(next);
    setAnswerText("");
    setShowHint(false);
  };

  const handleToggleHabit = async (habit: DailyHabitItem) => {
    const updated = await api.toggleHabitToday(habit.id);
    const nextList = habits.map((h) => (h.id === habit.id ? updated : h));
    setHabits(nextList);
    await refreshSummary();
    if (updated.completed_today) {
      const allDone = nextList.length > 0 && nextList.every((h) => h.completed_today);
      if (allDone) {
        triggerCelebration();
        showToast("Minden napi szokásod kész ma! 🔥", {
          description: "Szuper fókusz, tartsd meg a sorozatot!",
        });
      } else {
        showToast(`Pipálva: ${updated.title}`, { kind: "success" });
      }
    }
  };

  const handleCreateHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitTitle.trim()) return;
    const created = await api.createHabit({
      title: newHabitTitle.trim(),
      target_label: newHabitTarget.trim() || "Napi 20 perc",
    });
    setHabits((prev) => [...prev, created]);
    setNewHabitTitle("");
    await refreshSummary();
  };

  const handleDeleteHabit = async (id: number) => {
    await api.deleteHabit(id);
    setHabits((prev) => prev.filter((h) => h.id !== id));
    await refreshSummary();
  };

  const handleToggleMilestone = async (goal: LearningGoal, milestoneId: string) => {
    const updatedMilestones = goal.milestones.map((m) =>
      m.id === milestoneId ? { ...m, done: !m.done } : m
    );
    const updated = await api.updateLearningGoal(goal.id, {
      milestones: updatedMilestones,
    });
    setGoals((prev) => prev.map((g) => (g.id === goal.id ? updated : g)));
    await refreshSummary();
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    const ms = goalMilestones
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const created = await api.createLearningGoal({
      title: goalTitle.trim(),
      description: goalDesc.trim(),
      milestones: ms,
    });
    setGoals((prev) => [...prev, created]);
    setShowGoalModal(false);
    setGoalTitle("");
    setGoalDesc("");
    await refreshSummary();
  };

  const handleDeleteGoal = async (id: number) => {
    await api.deleteLearningGoal(id);
    setGoals((prev) => prev.filter((g) => g.id !== id));
    await refreshSummary();
  };

  const dueCards = cards.filter((c) => c.is_due);
  const currentCard = dueCards[0] ?? null;

  const handleReviewCard = async (rating: "hard" | "good" | "easy") => {
    if (!currentCard) return;
    const updated = await api.reviewFlashcard(currentCard.id, rating);
    const nextCards = cards.map((c) => (c.id === currentCard.id ? updated : c));
    setCards(nextCards);
    setFlipped(false);
    await refreshSummary();
    const remainingDue = nextCards.filter((c) => c.is_due).length;
    if (remainingDue === 0) {
      triggerCelebration();
      showToast("Minden esedékes kártya átnézve! 🎓");
    } else {
      showToast(
        rating === "easy"
          ? "Szuper! Hosszabb ismétlési időre téve."
          : rating === "good"
          ? `Következő szint: Leitner Box ${updated.box}`
          : "Holnap újra átnézzük!",
        { kind: "info" }
      );
    }
  };

  const handleCreateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardFront.trim() || !cardBack.trim()) return;
    const created = await api.createFlashcard({
      topic: cardTopic.trim() || "Általános",
      front: cardFront.trim(),
      back: cardBack.trim(),
    });
    setCards((prev) => [created, ...prev]);
    setShowCardModal(false);
    setCardFront("");
    setCardBack("");
    await refreshSummary();
  };

  const handleDeleteCard = async (id: number) => {
    await api.deleteFlashcard(id);
    setCards((prev) => prev.filter((c) => c.id !== id));
    await refreshSummary();
  };

  return (
    <AppShell
      title="Tanulás & Fejlődés"
      subtitle="Mentor-GBrain: napi kihívás, Spaced Repetition kártyák, útvonalak és fókusz"
      actions={
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCardModal(true)}
            className="btn-secondary text-xs"
          >
            <Plus className="h-4 w-4 text-rose-400" />
            <span className="hidden sm:inline">Új kártya</span>
          </button>
          <button
            onClick={() => setShowGoalModal(true)}
            className="btn-primary text-xs"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Új útvonal</span>
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Mentor-GBrain Rose Hero + KPI strip */}
        <div className="glass-panel border-rose-500/35 bg-gradient-to-r from-rose-500/15 via-surface-900/90 to-orange-500/10 p-5">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="flex items-center gap-4">
              <GBrainAvatar
                size="md"
                theme="rose"
                mood={submitting || pomoRunning ? "thinking" : "idle"}
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-white">
                    Mentor-GBrain — Személyi Fejlődési Coach
                  </h2>
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[10px] text-rose-200">
                    <Flame className="h-3 w-3 text-orange-400" />
                    {summary?.best_streak ?? 0} NAPOS STREAK
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  Napi 5 perc fókuszált tanulás többet ér, mint havi 1 maraton. Oldd meg a mai kihívást, pörgesd át az esedékes kártyákat, és pipáld ki a szokásaidat!
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 shrink-0">
              <div className="rounded-xl border border-white/10 bg-surface-950/70 px-3 py-2 text-center">
                <p className="font-mono text-base font-bold text-rose-300">
                  {summary?.due_flashcards ?? 0}
                </p>
                <p className="text-[10px] text-slate-400">Esedékes kártya</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-surface-950/70 px-3 py-2 text-center">
                <p className="font-mono text-base font-bold text-emerald-300">
                  {summary?.habits_done_today ?? 0}/{summary?.total_habits ?? 0}
                </p>
                <p className="text-[10px] text-slate-400">Szokás ma</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-surface-950/70 px-3 py-2 text-center">
                <p className="font-mono text-base font-bold text-cyan-300">
                  {summary?.avg_goal_progress ?? 0}%
                </p>
                <p className="text-[10px] text-slate-400">Útvonal átlag</p>
              </div>
            </div>
          </div>

          {/* Section Tabs */}
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-4">
            {[
              { id: "daily" as const, label: "Napi Kihívás, Szokások & Pomodoro", icon: Flame },
              {
                id: "flashcards" as const,
                label: `Spaced Repetition Kártyák (${dueCards.length} esedékes)`,
                icon: Layers,
              },
              {
                id: "roadmaps" as const,
                label: `Tanulási Útvonalak (${goals.length})`,
                icon: Target,
              },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                    tab === t.id
                      ? "border border-rose-500/40 bg-rose-500/20 text-white"
                      : "border border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <div className="glass-panel h-64 animate-pulse bg-surface-900/50" />
        ) : tab === "daily" ? (
          <div className="grid gap-6 xl:grid-cols-3">
            {/* Daily Micro-Challenge (2 cols) */}
            <div className="glass-panel p-6 xl:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-rose-400" />
                  <h3 className="text-sm font-semibold text-white">
                    Napi 5 perces Micro-Kihívás
                  </h3>
                  {challenge && (
                    <span className="rounded-full border border-rose-500/30 bg-rose-500/15 px-2.5 py-0.5 font-mono text-[10px] text-rose-200">
                      {challenge.topic}
                    </span>
                  )}
                </div>
                <button
                  onClick={handleNextChallenge}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Új kérdés
                </button>
              </div>

              {challenge && (
                <div className="mt-4 space-y-4">
                  <div className="rounded-xl border border-white/[0.08] bg-surface-950/75 p-4 text-sm leading-relaxed text-slate-100">
                    <MarkdownContent content={challenge.question} />
                  </div>

                  {challenge.hint && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowHint((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs text-amber-300 hover:text-amber-200"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        {showHint ? "Segítség elrejtése" : "Segítség mutatása"}
                      </button>
                      {showHint && (
                        <p className="mt-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                          {challenge.hint}
                        </p>
                      )}
                    </div>
                  )}

                  <form onSubmit={handleSubmitChallenge} className="space-y-3">
                    <textarea
                      rows={4}
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                      placeholder="Írd le saját szavaiddal a megoldást..."
                      className="input-dark h-auto py-2.5"
                    />
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-500">
                        Mentor-GBrain kiértékeli a válaszodat és megmutatja a mintamegoldást.
                      </span>
                      <button
                        type="submit"
                        disabled={submitting || !answerText.trim()}
                        className="btn-primary text-xs"
                      >
                        <GraduationCap className="h-4 w-4" />
                        {submitting ? "Kiértékelés..." : "Válasz beküldése"}
                      </button>
                    </div>
                  </form>

                  {challenge.ai_feedback && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-4 animate-page-in">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                          <CheckCircle2 className="h-4 w-4" />
                          Mentor-GBrain visszajelzés
                        </span>
                        {challenge.score !== null && (
                          <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-xs font-bold text-emerald-200">
                            {challenge.score} / 100 pont
                          </span>
                        )}
                      </div>
                      <MarkdownContent content={challenge.ai_feedback} />
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Column: Pomodoro Focus Timer + Daily Habits */}
            <div className="space-y-5">
              {/* Pomodoro Timer */}
              <div className="glass-panel p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Timer className="h-4 w-4 text-cyan-400" />
                    <h3 className="text-sm font-semibold text-white">
                      Pomodoro Fókusz
                    </h3>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => switchPomoMode("focus")}
                      className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                        pomoMode === "focus"
                          ? "bg-indigo-500/25 text-indigo-200"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      25p Fókusz
                    </button>
                    <button
                      onClick={() => switchPomoMode("break")}
                      className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                        pomoMode === "break"
                          ? "bg-emerald-500/25 text-emerald-200"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      5p Szünet
                    </button>
                  </div>
                </div>

                <div className="my-4 text-center">
                  <p className="font-mono text-4xl font-bold tracking-wider text-white">
                    {formatTimer(pomoSeconds)}
                  </p>
                </div>

                <div className="flex items-center justify-center gap-2">
                  <button
                    onClick={() => setPomoRunning((r) => !r)}
                    className="btn-primary px-5 py-2 text-xs"
                  >
                    {pomoRunning ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        Szünet
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        Indítás
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => switchPomoMode(pomoMode)}
                    className="btn-secondary px-3 py-2 text-xs"
                    title="Visszaállítás"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Daily Habits */}
              <div className="glass-panel p-5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">
                    Napi Szokások
                  </h3>
                  <span className="font-mono text-xs text-emerald-300">
                    {habits.filter((h) => h.completed_today).length}/{habits.length}
                  </span>
                </div>

                <div className="mt-3 space-y-2">
                  {habits.map((h) => (
                    <div
                      key={h.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition ${
                        h.completed_today
                          ? "border-emerald-500/35 bg-emerald-500/10"
                          : "border-white/[0.07] bg-surface-950/60 hover:border-white/15"
                      }`}
                    >
                      <button
                        onClick={() => handleToggleHabit(h)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            h.completed_today
                              ? "border-emerald-400 bg-emerald-400 text-surface-950"
                              : "border-white/20"
                          }`}
                        >
                          {h.completed_today && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <div className="min-w-0">
                          <p
                            className={`truncate text-xs font-medium ${
                              h.completed_today
                                ? "text-emerald-200 line-through"
                                : "text-slate-200"
                            }`}
                          >
                            {h.title}
                          </p>
                          <p className="font-mono text-[10px] text-slate-500">
                            {h.target_label} · 🔥 {h.streak_days} nap
                          </p>
                        </div>
                      </button>
                      <button
                        onClick={() => handleDeleteHabit(h.id)}
                        className="rounded p-1 text-slate-600 hover:text-red-300"
                        title="Törlés"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleCreateHabit} className="mt-3 flex gap-2">
                  <input
                    value={newHabitTitle}
                    onChange={(e) => setNewHabitTitle(e.target.value)}
                    placeholder="Új napi szokás..."
                    className="input-dark h-9 flex-1 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={!newHabitTitle.trim()}
                    className="btn-secondary h-9 px-3 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            </div>
          </div>
        ) : tab === "flashcards" ? (
          <div className="grid gap-6 xl:grid-cols-3">
            {/* Active Study Deck */}
            <div className="glass-panel p-6 xl:col-span-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Aktív ismétlés (Spaced Repetition)
                </h3>
                <span className="font-mono text-xs text-rose-300">
                  {dueCards.length} esedékes kártya
                </span>
              </div>

              {!currentCard ? (
                <div className="my-10 text-center">
                  <CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-emerald-400" />
                  <p className="text-sm font-semibold text-white">
                    Minden mára esedékes kártyát átnéztél!
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Adj hozzá új kártyát, vagy generálj automatikusan a Tudásbázis dokumentumaidból!
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-5">
                  {/* True 3D Flip Card */}
                  <div
                    onClick={() => setFlipped((f) => !f)}
                    className="perspective-1200 cursor-pointer select-none"
                  >
                    <div
                      className={`preserve-3d relative min-h-[240px] w-full transition-transform duration-500 ease-out ${
                        flipped ? "rotate-y-180" : ""
                      }`}
                    >
                      {/* Front Face */}
                      <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-2xl border border-indigo-500/35 bg-gradient-to-br from-surface-950 via-surface-900 to-indigo-950/35 p-7 text-center shadow-xl shadow-black/30 hover:border-indigo-400/60">
                        <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
                          <span className="rounded-md bg-white/[0.06] px-2.5 py-0.5 text-cyan-300">
                            {currentCard.topic}
                          </span>
                          <span>Leitner Box {currentCard.box}/5 · KÉRDÉS</span>
                        </div>
                        <p className="my-4 text-base font-medium leading-relaxed text-white">
                          {currentCard.front}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Kattints a kártyára a 3D átfordításhoz ↻
                        </p>
                      </div>

                      {/* Back Face */}
                      <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-2xl border border-emerald-500/40 bg-gradient-to-br from-surface-950 via-surface-900 to-emerald-950/30 p-7 text-center shadow-xl shadow-black/30">
                        <div className="flex items-center justify-between font-mono text-[11px] text-slate-400">
                          <span className="rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-emerald-300">
                            {currentCard.topic}
                          </span>
                          <span className="text-emerald-300">VÁLASZ</span>
                        </div>
                        <p className="my-4 text-sm font-medium leading-relaxed text-slate-100">
                          {currentCard.back}
                        </p>
                        <p className="text-[11px] text-emerald-300/80">
                          Értékeld alább, mennyire ment könnyen!
                        </p>
                      </div>
                    </div>
                  </div>

                  {!flipped ? (
                    <button
                      onClick={() => setFlipped(true)}
                      className="btn-primary w-full"
                    >
                      Válasz megmutatása
                    </button>
                  ) : (
                    <div className="grid grid-cols-3 gap-3">
                      <button
                        onClick={() => handleReviewCard("hard")}
                        className="rounded-xl border border-red-500/35 bg-red-500/15 py-2.5 text-xs font-medium text-red-200 hover:bg-red-500/25 transition"
                      >
                        Nehéz (holnap újra)
                      </button>
                      <button
                        onClick={() => handleReviewCard("good")}
                        className="rounded-xl border border-indigo-500/40 bg-indigo-500/20 py-2.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/30 transition"
                      >
                        Jó (következő doboz)
                      </button>
                      <button
                        onClick={() => handleReviewCard("easy")}
                        className="rounded-xl border border-emerald-500/40 bg-emerald-500/20 py-2.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30 transition"
                      >
                        Könnyű (hosszabb táv)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* All Cards List */}
            <div className="glass-panel p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Összes kártya ({cards.length})
                </h3>
                <button
                  onClick={() => setShowCardModal(true)}
                  className="text-xs font-medium text-rose-300 hover:text-rose-200"
                >
                  + Új
                </button>
              </div>
              <div className="mt-3 max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {cards.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-white/[0.07] bg-surface-950/70 p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                        <span className="max-w-[130px] truncate text-cyan-300">
                          {c.topic}
                        </span>
                        <span className="shrink-0 text-slate-500">Box {c.box}</span>
                        {c.is_due && (
                          <span className="shrink-0 rounded bg-rose-500/20 px-1.5 text-rose-300">
                            esedékes
                          </span>
                        )}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-200">
                        {c.front}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteCard(c.id)}
                      className="rounded p-1 text-slate-600 hover:text-red-300"
                      title="Törlés"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Roadmaps Tab */
          <div className="grid gap-5 lg:grid-cols-2">
            {goals.map((goal) => (
              <div key={goal.id} className="glass-panel card-interactive p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      {goal.title}
                    </h3>
                    {goal.description && (
                      <p className="mt-1 text-xs text-slate-400">
                        {goal.description}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => handleDeleteGoal(goal.id)}
                    className="rounded-lg border border-white/10 p-1.5 text-slate-500 hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300 transition"
                    title="Útvonal törlése"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="text-slate-400">Haladás</span>
                    <span className="text-cyan-300">{goal.progress_percent}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-500 via-indigo-500 to-cyan-400 transition-all duration-300"
                      style={{ width: `${goal.progress_percent}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  {goal.milestones.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => handleToggleMilestone(goal, m.id)}
                      className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-xs transition ${
                        m.done
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                          : "border-white/[0.07] bg-surface-950/60 text-slate-300 hover:border-white/20"
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          m.done
                            ? "border-emerald-400 bg-emerald-400 text-surface-950"
                            : "border-white/20"
                        }`}
                      >
                        {m.done && <Check className="h-3 w-3" />}
                      </span>
                      <span className={m.done ? "line-through opacity-80" : ""}>
                        {m.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create Flashcard Modal */}
      {showCardModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md p-6 animate-page-in">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-semibold text-white">
                Új Spaced Repetition tanulókártya
              </h3>
              <button
                onClick={() => setShowCardModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCard} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs text-slate-300">Téma</label>
                <input
                  required
                  value={cardTopic}
                  onChange={(e) => setCardTopic(e.target.value)}
                  className="input-dark"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Kérdés (Előlap)
                </label>
                <textarea
                  required
                  rows={2}
                  value={cardFront}
                  onChange={(e) => setCardFront(e.target.value)}
                  className="input-dark h-auto py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Válasz (Hátlap)
                </label>
                <textarea
                  required
                  rows={3}
                  value={cardBack}
                  onChange={(e) => setCardBack(e.target.value)}
                  className="input-dark h-auto py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCardModal(false)}
                  className="btn-secondary"
                >
                  Mégse
                </button>
                <button type="submit" className="btn-primary">
                  Kártya mentése
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Goal Modal */}
      {showGoalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md p-6 animate-page-in">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <h3 className="text-base font-semibold text-white">
                Új tanulási útvonal
              </h3>
              <button
                onClick={() => setShowGoalModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateGoal} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Útvonal címe
                </label>
                <input
                  required
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="pl. Angol szakmai kommunikáció C1"
                  className="input-dark"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Rövid leírás
                </label>
                <input
                  value={goalDesc}
                  onChange={(e) => setGoalDesc(e.target.value)}
                  placeholder="Mi a fő célod vele?"
                  className="input-dark"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  Mérföldkövek (soronként egy)
                </label>
                <textarea
                  rows={4}
                  value={goalMilestones}
                  onChange={(e) => setGoalMilestones(e.target.value)}
                  className="input-dark h-auto py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGoalModal(false)}
                  className="btn-secondary"
                >
                  Mégse
                </button>
                <button type="submit" className="btn-primary">
                  Útvonal létrehozása
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
