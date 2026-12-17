"use client";

import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { addFocusXp, bestFocusXp, focusMultiplier, startFocusRun, type FocusLog } from "./focus";
import { addAttempt, fitAttempts, type Attempt } from "./attempts";
import type { Course } from "./catalog";
import { ACHIEVEMENTS, levelInfo, type AchievementDef } from "./gamification";
import { claimableXp, completedWeeks, weeklyState } from "./weekly";
import { claimableDailyXp, completedDays, dailyState, type DailyContent } from "./daily";
import { leagueWins, PODIUM_PRIZES, podiumId } from "./ranking";
import { keepFormerExamDates } from "./legacy";
import { mergeSync, totals, type Counter, type ExamDate, type Mark, type SyncData } from "./merge";
import { review, type Grade, type ItemState } from "./srs";
import type { CaseMarks, TextSpan } from "./textmarks";
import { addDays, dayKey, itemKey, randomId, weekKey } from "./utils";

export type ExamAnswer =
  | { kind: "mc"; selected: string[] }
  | { kind: "tf"; value: boolean | null }
  | { kind: "short"; text: string };

export type ShortGrade = {
  score: number;
  hit: string[];
  missed: string[];
  feedback: string;
  /** auto = Rechenaufgabe, Ergebnisse automatisch geprüft */
  source: "ai" | "self" | "auto";
};

export type ActiveExam = {
  subjectId: string;
  /** gesetzt = Kapiteltest, sonst Abschlusstest über alle Kapitel */
  lecture?: string;
  questionIds: string[];
  optionOrder: Record<string, string[]>;
  answers: Record<string, ExamAnswer>;
  flagged: string[];
  current: number;
  startedAt: number;
  minutes: number;
  /** gesetzt = feste Probeklausur (Punkte statt Anzahl richtiger Fragen) */
  paper?: string;
  points?: Record<string, number>;
  /** Frage-id → Zeitpunkt (ms) der letzten Änderung der Antwort, für die Fehleranalyse */
  answeredAt?: Record<string, number>;
  /** gesetzt = pausiert seit diesem Zeitpunkt (ms); die Uhr steht, bis es weitergeht */
  pausedAt?: number;
};

export type ExamRecord = {
  id: string;
  subjectId: string;
  lecture?: string;
  finishedAt: number;
  durationSec: number;
  questionIds: string[];
  optionOrder: Record<string, string[]>;
  answers: Record<string, ExamAnswer>;
  /** Frage-id → richtig? (Kurzantwort erst nach Bewertung) */
  results: Record<string, boolean | null>;
  /** Frage-id → Teilpunkte 0–1 */
  partial: Record<string, number>;
  shortGrades: Record<string, ShortGrade>;
  paper?: string;
  /** Frage-id → erreichbare Punkte (nur bei Probeklausuren) */
  points?: Record<string, number>;
  /** Zeitlimit in Minuten (fehlt bei älteren Tests) */
  minutes?: number;
  /** Frage-id → Sekunden seit Start, als die Antwort zuletzt geändert wurde (fehlt bei älteren Tests) */
  answeredSec?: Record<string, number>;
};

export type Streak = { current: number; best: number; lastDay: string | null };

type Data = {
  /** Kennung dieses Geräts (für die geräteübergreifende Synchronisation) */
  deviceId: string;
  /** XP und Aktivität je Gerät; xp/activity sind deren Summe */
  counters: Record<string, Counter>;
  dailyGoalAt: number;
  items: Record<string, ItemState>;
  cards: Record<string, ItemState>;
  xp: number;
  streak: Streak;
  activity: Record<string, number>;
  dailyGoal: number;
  bestCombo: number;
  achievements: Record<string, number>;
  exams: ExamRecord[];
  activeExam: ActiveExam | null;
  blitzBest: Record<string, number>;
  /** Lesezeichen für Fragen (q:…) und Karteikarten (c:…), siehe markKey */
  marks: Record<string, Mark>;
  /** Selbst eingetragene Klausurtermine je Fach; date "" = entfernt */
  examDates: Record<string, ExamDate>;
  /** Fokus-Stunde je Woche (doppelte XP), siehe focus.ts */
  focus: FocusLog;
  /** Wochen-Challenge: Woche → abgeholte Aufgaben (inkl. "all" für den Wochenbonus), siehe weekly.ts */
  weekly: Record<string, string[]>;
  /** Tageschallenge: Tag → abgeholte Aufgaben (inkl. "all" für den Tagesbonus), siehe daily.ts */
  daily: Record<string, string[]>;
  /** Textmarker in Fallbeschreibungen je Fall (Schlüssel: itemKey(Fach, Fall-id)), siehe textmarks.ts */
  caseMarks: Record<string, CaseMarks>;
  /** Versuchs-Log beim Üben (Klausuren stehen vollständig in exams), siehe attempts.ts */
  attempts: Attempt[];
  /** Gewähltes Semester, siehe catalog.ts; null = noch nicht gewählt */
  course: Course | null;
};

