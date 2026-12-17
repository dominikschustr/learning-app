import type { Question } from "./schema";

/** Aufgabentyp aus Sicht der Lernenden: Kurzantworten mit geprüften Ergebnissen sind Rechenaufgaben. */
export type TaskType = "mc" | "tf" | "calc" | "text";

/** Einzahl und Mehrzahl, in der Reihenfolge der Anzeige. */
export const TASK_TYPE: Record<TaskType, [string, string]> = {
  mc: ["Multiple Choice", "Multiple Choice"],
  tf: ["True/False", "True/False"],
  calc: ["Calculation", "Calculations"],
  text: ["Written question", "Written questions"],
};

export const taskType = (q: Question): TaskType =>
  q.type === "mc" ? "mc" : q.type === "tf" ? "tf" : q.results.length ? "calc" : "text";

export type SessionEntry = { q: Question; retry: boolean };

/** Was in einem Übungsdurchgang noch ansteht und wie er bisher lief. */
export type SessionPlan<E extends SessionEntry> = {
  /** noch zu beantworten, in der Reihenfolge des Durchgangs (pos = Nummer ab 1); die aktuelle Aufgabe zählt mit, solange sie offen ist */
  open: { entry: E; pos: number }[];
  /** davon zweite Versuche nach einem Fehler */
  retries: number;
  types: { type: TaskType; n: number }[];
  lectures: { lecture: string; n: number }[];
  right: number;
  wrong: number;
  /** liegen hinter der aktuellen Aufgabe und sind unbeantwortet */
  skipped: number;
};

export function sessionPlan<E extends SessionEntry>(
  queue: E[],
  /** aktuelle Stelle im Durchgang */
  index: number,
  /** Ergebnis je beantworteter Aufgabe */
  results: ReadonlyMap<E, boolean>,
): SessionPlan<E> {
  const open = queue.map((entry, i) => ({ entry, pos: i + 1 })).filter((x) => x.pos > index && !results.has(x.entry));
  const count = <K extends string>(key: (q: Question) => K) => {
    const m = new Map<K, number>();
    for (const { entry } of open) m.set(key(entry.q), (m.get(key(entry.q)) ?? 0) + 1);
    return m;
  };
  const types = count(taskType);
  const given = [...results.values()];
  return {
    open,
    retries: open.filter((x) => x.entry.retry).length,
    types: (Object.keys(TASK_TYPE) as TaskType[]).flatMap((type) => (types.has(type) ? [{ type, n: types.get(type)! }] : [])),
    lectures: [...count((q) => q.lecture)].map(([lecture, n]) => ({ lecture, n })),
    right: given.filter(Boolean).length,
    wrong: given.filter((r) => !r).length,
    skipped: queue.slice(0, index).filter((e) => !results.has(e)).length,
  };
}
