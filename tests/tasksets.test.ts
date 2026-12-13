import { describe, expect, it } from "vitest";
import { PaperSchema, QuestionSchema, type Question } from "@/lib/schema";
import { availableSets, markedExercises, shortTopic, taskSetGroups, taskSetQuestions } from "@/lib/tasksets";

const tf = (id: string, extra: object = {}): Question =>
  QuestionSchema.parse({ type: "tf", id, lecture: "l1", statement: `Statement ${id}`, answer: true, ...extra });

const paper = PaperSchema.parse({
  id: "p",
  title: "Probeklausur",
  minutes: 90,
  parts: [{ title: "Part A", sections: [{ items: [{ q: "in-paper", points: 1 }] }] }],
});

describe("markedExercises – markierte Übungsaufgaben für die Klausuraufgaben-Tabelle", () => {
  const questions = [
    tf("spaet", { lecture: "l2", quiz: true }),
    tf("frueh"),
    tf("nicht-markiert"),
    tf("in-paper"),
    tf("zusatz", { paperOnly: true, extra: true }),
  ];
  const marked = new Set(["spaet", "frueh", "in-paper", "zusatz"]);

  it("nimmt nur markierte Aufgaben, die nicht schon in der Tabelle stehen, in Kapitelreihenfolge", () => {
    const out = markedExercises(questions, [paper], [{ id: "l1" }, { id: "l2" }], marked);
    expect(out.map((q) => q.id)).toEqual(["frueh", "spaet"]);
  });
});

describe("shortTopic", () => {
  it("nimmt das Thema, sonst den am Wort gekürzten Fragetext", () => {
    expect(shortTopic(tf("a", { topic: "WACC" }))).toBe("WACC");
    expect(shortTopic(tf("a"))).toBe("Statement a");
    expect(shortTopic(tf("a", { statement: "one two three four" }), 10)).toBe("one two …");
  });
});

describe("Aufgaben-Tabelle der Übungen", () => {
  const lectures = [{ id: "l1", title: "L1 · Eins" }, { id: "l2", title: "L2 · Zwei" }];
  const questions = [
    tf("eigen"),
    tf("blatt", { tutorial: true, basis: [{ kind: "case", source: "Document 1 · Part 1", ref: "Exercise 1" }] }),
    tf("mylab", { quiz: true, basis: [{ kind: "quiz", source: "MyLab Test 2", ref: "Question 1" }] }),
    tf("mylab-2", { quiz: true, lecture: "l2" }),
    tf("klausur", { paperOnly: true }),
  ];

  it("„all“ zeigt je Kapitel MyLab, Übungsblätter und Übungsfragen, aber keine reinen Klausuraufgaben", () => {
    const groups = taskSetGroups("all", questions, lectures);
    expect(groups.map((g) => [g.eyebrow, g.title, g.rows.map((r) => r.q.id)])).toEqual([
      ["Kapitel 1 · L1", "Eins", ["mylab", "blatt", "eigen"]],
      ["Kapitel 2 · L2", "Zwei", ["mylab-2"]],
    ]);
    expect(groups[0].rows.map((r) => r.slot)).toEqual(["MyLab Test 2 · Question 1", "Document 1 · Part 1 · Exercise 1", "Übungsfrage"]);
  });

  it("jede Übungsaufgabe steht in genau einem Einzelsatz; „all“ nur bei mehreren Sätzen", () => {
    const split = (["quiz", "tutorial", "own"] as const).flatMap((s) => taskSetQuestions(s, questions));
    expect(split).toHaveLength(taskSetQuestions("all", questions).length);
    expect(availableSets(questions)).toEqual(["all", "quiz", "tutorial", "own"]);
    expect(availableSets([tf("eigen")])).toEqual(["own"]);
  });

  it("Übungsblätter bleiben nach Dokument gruppiert", () => {
    expect(taskSetGroups("tutorial", questions, lectures)).toMatchObject([{ eyebrow: "Document 1", title: "Part 1", rows: [{ slot: "Exercise 1" }] }]);
  });
});
