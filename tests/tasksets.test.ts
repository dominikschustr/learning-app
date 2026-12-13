import { describe, expect, it } from "vitest";
import { PaperSchema, QuestionSchema, type Question } from "@/lib/schema";
import { markedExercises, shortTopic } from "@/lib/tasksets";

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
