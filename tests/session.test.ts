import { describe, expect, it } from "vitest";
import { QuestionSchema } from "@/lib/schema";
import { sessionPlan, taskType } from "@/lib/session";

const tf = (id: string, lecture = "l1") => QuestionSchema.parse({ type: "tf", id, lecture, statement: "S", answer: true });
const short = (id: string, results: unknown[] = []) =>
  QuestionSchema.parse({ type: "short", id, lecture: "l2", verb: "calculate", prompt: "P", modelAnswer: "M", keyPoints: ["K"], results });

const calc = short("calc", [{ label: "WACC", value: 8.1, unit: "%" }]);
const e = (q: ReturnType<typeof tf>, retry = false) => ({ q, retry });

describe("Übersicht über den Übungsdurchgang", () => {
  it("trennt Rechenaufgaben von Textaufgaben", () => {
    expect(taskType(calc)).toBe("calc");
    expect(taskType(short("text"))).toBe("text");
  });

  it("zählt die aktuelle Aufgabe mit, solange sie offen ist", () => {
    const queue = [e(tf("a")), e(tf("b")), e(calc)];
    const before = sessionPlan(queue, 1, new Map([[queue[0], true]]));
    expect(before.open.map((x) => x.pos)).toEqual([2, 3]);
    expect(before.types).toEqual([{ type: "tf", n: 1 }, { type: "calc", n: 1 }]);
    expect(before.lectures).toEqual([{ lecture: "l1", n: 1 }, { lecture: "l2", n: 1 }]);
    const after = sessionPlan(queue, 1, new Map([[queue[0], true], [queue[1], false]]));
    expect(after.open.map((x) => x.pos)).toEqual([3]);
    expect([after.right, after.wrong]).toEqual([1, 1]);
  });

  it("zählt zweite Versuche und Übersprungenes getrennt", () => {
    const a = tf("a");
    const queue = [e(a), e(tf("b")), e(tf("c")), e(a, true)];
    const p = sessionPlan(queue, 2, new Map([[queue[0], false]]));
    expect(p.open).toHaveLength(2);
    expect(p.retries).toBe(1);
    expect(p.skipped).toBe(1);
  });

  it("zählt nach dem Zurückgehen schon beantwortete Aufgaben nicht als offen", () => {
    const queue = [e(tf("a")), e(tf("b")), e(tf("c"))];
    const p = sessionPlan(queue, 0, new Map([[queue[0], true], [queue[1], true]]));
    expect(p.open.map((x) => x.pos)).toEqual([3]);
    expect(p.skipped).toBe(0);
  });
});
