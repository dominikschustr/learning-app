import { paperItems, type Paper, type Question } from "./schema";

/**
 * Aufgaben-Tabellen der Übungen (wie die Klausuraufgaben): „all“ = alle Übungen eines Fachs zusammen, „quiz“ = Aufgaben
 * aus Online-Tests der Vorlesung (z. B. MyLab), „tutorial“ = Aufgaben der Übungsblätter, „own“ = die übrigen Übungsfragen.
 */
export const TASK_SETS = ["all", "quiz", "tutorial", "own"] as const;
export type TaskSet = (typeof TASK_SETS)[number];

export function isTaskSet(v: string | null | undefined): v is TaskSet {
  return TASK_SETS.some((s) => s === v);
}

/** Link zur Aufgaben-Tabelle eines Satzes, optional mit Kapitel- und Fragetyp-Filter. */
export function taskSetHref(subjectId: string, set: TaskSet, lecture?: string, type?: string): string {
  return `/s/${subjectId}/tasks?set=${set}${lecture ? `&lecture=${lecture}` : ""}${type ? `&type=${type}` : ""}`;
}

const inSet: Record<TaskSet, (q: Question) => boolean> = {
  all: () => true,
  quiz: (q) => q.quiz,
  tutorial: (q) => q.tutorial,
  own: (q) => !q.quiz && !q.tutorial,
};

/** Fragen eines Satzes in der Reihenfolge der Dateien – ohne reine Klausuraufgaben, die haben ihre eigene Tabelle. */
export function taskSetQuestions(set: TaskSet, questions: Question[]): Question[] {
  return questions.filter((q) => !q.paperOnly && inSet[set](q));
}

/** Sätze, zwischen denen man im Fach wählen kann; „all“ nur, wenn es mehr als einen Satz gibt. */
export function availableSets(questions: Question[]): TaskSet[] {
  const sets = (["quiz", "tutorial", "own"] as const).filter((s) => taskSetQuestions(s, questions).length > 0);
  return sets.length > 1 ? ["all", ...sets] : sets;
}

export type TaskSetGroup = {
  id: string;
  eyebrow: string;
  title: string;
  /** Fragen der Gruppe mit ihrer Position im Original, z. B. „Exercise 4 · Question 2“ */
  rows: { q: Question; slot: string }[];
};

/** Herkunft einer Übungsaufgabe, z. B. „MyLab Test 3 · Question 1b“. */
export function exerciseSlot(q: Question): string {
  return [q.basis[0]?.source, q.basis[0]?.ref].filter(Boolean).join(" · ") || "Übungsfrage";
}

/**
 * Gruppen der Tabelle: Übungsblätter je Quelle („Document 1 · Part 1 – Risk and Return“ → Überschrift „Document 1“,
 * Titel „Part 1 – Risk and Return“), alle anderen Sätze je Kapitel – unter „all“ im Kapitel erst die Online-Tests, dann
 * die Übungsblätter, dann die übrigen Übungsfragen.
 */
export function taskSetGroups(set: TaskSet, questions: Question[], lectures: { id: string; title: string }[]): TaskSetGroup[] {
  const qs = taskSetQuestions(set, questions);
  if (set !== "tutorial") {
    const rank = (q: Question) => (q.quiz ? 0 : q.tutorial ? 1 : 2);
    return lectures.flatMap((l, i) => {
      const own = qs.filter((q) => q.lecture === l.id).sort((a, b) => rank(a) - rank(b));
      if (!own.length) return [];
      const [code, ...rest] = l.title.split(" · ");
      return [{ id: l.id, eyebrow: `Kapitel ${i + 1} · ${code}`, title: rest.join(" · ") || code, rows: own.map((q) => ({ q, slot: exerciseSlot(q) })) }];
    });
  }
  const groups = new Map<string, TaskSetGroup>();
  for (const q of qs) {
    const key = q.basis[0]?.source ?? "";
    if (!groups.has(key)) {
      const [first, ...rest] = key.split(" · ");
      groups.set(key, { id: key, eyebrow: rest.length ? first : "Übungsblatt", title: rest.join(" · ") || first, rows: [] });
    }
    groups.get(key)!.rows.push({ q, slot: q.basis[0]?.ref || exerciseSlot(q) });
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