/** Details eines Versuchs fürs Versuchs-Log (Fach, Frage, Zeitpunkt und Ergebnis ergänzt answer()). */
export type AttemptDetail = Omit<Attempt, "id" | "s" | "q" | "at" | "ok">;

/** xp: tatsächlich gutgeschriebene XP (in der Fokus-Stunde verdoppelt); boosted: Fokus-Bonus war aktiv */
export type AnswerEvent = {
  xp: number;
  levelUp: number | null;
  achievements: AchievementDef[];
  goalReached: boolean;
  boosted?: boolean;
};

type Actions = {
  answer(input: {
    subjectId: string;
    itemId: string;
    correct: boolean;
    xp: number;
    combo?: number;
    /** false: zählt für XP/Aktivität, verändert aber nicht die Spaced-Repetition-Box. */
    srs?: boolean;
    /** gesetzt = Versuch kommt ins Versuchs-Log (Fehleranalyse) */
    detail?: AttemptDetail;
  }): AnswerEvent;
  /** grade: Bewertung wie in Anki (Standard: gewusst = gut, nicht gewusst = nochmal) */
  reviewCard(input: { subjectId: string; cardId: string; known: boolean; xp: number; grade?: Grade }): AnswerEvent;
  bonusXp(xp: number): AnswerEvent;
  startExam(exam: ActiveExam): void;
  updateExam(patch: Partial<ActiveExam>): void;
  /** Hält die Uhr der laufenden Klausur an bzw. lässt sie weiterlaufen (die Pause zählt nicht zur Bearbeitungszeit). */
  pauseExam(): void;
  resumeExam(): void;
  /** Rechnet aktiv in der App verbrachte Sekunden diesem Gerät und Tag zu (siehe usage.ts). */
  addUsage(sec: number, now?: number): void;
  setExamAnswer(questionId: string, answer: ExamAnswer): void;
  finishExam(record: ExamRecord): void;
  updateExamRecord(id: string, patch: Partial<ExamRecord>): void;
  discardExam(): void;
  setBlitzBest(subjectId: string, score: number): void;
  /** Schaltet Achievements frei, die nicht aus dem Lernstand folgen (Rangliste, Enten im Spaßmodus); gibt die neu freigeschalteten zurück. */
  unlockAchievements(ids: string[]): AchievementDef[];
  setDailyGoal(goal: number): void;
  toggleMark(key: string): void;
  /** Speichert die Textmarker eines Falls (Schlüssel: itemKey(Fach, Fall-id)); [] entfernt alle. */
  setCaseMarks(key: string, spans: TextSpan[]): void;
  /** Eigener Klausurtermin (JJJJ-MM-TT); "" entfernt ihn. */
  setExamDate(subjectId: string, date: string): void;
  /** Wählt das Semester, dessen Fächer die Startseite zeigt. */
  setCourse(school: string, semester: string): void;
  /** Startet die Fokus-Stunde dieser Woche; false, wenn sie schon genutzt wurde. */
  startFocus(): boolean;
  /** Holt die Bonus-XP einer erledigten Wochenaufgabe (oder den Wochenbonus "all") ab; null = nichts abzuholen. */
  claimWeekly(id: string): AnswerEvent | null;
  /** Holt die Bonus-XP einer erledigten Tagesaufgabe (oder den Tagesbonus "all") ab; null = nichts abzuholen. */
  claimDaily(id: string, content: DailyContent): AnswerEvent | null;
  /** Holt die Prämie der Wochenliga der Vorwoche ab (Platz 1–3); null, wenn schon abgeholt oder ungültig. */
  claimPodium(week: string, place: number, prize: number): AnswerEvent | null;
  /** Übernimmt einen zusammengeführten Stand aus der Synchronisation. */
  applySync(data: SyncData<ExamRecord>): void;
  importData(data: unknown): boolean;
  reset(): void;
};

