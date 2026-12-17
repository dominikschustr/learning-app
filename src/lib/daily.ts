import type { Counter } from "./merge";
import type { SubjectSummary } from "./schema";
import type { ItemState } from "./srs";
import { addDays, dayKey, itemKey } from "./utils";

/**
 * Tageschallenge: jeden Tag drei kleine Aufgaben, die gezielt wirksames Lernen belohnen –
 * je eine aus Wiederholen (Fehler und Gelerntes festigen), Breite (Neues, Kapitel mischen,
 * Rechen- und Klausuraufgaben) und Dranbleiben. Jede erledigte Aufgabe bringt Bonus-XP zum Abholen,
 * alle drei zusammen einen Tagesbonus.
 * Welche drei es sind, hängt nur vom Tag (und den vorhandenen Inhalten) ab – nie vom Lernstand,
 * damit nichts mitten am Tag wechselt, und auf allen Geräten gleich.
 * Der Fortschritt wird aus den Ständen der heute bearbeiteten Fragen und Karten abgeleitet;
 * dadurch synchronisiert er sich automatisch mit dem übrigen Lernstand.
 */

export type DailyKind =
  | "recover"
  | "again"
  | "cards"
  | "new"
  | "chapters"
  | "calc"
  | "paper"
  | "goal"
  | "chapterTest"
  | "xp";

export type DailyChallenge = {
  id: string;
  kind: DailyKind;
  title: string;
  /** Warum die Aufgabe beim Lernen hilft (kurz) */
  why: string;
  icon: string;
  target: number;
  /** Bonus-XP beim Abholen */
  xp: number;
};

/** Extra-Bonus, wenn alle drei Aufgaben des Tages abgeholt sind */
export const DAILY_ALL_ID = "all";
export const DAILY_ALL_BONUS = 50;

const c = (kind: DailyKind, target: number, xp: number, title: string, why: string, icon: string): DailyChallenge => ({
  id: `${kind}-${target}`,
  kind,
  target,
  xp,
  title,
  why,
  icon,
});

const POOLS: DailyChallenge[][] = [
  // Wiederholen: Fehler ausbügeln und Gelerntes festigen
  [
    c("recover", 3, 30, "Win back 3 questions you got wrong", "You learn most from mistakes. Get them right now.", "rotate-ccw"),
    c("recover", 5, 45, "Win back 5 questions you got wrong", "You learn most from mistakes. Get them right now.", "rotate-ccw"),
    c("again", 10, 35, "Answer 10 questions correctly again", "Spaced repetition anchors knowledge for the long term.", "brain"),
    c("cards", 20, 30, "Study 20 flashcards", "Active recall trains your memory better than rereading.", "layers"),
  ],
  // Breite: Neues, Kapitel mischen, Rechnen, Klausurniveau
  [
    c("new", 10, 30, "Work on 10 questions you have never seen", "New material widens what you can cover in the exam.", "sparkles"),
    c("chapters", 3, 35, "Study in 3 different chapters", "Mixing topics helps you tell them apart in the exam.", "shuffle"),
    c("calc", 3, 40, "Solve 3 calculation questions correctly", "You only learn to calculate by calculating. Reading formulas isn’t enough.", "calculator"),
    c("paper", 3, 40, "Work on 3 exam questions", "Real exam questions show how things are actually asked.", "file-text"),
  ],
  // Dranbleiben
  [
    c("goal", 1, 35, "Reach your daily goal", "A little every day beats a lot once.", "target"),
    c("chapterTest", 1, 45, "Complete a chapter test", "A test under exam conditions shows what you really know.", "file-check"),
    c("xp", 150, 30, "Earn 150 XP today", "Focused practice pays off. Every answer counts.", "trending-up"),
  ],
];

/** Was die Tageschallenge aus den Inhalten wissen muss: Kapitel, Rechen- und Klausuraufgaben je Frage. */
export type DailyContent = {
  /** itemKey → Kapitel (subject:lecture), Rechenaufgabe?, Klausuraufgabe? */
  meta: Record<string, { lecture: string; calc: boolean; paper: boolean }>;
  hasCalc: boolean;
  hasPaper: boolean;
  /** genug offene Kapitel für „in drei verschiedenen Kapiteln lernen“? */
  hasChapters: boolean;
};

/**
 * open: Was die Person gerade üben kann (gewähltes Semester, Zugang). Danach richtet sich nur, welche Aufgaben zur Wahl
 * stehen; gezählt wird Geübtes aus allen Fächern.
 */
