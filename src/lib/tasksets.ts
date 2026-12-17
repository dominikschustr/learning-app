import { paperItems, type Paper, type Question } from "./schema";

/**
 * Aufgaben-Tabellen der Übungen (wie die Klausuraufgaben): „all“ = alle Übungen eines Fachs zusammen, „quiz“ = Aufgaben
 * aus Online-Tests der Vorlesung (z. B. MyLab), „tutorial“ = Aufgaben der Übungsblätter, „own“ = Vorlesungsfragen (Folien,
 * Theorievideos, Fälle) ohne Altklausuraufgaben. Die stehen nur unter „all“ und in der Tabelle der Klausuraufgaben.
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

/** ids aller Fragen, die in einer Altklausur stehen (neue Probeklausuren zählen nicht). */
export function pastExamIds(papers: Paper[]): string[] {
  return [...new Set(papers.filter((p) => p.origin.kind === "altklausur").flatMap((p) => paperItems(p).map((i) => i.q)))];
}

/** Altklausuraufgabe: steht in einer Altklausur oder hat eine Klausur als erste Grundlage. */
function isPastExam(q: Question, pastExam: ReadonlySet<string>): boolean {
  return pastExam.has(q.id) || q.basis[0]?.kind === "exam";
}

const inSet: Record<TaskSet, (q: Question, pastExam: ReadonlySet<string>) => boolean> = {
  all: () => true,
  quiz: (q) => q.quiz,
  tutorial: (q) => q.tutorial,
  own: (q, pastExam) => !q.quiz && !q.tutorial && !isPastExam(q, pastExam),
};

/** Fragen eines Satzes in der Reihenfolge der Dateien – ohne reine Klausuraufgaben, die haben ihre eigene Tabelle. */
export function taskSetQuestions(set: TaskSet, questions: Question[], pastExam: ReadonlySet<string>): Question[] {
  return questions.filter((q) => !q.paperOnly && inSet[set](q, pastExam));
}

/** Sätze, zwischen denen man im Fach wählen kann; „all“ nur, wenn es mehr zeigt als ein einzelner Satz. */
export function availableSets(questions: Question[], pastExam: ReadonlySet<string>): TaskSet[] {
  const count = (s: TaskSet) => taskSetQuestions(s, questions, pastExam).length;
  const sets = (["quiz", "tutorial", "own"] as const).filter((s) => count(s) > 0);
  return sets.length === 1 && count(sets[0]) === count("all") ? sets : count("all") ? ["all", ...sets] : [];
}

export type TaskSetGroup = {
  id: string;
  eyebrow: string;
  title: string;
  /** Fragen der Gruppe mit ihrer Position im Original, z. B. „Exercise 4 · Question 2“ */
  rows: { q: Question; slot: string }[];
};

/** Herkunft einer Übungsaufgabe, z. B. „MyLab Test 3 · Question 1b“. */
export function exerciseSlot(q: Question, fallback = "Lecture question"): string {
  return [q.basis[0]?.source, q.basis[0]?.ref].filter(Boolean).join(" · ") || fallback;
}

/**
 * Gruppen der Tabelle: Übungsblätter je Quelle („Document 1 · Part 1 – Risk and Return“ → Überschrift „Document 1“,
 * Titel „Part 1 – Risk and Return“), alle anderen Sätze je Kapitel – unter „all“ im Kapitel erst die Online-Tests, dann
 * die Übungsblätter, dann die Vorlesungsfragen, zuletzt die Altklausuraufgaben.
 */
export function taskSetGroups(
  set: TaskSet,
  questions: Question[],
  lectures: { id: string; title: string }[],
  pastExam: ReadonlySet<string>,
): TaskSetGroup[] {
  const qs = taskSetQuestions(set, questions, pastExam);
  if (set !== "tutorial") {
    const rank = (q: Question) => (q.quiz ? 0 : q.tutorial ? 1 : isPastExam(q, pastExam) ? 3 : 2);
    return lectures.flatMap((l, i) => {
      const own = qs.filter((q) => q.lecture === l.id).sort((a, b) => rank(a) - rank(b));
      if (!own.length) return [];
      const [code, ...rest] = l.title.split(" · ");
      return [{ id: l.id, eyebrow: `Chapter ${i + 1} · ${code}`, title: rest.join(" · ") || code, rows: own.map((q) => ({ q, slot: exerciseSlot(q, isPastExam(q, pastExam) ? "Past exam question" : undefined) })) }];
    });
  }
  const groups = new Map<string, TaskSetGroup>();
  for (const q of qs) {
    const key = q.basis[0]?.source ?? "";
    if (!groups.has(key)) {
      const [first, ...rest] = key.split(" · ");
      groups.set(key, { id: key, eyebrow: rest.length ? first : "Problem set", title: rest.join(" · ") || first, rows: [] });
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
