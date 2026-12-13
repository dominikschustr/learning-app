import { paperItems, type Paper, type Question } from "./schema";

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

/** URL-Zusatz der Klausuraufgaben-Tabelle: markierte Übungsaufgaben mit anzeigen. */
export const ADD_MARKED = "add=marked";

/**
 * Markierte Aufgaben aus den Übungen – alles, was nicht ohnehin in der Tabelle der Klausuraufgaben steht (Probeklausuren,
 * Zusatzaufgaben), nach Kapiteln sortiert.
 */
export function markedExercises(
  questions: Question[],
  papers: Paper[],
  lectures: { id: string }[],
  marked: { has(id: string): boolean },
): Question[] {
  const inPapers = new Set(papers.flatMap((p) => paperItems(p).map((i) => i.q)));
  const pos = new Map(lectures.map((l, i) => [l.id, i]));
  return questions
    .filter((q) => marked.has(q.id) && !q.extra && !q.paperOnly && !inPapers.has(q.id))
    .sort((a, b) => (pos.get(a.lecture) ?? 0) - (pos.get(b.lecture) ?? 0));
}

/** Text einer Frage für eine Tabellenzeile: Thema, sonst der gekürzte Fragetext. */
export function shortTopic(q: Question, max = 80): string {
  if (q.topic) return q.topic;
  const text = (q.type === "tf" ? q.statement : q.prompt).replace(/\s+/g, " ").trim();
  return text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, "")} …`;
}