export function dailyContent(summaries: SubjectSummary[], open: (subject: string, lecture: string) => boolean = () => true): DailyContent {
  const meta: DailyContent["meta"] = {};
  for (const { subject, items, paperItems } of summaries) {
    for (const i of items) meta[itemKey(subject.id, i.id)] = { lecture: `${subject.id}:${i.lecture}`, calc: i.calc, paper: false };
    for (const p of paperItems) {
      const key = itemKey(subject.id, p.id);
      meta[key] = { lecture: meta[key]?.lecture ?? `${subject.id}:${p.lecture}`, calc: meta[key]?.calc ?? false, paper: true };
    }
  }
  const all = Object.values(meta).filter((m) => {
    const [subject, lecture] = m.lecture.split(":");
    return open(subject, lecture);
  });
  return {
    meta,
    hasCalc: all.some((m) => m.calc),
    hasPaper: all.some((m) => m.paper),
    hasChapters: new Set(all.map((m) => m.lecture)).size >= 3,
  };
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** Die drei Aufgaben des Tages (Schlüssel JJJJ-MM-TT). Rechen-/Klausuraufgaben nur, wenn es welche gibt. */
export function dailyChallenges(day: string, content: Pick<DailyContent, "hasCalc" | "hasPaper" | "hasChapters">): DailyChallenge[] {
  const h = hash(`daily:${day}`);
  return POOLS.map((pool, i) => {
    const options = pool.filter(
      (ch) =>
        (ch.kind !== "calc" || content.hasCalc) &&
        (ch.kind !== "paper" || content.hasPaper) &&
        (ch.kind !== "chapters" || content.hasChapters),
    );
    return options[(h >>> (i * 7)) % options.length];
  });
}

export type DailyInput = {
  items: Record<string, ItemState>;
  cards: Record<string, ItemState>;
  activity: Record<string, number>;
  dailyGoal: number;
  counters: Record<string, Counter>;
  exams: { finishedAt: number; lecture?: string }[];
};

/** Aktueller Stand einer Aufgabe am Tag von `now`, vergleichbar mit target. */
export function dailyProgress(ch: DailyChallenge, d: DailyInput, content: DailyContent, now: number): number {
  const day = dayKey(now);
  const today = Object.entries(d.items).filter(([, s]) => s.lastSeen && dayKey(s.lastSeen) === day);
  switch (ch.kind) {
    case "recover":
      return today.filter(([, s]) => s.lastCorrect && s.wrong > 0).length;
    case "again":
      return today.filter(([, s]) => s.lastCorrect && s.correct >= 2).length;
    case "cards":
      return Object.values(d.cards).filter((s) => s.lastSeen && dayKey(s.lastSeen) === day).length;
    case "new":
      return today.filter(([, s]) => s.firstSeen !== undefined && dayKey(s.firstSeen) === day).length;
    case "chapters":
      return new Set(today.map(([k]) => content.meta[k]?.lecture).filter(Boolean)).size;
    case "calc":
      return today.filter(([k, s]) => s.lastCorrect && content.meta[k]?.calc).length;
    case "paper":
      return today.filter(([k]) => content.meta[k]?.paper).length;
    case "goal":
      return (d.activity[day] ?? 0) >= d.dailyGoal ? 1 : 0;
    case "chapterTest":
      return d.exams.filter((e) => e.lecture && dayKey(e.finishedAt) === day).length;
    case "xp":
      return Object.values(d.counters).reduce((sum, c) => sum + (c.xpDays?.[day] ?? 0), 0);
  }
}

export type DailyState = {
  day: string;
  /** Beginn des nächsten Tages (ms) */
  endsAt: number;
  items: { challenge: DailyChallenge; value: number; done: boolean; claimed: boolean }[];
  /** alle drei abgeholt → Tagesbonus abholbar */
  allReady: boolean;
  allClaimed: boolean;
};

export function dailyState(d: DailyInput, content: DailyContent, claimedLog: Record<string, string[]> | undefined, now: number): DailyState {
  const day = dayKey(now);
  const claimed = new Set(claimedLog?.[day] ?? []);
  const items = dailyChallenges(day, content).map((challenge) => {
    const value = dailyProgress(challenge, d, content, now);
    return { challenge, value, done: value >= challenge.target, claimed: claimed.has(challenge.id) };
  });
  const allClaimed = claimed.has(DAILY_ALL_ID);
  const tomorrow = addDays(now, 1);
  tomorrow.setHours(0, 0, 0, 0);
  return {
    day,
    endsAt: tomorrow.getTime(),
    items,
    allReady: items.every((i) => i.claimed) && !allClaimed,
    allClaimed,
  };
}

/** Bonus-XP für eine abholbare Aufgabe (oder den Tagesbonus); null, wenn nichts abzuholen ist. */
export function claimableDailyXp(state: DailyState, id: string): number | null {
  if (id === DAILY_ALL_ID) return state.allReady ? DAILY_ALL_BONUS : null;
  const item = state.items.find((i) => i.challenge.id === id);
  return item && item.done && !item.claimed ? item.challenge.xp : null;
}

/** Tage, an denen alle drei Aufgaben samt Tagesbonus geschafft wurden (für Achievements). */
export function completedDays(log: Record<string, string[]> | undefined): number {
  return Object.values(log ?? {}).filter((ids) => ids.includes(DAILY_ALL_ID)).length;
}