export type AppState = Data & Actions;

const initial: Data = {
  deviceId: "",
  counters: {},
  dailyGoalAt: 0,
  items: {},
  cards: {},
  xp: 0,
  streak: { current: 0, best: 0, lastDay: null },
  activity: {},
  dailyGoal: 30,
  bestCombo: 0,
  achievements: {},
  exams: [],
  activeExam: null,
  blitzBest: {},
  marks: {},
  examDates: {},
  focus: {},
  weekly: {},
  daily: {},
  caseMarks: {},
  attempts: [],
  course: null,
};

function nextStreak(streak: Streak, now: number): Streak {
  const today = dayKey(now);
  if (streak.lastDay === today) return streak;
  const current = streak.lastDay === dayKey(addDays(now, -1)) ? streak.current + 1 : 1;
  return { current, best: Math.max(streak.best, current), lastDay: today };
}

/** Aktuelle Streak für die Anzeige: verfällt, wenn gestern und heute nichts gelernt wurde. */
export function visibleStreak(streak: Streak, now: number): number {
  if (!streak.lastDay) return 0;
  const alive = streak.lastDay === dayKey(now) || streak.lastDay === dayKey(addDays(now, -1));
  return alive ? streak.current : 0;
}

type AchievementInput = Pick<Data, "activity" | "cards" | "items" | "bestCombo" | "dailyGoal" | "streak" | "exams" | "blitzBest" | "xp"> &
  Partial<Pick<Data, "achievements" | "focus" | "weekly" | "daily">>;

/** Achievements, die die Rangliste freischaltet (nicht aus dem eigenen Lernstand berechenbar). */
export const BOARD_ACHIEVEMENTS = ["rank-overtake", "rank-podium", "rank-week-podium", "rank-day-1"] as const;

/** Aktueller Stand je Achievement, vergleichbar mit dessen target. */
export function achievementProgress(d: AchievementInput, now: number): Record<string, number> {
  const best = (exams: ExamRecord[]) => Math.floor(exams.reduce((b, e) => Math.max(b, examScore(e).score), 0) * 100 + 1e-9);
  return {
    "first-answer": Object.values(d.activity).reduce((a, b) => a + b, 0),
    "combo-5": d.bestCombo,
    "combo-10": d.bestCombo,
    "daily-goal": (d.activity[dayKey(now)] ?? 0) >= d.dailyGoal ? 1 : 0,
    "streak-3": d.streak.best,
    "streak-7": d.streak.best,
    "cards-50": Object.values(d.cards).reduce((a, c) => a + c.correct, 0),
    "mastered-25": Object.values(d.items).filter((i) => i.box >= 4).length,
    "exam-1": d.exams.filter((e) => !e.lecture).length,
    "exam-80": best(d.exams.filter((e) => !e.lecture)),
    "chapter-test": best(d.exams.filter((e) => e.lecture)),
    "blitz-15": Math.max(0, ...Object.values(d.blitzBest)),
    "level-5": levelInfo(d.xp).level,
    "focus-200": bestFocusXp(d.focus),
    "focus-3": Object.keys(d.focus ?? {}).length,
    "streak-14": d.streak.best,
    "streak-30": d.streak.best,
    "combo-20": d.bestCombo,
    "answers-500": Object.values(d.activity).reduce((a, b) => a + b, 0),
    "answers-2000": Object.values(d.activity).reduce((a, b) => a + b, 0),
    "goal-days-10": Object.values(d.activity).filter((n) => n >= d.dailyGoal).length,
    "cards-200": Object.values(d.cards).reduce((a, c) => a + c.correct, 0),
    "mastered-100": Object.values(d.items).filter((i) => i.box >= 4).length,
    "blitz-25": Math.max(0, ...Object.values(d.blitzBest)),
    "exam-5": d.exams.filter((e) => !e.lecture).length,
    "exam-90": best(d.exams.filter((e) => !e.lecture)),
    "chapter-tests-10": d.exams.filter((e) => e.lecture).length,
    "level-10": levelInfo(d.xp).level,
    "level-15": levelInfo(d.xp).level,
    "weekly-1": completedWeeks(d.weekly),
    "weekly-4": completedWeeks(d.weekly),
    "daily-1": completedDays(d.daily),
    "daily-7": completedDays(d.daily),
    "daily-30": completedDays(d.daily),
    "league-win": leagueWins(d.weekly),
    "league-win-3": leagueWins(d.weekly),
    ...Object.fromEntries(BOARD_ACHIEVEMENTS.map((id) => [id, d.achievements?.[id] ? 1 : 0])),
  };
}

