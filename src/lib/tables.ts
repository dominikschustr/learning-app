import type { MCQuestion, Question } from "./schema";

/**
 * Zuordnungsaufgaben wie im Klausurbogen („Objective oder CPV?“): Fragen mit denselben zwei Antworten und derselben
 * Aufgabenstellung zum selben Fall stehen zusammen in einer Ankreuztabelle statt nacheinander.
 */

/** Schlüssel der Tabelle, zu der die Frage gehört – "" für alle anderen Fragen. */
export function tableKey(q: Question | undefined): string {
  if (q?.type !== "mc" || !q.single || q.shuffle || q.options.length !== 2 || !q.case) return "";
  return JSON.stringify([q.case, q.instruction, q.options.map((o) => [o.id, o.text])]);
}

/** Aufeinanderfolgende Fragen derselben Tabelle rund um `index` (start und end einschließlich), sonst null. */
export function tableRange(qs: (Question | undefined)[], index: number): { start: number; end: number } | null {
  const key = tableKey(qs[index]);
  if (!key) return null;
  let start = index;
  let end = index;
  while (start > 0 && tableKey(qs[start - 1]) === key) start--;
  while (end < qs.length - 1 && tableKey(qs[end + 1]) === key) end++;
  return { start, end };
}

/** Wie tableRange, für eine Liste von ids (Probeklausur): Anfang und ids der Tabelle. */
export function tableRun(ids: string[], index: number, byId: Map<string, Question>): { start: number; ids: string[] } | null {
  const r = tableRange(ids.map((id) => byId.get(id)), index);
  return r && { start: r.start, ids: ids.slice(r.start, r.end + 1) };
}

/** Ergänzt zu jeder Zeile einer Ankreuztabelle die übrigen Zeilen aus `pool`, damit man immer die ganze Tabelle sieht. */
export function withWholeTables(qs: Question[], pool: Question[]): Question[] {
  const seen = new Set<string>();
  return qs.flatMap((q) => {
    const key = tableKey(q);
    if (!key) return [q];
    if (seen.has(key)) return [];
    seen.add(key);
    return pool.filter((p) => tableKey(p) === key);
  });
}

export const isMC = (q: Question | undefined): q is MCQuestion => q?.type === "mc";
