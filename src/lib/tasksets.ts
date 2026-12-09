import type { Question } from "./schema";

/**
 * Aufgabensätze mit eigener Aufgaben-Tabelle (wie die Klausuraufgaben): „quiz“ = Übungsaufgaben der Vorlesung
 * (z. B. MyLab-Tests), „tutorial“ = Aufgaben der Übungsblätter.
 */
export const TASK_SETS = ["quiz", "tutorial"] as const;
export type TaskSet = (typeof TASK_SETS)[number];

export function isTaskSet(v: string | null | undefined): v is TaskSet {
  return TASK_SETS.some((s) => s === v);
}

/** Link zur Aufgaben-Tabelle eines Satzes, optional mit Kapitel- und Fragetyp-Filter. */
export function taskSetHref(subjectId: string, set: TaskSet, lecture?: string, type?: string): string {
  return `/s/${subjectId}/tasks?set=${set}${lecture ? `&lecture=${lecture}` : ""}${type ? `&type=${type}` : ""}`;
}

/** Fragen eines Satzes in der Reihenfolge der Dateien. */
export function taskSetQuestions(set: TaskSet, questions: Question[]): Question[] {
  return questions.filter((q) => (set === "quiz" ? q.quiz : q.tutorial));
}

export type TaskSetGroup = {
  id: string;
  eyebrow: string;
  title: string;
  /** Fragen der Gruppe mit ihrer Position im Original, z. B. „Exercise 4 · Question 2“ */
  rows: { q: Question; slot: string }[];
};

/**
 * Gruppen der Tabelle: Übungsaufgaben je Kapitel (Position = Test und Frage), Übungsblätter je Quelle
 * („Document 1 · Part 1 – Risk and Return“ → Überschrift „Document 1“, Titel „Part 1 – Risk and Return“).
 */
export function taskSetGroups(set: TaskSet, questions: Question[], lectures: { id: string; title: string }[]): TaskSetGroup[] {
  const qs = taskSetQuestions(set, questions);
  const groups = new Map<string, TaskSetGroup>();
  for (const q of qs) {
    const b = q.basis[0];
    const ref = b ? [b.source, b.ref].filter(Boolean).join(" · ") : q.id;
    let key: string;
    let head: () => Omit<TaskSetGroup, "rows">;
    let slot: string;
    if (set === "quiz") {
      key = q.lecture;
      slot = ref;
      head = () => {
        const i = lectures.findIndex((l) => l.id === q.lecture);
        const [code, ...rest] = (lectures[i]?.title ?? q.lecture).split(" · ");
        return { id: key, eyebrow: `Kapitel ${i + 1} · ${code}`, title: rest.join(" · ") || code };
      };
    } else {
      key = b?.source ?? "";
      slot = b?.ref || ref;
      head = () => {
        const [first, ...rest] = key.split(" · ");
        return { id: key, eyebrow: rest.length ? first : "Übungsblatt", title: rest.join(" · ") || first };
      };
    }
    if (!groups.has(key)) groups.set(key, { ...head(), rows: [] });
    groups.get(key)!.rows.push({ q, slot });
  }
  return [...groups.values()];
}