function unlocked(d: Data, now: number): string[] {
  const p = achievementProgress(d, now);
  return ACHIEVEMENTS.filter((a) => (p[a.id] ?? 0) >= a.target && !d.achievements[a.id]).map((a) => a.id);
}

/** Stellt sicher, dass es eine Geräte-id gibt und XP/Aktivität in den Gerätezählern stecken. */
export function withDevice(d: Data): Data {
  const deviceId = d.deviceId || randomId(12);
  const counters = { ...(d.counters ?? {}) };
  const counted = totals(counters);
  if (counted.xp !== d.xp || Object.keys(counted.activity).length !== Object.keys(d.activity ?? {}).length) {
    // Altbestand (vor der Synchronisation) oder Import: Differenz diesem Gerät zuschreiben
    const own = counters[deviceId] ?? { xp: 0, activity: {} };
    const activity = { ...own.activity };
    for (const [day, n] of Object.entries(d.activity ?? {})) {
      const missing = n - (counted.activity[day] ?? 0);
      if (missing > 0) activity[day] = (activity[day] ?? 0) + missing;
    }
    counters[deviceId] = { ...own, xp: own.xp + Math.max(0, d.xp - counted.xp), activity };
  }
  return { ...d, deviceId, counters, ...totals(counters) };
}

/** Der Teil des Zustands, der zwischen Geräten synchronisiert wird. */
export function syncSnapshot(s: Data): SyncData<ExamRecord> {
  return {
    deviceId: s.deviceId,
    counters: s.counters,
    xp: s.xp,
    activity: s.activity,
    items: s.items,
    cards: s.cards,
    streak: s.streak,
    dailyGoal: s.dailyGoal,
    dailyGoalAt: s.dailyGoalAt,
    bestCombo: s.bestCombo,
    achievements: s.achievements,
    exams: s.exams,
    blitzBest: s.blitzBest,
    marks: s.marks,
    examDates: s.examDates,
    focus: s.focus,
    weekly: s.weekly,
    daily: s.daily,
    caseMarks: s.caseMarks,
    attempts: s.attempts,
    ...(s.course ? { course: s.course } : {}),
  };
}

/** Obergrenze für den hochgeladenen Lernstand (Firestore erlaubt knapp 1 MB, cloud.ts bricht bei 900.000 ab). */
const SYNC_BUDGET = 850_000;

/** Stand zum Hochladen: das Versuchs-Log wird gekürzt (älteste zuerst), falls der Stand sonst zu groß würde. */
export function fitForUpload<E extends ExamRecord>(snap: SyncData<E>): SyncData<E> {
  const log = snap.attempts ?? [];
  const rest = JSON.stringify({ ...snap, attempts: [] }).length;
  const attempts = fitAttempts(log, rest, SYNC_BUDGET);
  return attempts.length === log.length ? snap : { ...snap, attempts };
}

export { mergeSync };

export type MarkKind = "q" | "c";

export function markKey(kind: MarkKind, subjectId: string, id: string): string {
  return `${kind}:${itemKey(subjectId, id)}`;
}

