import { describe, expect, it } from "vitest";
import { PaperSchema, QuestionSchema, type Question } from "@/lib/schema";
import { availableSets, markedExercises, pastExamIds, shortTopic, taskSetGroups, taskSetQuestions } from "@/lib/tasksets";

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
  const none = new Set<string>();

  it("„all“ zeigt je Kapitel MyLab, Übungsblätter und Vorlesungsfragen, aber keine reinen Klausuraufgaben", () => {
    const groups = taskSetGroups("all", questions, lectures, none);
    expect(groups.map((g) => [g.eyebrow, g.title, g.rows.map((r) => r.q.id)])).toEqual([
      ["Chapter 1 · L1", "Eins", ["mylab", "blatt", "eigen"]],
      ["Chapter 2 · L2", "Zwei", ["mylab-2"]],
    ]);
    expect(groups[0].rows.map((r) => r.slot)).toEqual(["MyLab Test 2 · Question 1", "Document 1 · Part 1 · Exercise 1", "Lecture question"]);
  });

  it("jede Übungsaufgabe steht in genau einem Einzelsatz; „all“ nur bei mehreren Sätzen", () => {
    const split = (["quiz", "tutorial", "own"] as const).flatMap((s) => taskSetQuestions(s, questions, none));
    expect(split).toHaveLength(taskSetQuestions("all", questions, none).length);
    expect(availableSets(questions, none)).toEqual(["all", "quiz", "tutorial", "own"]);
    expect(availableSets([tf("eigen")], none)).toEqual(["own"]);
  });

  it("Vorlesungsfragen enthalten keine Altklausuraufgaben – die bleiben unter „all“, am Ende des Kapitels", () => {
    const mixed = [
      tf("in-altklausur"),
      tf("nach-klausur", { basis: [{ kind: "exam", source: "Altklausur 2023/24" }, { kind: "slides", source: "Folien L1" }] }),
      tf("folie", { basis: [{ kind: "slides", source: "Folien L1" }, { kind: "exam", source: "Altklausur 2023/24" }] }),
      tf("in-neuer-klausur"),
    ];
    const exam = (id: string, q: string, origin: object) =>
      PaperSchema.parse({ id, title: id, minutes: 90, origin, parts: [{ title: "A", sections: [{ items: [{ q, points: 1 }] }] }] });
    const past = new Set(
      pastExamIds([exam("alt", "in-altklausur", { kind: "altklausur", exam: "2024" }), exam("neu", "in-neuer-klausur", { kind: "neu" })]),
    );
    expect(taskSetQuestions("own", mixed, past).map((q) => q.id)).toEqual(["folie", "in-neuer-klausur"]);
    expect(availableSets(mixed, past)).toEqual(["all", "own"]);
    expect(taskSetGroups("all", mixed, lectures, past)[0].rows.map((r) => [r.q.id, r.slot])).toEqual([
      ["folie", "Folien L1"],
      ["in-neuer-klausur", "Lecture question"],
      ["in-altklausur", "Past exam question"],
      ["nach-klausur", "Altklausur 2023/24"],
    ]);
  });

  it("Übungsblätter bleiben nach Dokument gruppiert", () => {
    expect(taskSetGroups("tutorial", questions, lectures, none)).toMatchObject([{ eyebrow: "Document 1", title: "Part 1", rows: [{ slot: "Exercise 1" }] }]);
  });
});
