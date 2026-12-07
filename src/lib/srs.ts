/**
 * Leitner-System: Box 0 = ungesehen, Box 1–5 = gelernt.
 * Richtig → eine Box hoch (ungesehen + richtig → direkt Box 2), falsch → Box 1.
 */

export type ItemState = {
  box: number;
  /** Zeitpunkt (ms), ab dem das Item wieder fällig ist. */
  due: number;
  seen: number;
  correct: number;
  wrong: number;
  lastCorrect: boolean;
  lastSeen: number;
  /** Beim allerersten Versuch richtig? (fehlt bei Ständen von vor dieser Erfassung) */
  firstCorrect?: boolean;
  /** Zeitpunkt (ms) der allerersten Bearbeitung (fehlt bei Ständen von vor dieser Erfassung) */
  firstSeen?: number;
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Wartezeit bis zur nächsten Wiederholung je Box. Box 1 kommt noch in derselben Sitzung wieder. */
export const BOX_INTERVALS = [0, 10 * MINUTE, 1 * DAY, 3 * DAY, 7 * DAY, 14 * DAY];

/**
 * Wie sicher ein Item sitzt (0–1). Ungesehen zählt als 0.
 * Schon die erste richtige Antwort bringt viel (Box 2 = 0,7), Wiederholungen festigen bis 1.
 */
export const BOX_MASTERY = [0, 0.2, 0.7, 0.85, 0.95, 1];

export const MAX_BOX = 5;

/** Bewertung wie in Anki: nochmal (nicht gewusst), schwer (Box bleibt), gut (eine Box hoch), einfach (zwei Boxen hoch). */
export type Grade = "again" | "hard" | "good" | "easy";

/** Box nach einer Bewertung. Ungesehen: schwer → 1, gut → 2, einfach → 3. */
export function nextBox(prev: ItemState | undefined, grade: Grade): number {
  const b = prev && prev.box > 0 ? prev.box : 0;
  if (grade === "again") return 1;
  if (grade === "hard") return Math.max(1, b);
  if (grade === "good") return b ? Math.min(MAX_BOX, b + 1) : 2;
  return Math.min(MAX_BOX, b ? b + 2 : 3);
}

/** Wartezeit bis zur nächsten Wiederholung, kurz: „10 Min“, „1 Tag“, „3 Tage“. */
export function intervalLabel(box: number): string {
  const ms = BOX_INTERVALS[box];
  if (ms < DAY) return `${Math.round(ms / MINUTE)} Min`;
  const d = Math.round(ms / DAY);
  return d === 1 ? "1 Tag" : `${d} Tage`;
}

export function review(prev: ItemState | undefined, correct: boolean, now: number, grade?: Grade): ItemState {
  const box = nextBox(prev, grade ?? (correct ? "good" : "again"));
  return {
    box,
    due: now + BOX_INTERVALS[box],
    seen: (prev?.seen ?? 0) + 1,
    correct: (prev?.correct ?? 0) + (correct ? 1 : 0),
    wrong: (prev?.wrong ?? 0) + (correct ? 0 : 1),
    lastCorrect: correct,
    lastSeen: now,
    firstCorrect: prev ? firstTry(prev) : correct,
    ...(prev ? (prev.firstSeen !== undefined ? { firstSeen: prev.firstSeen } : {}) : { firstSeen: now }),
  };
}

/** Beim ersten Versuch richtig? Ältere Stände ohne Erfassung: richtig, solange nie falsch beantwortet. */
export function firstTry(state: ItemState): boolean {
  return state.firstCorrect ?? state.wrong === 0;
}

/** Bearbeitungsstand einer Frage/Karte für die Kapitelstatistik. */
export type ItemStatus = "new" | "first" | "recovered" | "wrong";

export function itemStatus(state: ItemState | undefined): ItemStatus {
  if (!state || state.seen === 0) return "new";
  if (!state.lastCorrect) return "wrong";
  return firstTry(state) ? "first" : "recovered";
}

export function statusCounts(states: (ItemState | undefined)[]): Record<ItemStatus, number> {
  const out: Record<ItemStatus, number> = { new: 0, first: 0, recovered: 0, wrong: 0 };
  for (const s of states) out[itemStatus(s)]++;
  return out;
}

export function mastery(state: ItemState | undefined): number {
  return state ? BOX_MASTERY[state.box] : 0;
}

export function isDue(state: ItemState | undefined, now: number): boolean {
  return !!state && state.box > 0 && state.due <= now;
}

/** Schwäche-Wert: höher = schwächer. Ungesehene Items zählen nicht als Schwäche. */
export function weakness(state: ItemState | undefined): number {
  if (!state || state.seen === 0) return -1;
  const errorRate = state.wrong / state.seen;
  return (1 - mastery(state)) * 0.7 + errorRate * 0.3 + (state.lastCorrect ? 0 : 0.2);
}
