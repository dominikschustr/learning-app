import { paperItems, type Paper } from "./schema";
import { isDue, itemStatus, type ItemState } from "./srs";
import { examScore, questionCredit, type ExamRecord } from "./store";

/**
 * Einschätzung, wie gut man eine Probeklausur heute schreiben würde.
 *
 * Wurde die Klausur im Klausurmodus geschrieben und ist sie fertig bewertet, gilt genau
 * diese Punktzahl (die der jüngsten Abgabe). Sonst wird aus den Aufgaben geschätzt:
 * Je Aufgabe zählt der jüngste Beleg: der letzte Übungsversuch (Leitner-Stand) oder,
 * falls neuer, das Ergebnis in einer geschriebenen Klausur. Daraus wird eine
 * Trefferchance geschätzt und mit den Punkten der Aufgabe gewichtet.
 */

/** Trefferchance je Bearbeitungsstand; „sicher“ = Box 4–5 (mehrfach richtig wiederholt). */
export const CHANCE = {
  /** noch nie bearbeitet: Teilwissen, Raten bei MC */
  open: 0.3,
  /** zuletzt falsch */
  wrong: 0.2,
  /** nach einem Fehler wieder richtig */
  recovered: 0.6,
  recoveredSure: 0.85,
  /** beim ersten Versuch richtig */
  first: 0.85,
  firstSure: 0.95,
} as const;

/** Fällige Wiederholung: etwas vergessen seit dem letzten Mal. */
export const DUE_FACTOR = 0.9;

/** Notenskala der Einschätzung: jede Klausur wird auf 0–20 umgerechnet, egal wie viele Punkte sie hat. */
export const GRADE_MAX = 20;

/** Anteil der Punkte (0–1) als Note auf der Skala 0–20. */
export const toGrade = (share: number): number => share * GRADE_MAX;

export type ReadinessLevel = { label: string; tone: "good" | "warn" | "bad" };

export type Readiness = {
  /** erwartete Punkte */
  expected: number;
  max: number;
  /** erwartete Punkte / max */
  share: number;
  /** Anteil der Punkte, für die es schon einen Beleg gibt */
  coverage: number;
  /** Aufgaben ohne jeden Versuch */
  open: number;
  /** Teil mit den meisten erwarteten Punktverlusten */
  gap: { part: number; lost: number } | null;
  /** null, solange noch keine Aufgabe bearbeitet wurde */
  level: ReadinessLevel | null;
  /** Klausur, deren Punktzahl übernommen wurde (null = aus den Aufgaben geschätzt) */
  exam: { id: string; at: number } | null;
  /** jüngste Abgabe, bei der noch offene Antworten unbewertet sind */
  pending: { id: string; count: number } | null;
};

/** Offene Antworten einer Abgabe, die noch keine Bewertung haben. */
const ungraded = (e: ExamRecord) => e.questionIds.filter((id) => e.results[id] === null).length;

/** Echte Punktzahl einer fertig bewerteten Abgabe, dieselbe wie auf der Auswertungsseite. */
function examReadiness(paper: Paper, e: ExamRecord): Readiness {
  const { score } = examScore(e);
  const items = paperItems(paper);
  const max = items.reduce((s, i) => s + i.points, 0);
  return {
    ...summarize(paper, score * max, max, (i) => questionCredit(e, i.q)),
    coverage: 1,
    open: 0,
    level: readinessLevel(score),
    exam: { id: e.id, at: e.finishedAt },
    pending: null,
  };
}

/** Anteil und Teil mit den meisten verlorenen Punkten. */
function summarize(paper: Paper, expected: number, max: number, creditOf: (item: ReturnType<typeof paperItems>[number]) => number) {
  const lost = paper.parts.map(() => 0);
  for (const i of paperItems(paper)) lost[i.part] += i.points * (1 - creditOf(i));
  const worst = lost.reduce((b, l, i) => (l > lost[b] ? i : b), 0);
  return {
    expected,
    max,
    share: max ? expected / max : 0,
    gap: paper.parts.length > 1 && lost[worst] > 0 ? { part: worst, lost: lost[worst] } : null,
  };
}

export function readinessLevel(share: number): ReadinessLevel {
  if (share >= 0.85) return { label: "Sitzt sicher", tone: "good" };
  if (share >= 0.7) return { label: "Gut vorbereitet", tone: "good" };
  if (share >= 0.5) return { label: "Wackelig", tone: "warn" };
  return { label: "Noch nicht bereit", tone: "bad" };
}

/** Trefferchance aus dem Übungsstand einer Aufgabe (null = nie geübt). */
export function itemChance(state: ItemState | undefined, now: number): number | null {
  const status = itemStatus(state);
  if (status === "new" || !state) return null;
  const sure = state.box >= 4;
  const base =
    status === "wrong"
      ? CHANCE.wrong
      : status === "recovered"
        ? sure
          ? CHANCE.recoveredSure
          : CHANCE.recovered
        : sure
          ? CHANCE.firstSure
          : CHANCE.first;
  return isDue(state, now) ? base * DUE_FACTOR : base;
}

/** Klausurergebnis (0–1) auf dieselbe Skala: 0 → wie „zuletzt falsch“, 1 → wie „sicher“. */
export function examChance(credit: number): number {
  return CHANCE.wrong + (CHANCE.firstSure - CHANCE.wrong) * Math.max(0, Math.min(1, credit));
}

export function paperReadiness(
  paper: Paper,
  /** Frage-id → Übungsstand */
  stateOf: (id: string) => ItemState | undefined,
  /** geschriebene Klausuren dieses Fachs (alle Papers – Aufgaben können mehrfach vorkommen) */
  exams: ExamRecord[],
  now: number,
): Readiness {
  const latest = exams
    .filter((e) => e.paper === paper.id)
    .reduce<ExamRecord | null>((b, e) => (!b || e.finishedAt > b.finishedAt ? e : b), null);
  const missing = latest ? ungraded(latest) : 0;
  if (latest && !missing) return examReadiness(paper, latest);

  // jüngstes Klausurergebnis je Frage
  const fromExam = new Map<string, { at: number; credit: number }>();
  for (const e of exams) {
    for (const id of e.questionIds) {
      if (e.results[id] == null && !e.shortGrades?.[id]) continue; // noch nicht bewertet
      const prev = fromExam.get(id);
      if (!prev || e.finishedAt > prev.at) fromExam.set(id, { at: e.finishedAt, credit: questionCredit(e, id) });
    }
  }

  const items = paperItems(paper);
  const chances = new Map<string, number>();
  let expected = 0;
  let max = 0;
  let covered = 0;
  const openIds = new Set<string>();
  for (const it of items) {
    const state = stateOf(it.q);
    const ex = fromExam.get(it.q);
    const practiced = itemChance(state, now);
    let chance: number;
    if (ex && (practiced === null || ex.at >= (state?.lastSeen ?? 0))) chance = examChance(ex.credit);
    else if (practiced !== null) chance = practiced;
    else {
      chance = CHANCE.open;
      openIds.add(it.q);
    }
    if (!openIds.has(it.q)) covered += it.points;
    expected += it.points * chance;
    chances.set(it.q, chance);
    max += it.points;
  }
  const sum = summarize(paper, expected, max, (i) => chances.get(i.q) ?? CHANCE.open);
  return {
    ...sum,
    coverage: max ? covered / max : 0,
    open: openIds.size,
    level: covered > 0 ? readinessLevel(sum.share) : null,
    exam: null,
    pending: latest ? { id: latest.id, count: missing } : null,
  };
}