/** ids der markierten Fragen bzw. Karten eines Fachs */
export function markedIds(marks: Record<string, Mark>, kind: MarkKind, subjectId: string): Set<string> {
  const prefix = `${kind}:${itemKey(subjectId, "")}`;
  const out = new Set<string>();
  for (const [k, m] of Object.entries(marks)) if (m.on && k.startsWith(prefix)) out.add(k.slice(prefix.length));
  return out;
}

/** Anteil der Punkte einer Frage: Kurzantworten nach Bewertung anteilig, sonst ganz oder gar nicht. */
export function questionCredit(e: Pick<ExamRecord, "results" | "shortGrades">, id: string): number {
  const g = e.shortGrades?.[id];
  if (g) return g.score / 100;
  return e.results[id] ? 1 : 0;
}

export function examScore(
  e: Pick<ExamRecord, "questionIds" | "results" | "partial"> & Partial<Pick<ExamRecord, "points" | "shortGrades">>,
) {
  const total = e.questionIds.length || 1;
  const correct = e.questionIds.filter((id) => e.results[id]).length;
  const partial = e.questionIds.reduce((s, id) => s + (e.partial[id] ?? (e.results[id] ? 1 : 0)), 0);
  if (e.points) {
    const max = e.questionIds.reduce((s, id) => s + (e.points?.[id] ?? 0), 0) || 1;
    const earned = e.questionIds.reduce(
      (s, id) => s + (e.points?.[id] ?? 0) * questionCredit({ results: e.results, shortGrades: e.shortGrades ?? {} }, id),
      0,
    );
    return { correct, total, score: earned / max, partialScore: earned / max, earned, max };
  }
  return { correct, total, score: correct / total, partialScore: partial / total, earned: correct, max: total };
}

/** Klausur nach einer Pause: Start und Antwortzeitpunkte rücken um die Pausendauer nach, damit die Uhr dort weiterläuft. */
export function resumedExam(a: ActiveExam, now: number): ActiveExam {
  if (!a.pausedAt) return a;
  const shift = Math.max(0, now - a.pausedAt);
  const rest = { ...a };
  delete rest.pausedAt;
  return {
    ...rest,
    startedAt: a.startedAt + shift,
    ...(a.answeredAt ? { answeredAt: Object.fromEntries(Object.entries(a.answeredAt).map(([id, t]) => [id, t + shift])) } : {}),
  };
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      /** Gemeinsamer Abschluss jeder Aktivität: XP, Streak, Tagesziel, Achievements. */
      /** boost: false = Fokus-Stunde verdoppelt nicht (z. B. Bonus-XP der Wochen-Challenge) */
      function commit(patch: Partial<Data>, baseXp: number, activity: number, boost = true): AnswerEvent {
        const now = Date.now();
        const before = withDevice(get());
        const multiplier = boost ? focusMultiplier(before.focus, now) : 1;
        const xp = baseXp * multiplier;
        const focus = (boost ? addFocusXp(before.focus, now, xp) : before.focus) ?? {};
        const today = dayKey(now);
        const prevToday = before.activity[today] ?? 0;
        const own = before.counters[before.deviceId] ?? { xp: 0, activity: {} };
        const counters = {
          ...before.counters,
          [before.deviceId]: {
            ...own,
            xp: own.xp + xp,
            activity: activity > 0 ? { ...own.activity, [today]: (own.activity[today] ?? 0) + activity } : own.activity,
            xpDays: xp > 0 ? { ...own.xpDays, [today]: (own.xpDays?.[today] ?? 0) + xp } : own.xpDays,
          },
        };
        const next: Data = {
          ...before,
          ...patch,
          counters,
          ...totals(counters),
          streak: activity > 0 ? nextStreak(before.streak, now) : before.streak,
          focus,
        };
        const newIds = unlocked(next, now);
        const achievements = { ...next.achievements };
        for (const id of newIds) achievements[id] = now;
        set({
          ...patch,
          deviceId: next.deviceId,
          counters,
          xp: next.xp,
          streak: next.streak,
          activity: next.activity,
          achievements,
          focus,
        });

        const levelBefore = levelInfo(before.xp).level;
        const levelAfter = levelInfo(next.xp).level;
        return {
          xp,
          levelUp: levelAfter > levelBefore ? levelAfter : null,
          achievements: ACHIEVEMENTS.filter((a) => newIds.includes(a.id)),
          goalReached: prevToday < before.dailyGoal && prevToday + activity >= before.dailyGoal,
          boosted: multiplier > 1 && xp > 0,
        };
      }

      return {
        ...initial,

        answer({ subjectId, itemId, correct, xp, combo = 0, srs = true, detail }) {
          const s = get();
          const now = Date.now();
          const key = itemKey(subjectId, itemId);
          const patch: Partial<Data> = { bestCombo: Math.max(s.bestCombo, combo) };
          if (srs) patch.items = { ...s.items, [key]: review(s.items[key], correct, now) };
          if (detail) {
            patch.attempts = addAttempt(s.attempts, { id: randomId(6), s: subjectId, q: itemId, at: now, ok: correct, ...detail });
          }
          return commit(patch, xp, 1);
        },

        reviewCard({ subjectId, cardId, known, xp, grade }) {
          const s = get();
          const key = itemKey(subjectId, cardId);
          return commit({ cards: { ...s.cards, [key]: review(s.cards[key], known, Date.now(), grade) } }, xp, 1);
        },

        bonusXp(xp) {
          return commit({}, xp, 0);
        },

        startExam(exam) {
          set({ activeExam: exam });
        },
        updateExam(patch) {
          const a = get().activeExam;
          if (a) set({ activeExam: { ...a, ...patch } });
        },
        pauseExam() {
          const a = get().activeExam;
          if (a && !a.pausedAt) set({ activeExam: { ...a, pausedAt: Date.now() } });
        },
        resumeExam() {
          const a = get().activeExam;
          if (a?.pausedAt) set({ activeExam: resumedExam(a, Date.now()) });
        },
        addUsage(sec, now = Date.now()) {
          if (!(sec > 0)) return;
          const d = withDevice(get());
          const own = d.counters[d.deviceId] ?? { xp: 0, activity: {} };
          const day = dayKey(now);
          const timeDays = { ...own.timeDays, [day]: Math.round((own.timeDays?.[day] ?? 0) + sec) };
          set({ deviceId: d.deviceId, counters: { ...d.counters, [d.deviceId]: { ...own, timeDays } } });
        },
        setExamAnswer(questionId, answer) {
          const a = get().activeExam;
          if (a) {
            set({
              activeExam: {
                ...a,
                answers: { ...a.answers, [questionId]: answer },
                answeredAt: { ...a.answeredAt, [questionId]: Date.now() },
              },
            });
          }
        },
        finishExam(record) {
          set({ exams: [...get().exams, record], activeExam: null });
        },
        updateExamRecord(id, patch) {
          set({ exams: get().exams.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
        },
        discardExam() {
          set({ activeExam: null });
        },

        setBlitzBest(subjectId, score) {
          const prev = get().blitzBest[subjectId] ?? 0;
          if (score > prev) set({ blitzBest: { ...get().blitzBest, [subjectId]: score } });
        },

        unlockAchievements(ids) {
          const have = get().achievements;
          const fresh = ACHIEVEMENTS.filter((a) => ids.includes(a.id) && !have[a.id]);
          if (fresh.length) {
            const now = Date.now();
            set({ achievements: { ...have, ...Object.fromEntries(fresh.map((a) => [a.id, now])) } });
          }
          return fresh;
        },

        setDailyGoal(goal) {
          set({ dailyGoal: Math.max(5, Math.min(200, Math.round(goal))), dailyGoalAt: Date.now() });
        },

        toggleMark(key) {
          const marks = get().marks;
          set({ marks: { ...marks, [key]: { on: !marks[key]?.on, at: Date.now() } } });
        },

        setCaseMarks(key, spans) {
          set({ caseMarks: { ...get().caseMarks, [key]: { spans, at: Date.now() } } });
        },

        setExamDate(subjectId, date) {
          set({ examDates: { ...get().examDates, [subjectId]: { date, at: Date.now() } } });
        },

        setCourse(school, semester) {
          set({ course: { school, semester, at: Date.now() } });
        },

        startFocus() {
          const focus = startFocusRun(get().focus, Date.now());
          if (focus) set({ focus });
          return !!focus;
        },

        claimWeekly(id) {
          const s = get();
          const now = Date.now();
          const state = weeklyState(s, s.weekly, now);
          const xp = claimableXp(state, id);
          if (xp === null) return null;
          const weekly = { ...s.weekly, [state.week]: [...(s.weekly[state.week] ?? []), id].sort() };
          return commit({ weekly }, xp, 0, false);
        },

        claimDaily(id, content) {
          const s = get();
          const state = dailyState(s, content, s.daily, Date.now());
          const xp = claimableDailyXp(state, id);
          if (xp === null) return null;
          const daily = { ...s.daily, [state.day]: [...(s.daily[state.day] ?? []), id].sort() };
          return commit({ daily }, xp, 0, false);
        },

        claimPodium(week, place, prize) {
          const s = get();
          const now = Date.now();
          const max = PODIUM_PRIZES[place - 1];
          const done = (s.weekly[week] ?? []).some((id) => id.startsWith("podium-"));
          if (week !== weekKey(addDays(now, -7)) || !max || prize <= 0 || prize > max || done) return null;
          const weekly = { ...s.weekly, [week]: [...(s.weekly[week] ?? []), podiumId(place)].sort() };
          return commit({ weekly }, prize, 0, false);
        },

        importData(data) {
          if (!data || typeof data !== "object") return false;
          const d = (data as { state?: unknown }).state ?? data;
          if (!d || typeof d !== "object" || !("items" in d) || !("xp" in d)) return false;
          const { deviceId } = withDevice(get());
          const next = withDevice({ ...initial, ...(d as Partial<Data>), deviceId, activeExam: null });
          set({ ...next, examDates: keepFormerExamDates(next.examDates, next.activity) });
          return true;
        },

        applySync(data) {
          set({
            ...data,
            examDates: keepFormerExamDates(data.examDates ?? get().examDates, data.activity),
            focus: data.focus ?? get().focus,
            weekly: data.weekly ?? get().weekly,
            daily: data.daily ?? get().daily,
            caseMarks: data.caseMarks ?? get().caseMarks,
            attempts: data.attempts ?? get().attempts,
            course: data.course ?? get().course,
            deviceId: get().deviceId || data.deviceId,
          });
        },

        reset() {
          set({ ...initial });
        },
      };
    },
    {
      name: "lernwerk-v1",
      version: 3,
      // v1 → v2: Gerätezähler für die Synchronisation anlegen
      // v2 → v3: früher vorgegebene Klausurtermine als eigene übernehmen
      migrate: (persisted) => {
        const d = withDevice({ ...initial, ...(persisted as Partial<Data>) });
        return { ...d, examDates: keepFormerExamDates(d.examDates, d.activity) } as AppState;
      },
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => {
        const data: Partial<AppState> = { ...s };
        for (const k of Object.keys(data) as (keyof AppState)[]) {
          if (typeof data[k] === "function") delete data[k];
        }
        return data as Data;
      },
    },
  ),
);

export function exportData(): string {
  const s = useApp.getState();
  const data = Object.fromEntries(Object.entries(s).filter(([, v]) => typeof v !== "function"));
  return JSON.stringify({ app: "lernwerk", exportedAt: new Date().toISOString(), state: data }, null, 2);
}

const subscribeHydration = (cb: () => void) => useApp.persist.onFinishHydration(cb);

/** true, sobald der Fortschritt aus localStorage geladen ist (auf dem Server immer false). */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeHydration,
    () => useApp.persist.hasHydrated(),
    () => false,
  );
}

/** Bester Kapiteltest-Score je Kapitel eines Fachs. */
export function chapterBests(exams: ExamRecord[], subjectId: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of exams) {
    if (e.subjectId !== subjectId || !e.lecture) continue;
    out[e.lecture] = Math.max(out[e.lecture] ?? 0, examScore(e).score);
  }
  return out;
}
