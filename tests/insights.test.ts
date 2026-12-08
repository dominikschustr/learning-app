import { describe, expect, it } from "vitest";
import { addAttempt, fitAttempts, mergeAttempts, MAX_ATTEMPTS, shortAttempt, type Attempt } from "@/lib/attempts";
import { encodeCalc } from "@/lib/calc";
import { classifyCalc, computeInsights, examAttempts, numbersIn, type InsightInput } from "@/lib/insights";
import { mergeSync, type SyncData } from "@/lib/merge";
import { MCQuestionSchema, ShortQuestionSchema, TFQuestionSchema, type Question } from "@/lib/schema";
import { review, type ItemState } from "@/lib/srs";
import type { ExamRecord } from "@/lib/store";

const mc = MCQuestionSchema.parse({
  type: "mc",
  id: "m1",
  lecture: "l1",
  prompt: "Which are correct?",
  options: [
    { id: "a", text: "A" },
    { id: "b", text: "B" },
    { id: "c", text: "C", why: "C verwechselt Kosten mit Rendite." },
  ],
  correct: ["a", "b"],
});

const calc = ShortQuestionSchema.parse({
  type: "short",
  id: "c1",
  lecture: "l2",
  verb: "calculate",
  prompt: "WACC?",
  modelAnswer: "…",
  keyPoints: ["…"],
  results: [
    { label: "WACC", value: 8.4, unit: "%" },
    { label: "Wert", value: 1250 },
  ],
  steps: [
    { title: "Eigenkapitalkosten", result: "r_E = 10,2 %" },
    { title: "Fremdkapital nach Steuern", result: "r_D(1−t) = 3,6 %" },
  ],
});

const text = ShortQuestionSchema.parse({
  type: "short",
  id: "s1",
  lecture: "l1",
  verb: "explain",
  prompt: "Explain",
  modelAnswer: "…",
  keyPoints: ["Punkt A", "Punkt B", "Punkt C"],
});

const tfFalse = TFQuestionSchema.parse({ type: "tf", id: "t1", lecture: "l1", statement: "Falsch", answer: false });
const tfTrue = TFQuestionSchema.parse({ type: "tf", id: "t2", lecture: "l1", statement: "Wahr", answer: true });

const questions: Question[] = [mc, calc, text, tfFalse, tfTrue];

let n = 0;
const at = (q: string, ok: boolean, extra: Partial<Attempt> = {}): Attempt => ({
  id: `a${++n}`,
  s: "cf",
  q,
  at: 1_000_000 + n * 60_000,
  ok,
  m: "practice",
  ...extra,
});

function input(patch: Partial<InsightInput> = {}): InsightInput {
  return {
    subjectId: "cf",
    questions,
    lectures: [
      { id: "l1", title: "L1 · Basics" },
      { id: "l2", title: "L2 · WACC" },
    ],
    items: {},
    attempts: [],
    exams: [],
    now: 2_000_000_000,
    ...patch,
  };
}

describe("Versuchs-Log", () => {
  it("ersetzt Einträge mit gleicher id und kürzt auf die Obergrenze", () => {
    let log: Attempt[] = [];
    log = addAttempt(log, at("m1", false));
    log = addAttempt(log, { ...log[0], ok: true });
    expect(log).toHaveLength(1);
    expect(log[0].ok).toBe(true);
    const many = Array.from({ length: MAX_ATTEMPTS + 5 }, (_, i) => at("m1", true, { at: i }));
    expect(addAttempt(many, at("m1", false, { at: 1e12 }))).toHaveLength(MAX_ATTEMPTS);
  });

  it("vereinigt die Logs zweier Geräte ohne Doppelte, auch über mergeSync", () => {
    const shared = at("m1", false);
    const a = [shared, at("t1", true)];
    const b = [shared, at("t2", false)];
    expect(mergeAttempts(a, b).map((x) => x.id)).toEqual([shared.id, a[1].id, b[1].id]);
    const base = { deviceId: "x", counters: {}, xp: 0, activity: {}, items: {}, cards: {}, streak: { current: 0, best: 0, lastDay: null }, dailyGoal: 30, dailyGoalAt: 0, bestCombo: 0, achievements: {}, exams: [], blitzBest: {}, marks: {} } satisfies SyncData;
    expect(mergeSync({ ...base, attempts: a }, { ...base, attempts: b }).attempts).toHaveLength(3);
    // ältere Cloud-Stände ohne Log
    expect(mergeSync({ ...base, attempts: a }, base).attempts).toHaveLength(2);
  });

  it("kürzt fürs Hochladen die ältesten Einträge", () => {
    const log = Array.from({ length: 50 }, (_, i) => at("m1", true, { at: i }));
    const size = log.slice(-10).reduce((s, a) => s + JSON.stringify(a).length + 1, 0);
    const fitted = fitAttempts(log, 1000, 1000 + size);
    expect(fitted).toHaveLength(10);
    expect(fitted[9]).toBe(log[49]);
    expect(fitAttempts(log, 5000, 1000)).toEqual([]);
  });

  it("speichert bei Kurzantworten die verfehlten Kernpunkte und bei Rechenaufgaben die Eingaben", () => {
    expect(shortAttempt(text, { score: 33, missed: ["Punkt B", "Punkt C"] }, "…")).toEqual({ sc: 33, miss: [1, 2] });
    expect(shortAttempt(calc, { score: 50, missed: ["Wert"] }, encodeCalc({ values: ["8,4", " 1.25 "], work: "" }))).toEqual({
      sc: 50,
      v: ["8,4", "1.25"],
    });
  });
});

describe("Rechenfehler einordnen", () => {
  const [wacc, wert] = calc.results;
  it("liest Zahlen aus Zwischenergebnissen, ohne Indizes", () => {
    expect(numbersIn("r_E = 10,2 %")).toEqual([10.2]);
    expect(numbersIn("FCF_1 = 120")).toEqual([120]);
  });

  it("erkennt typische Muster", () => {
    expect(classifyCalc(wacc, "", calc.steps).kind).toBe("blank");
    expect(classifyCalc(wacc, "-8,4", calc.steps).kind).toBe("sign");
    expect(classifyCalc(wert, "12,5", calc.steps).kind).toBe("percent");
    expect(classifyCalc(wert, "1,25", calc.steps).kind).toBe("scale");
    expect(classifyCalc(wacc, "10,2", calc.steps)).toEqual({ kind: "step", step: "Eigenkapitalkosten" });
    expect(classifyCalc(wacc, "8,3", calc.steps).kind).toBe("rounding");
    expect(classifyCalc(wacc, "5", calc.steps).kind).toBe("other");
  });
});

describe("Fehleranalyse", () => {
  it("findet wiederholt gewählte falsche Optionen und zu viel angekreuzte Antworten", () => {
    const attempts = [
      at("m1", false, { sel: ["a", "b", "c"] }),
      at("m1", false, { sel: ["a", "b", "c"] }),
      at("m1", false, { sel: ["a"] }),
      at("m1", true, { sel: ["a", "b"] }),
    ];
    const r = computeInsights(input({ attempts }));
    expect(r.mc.distractors[0]).toMatchObject({ qid: "m1", option: "c", count: 2, attempts: 4, why: "C verwechselt Kosten mit Rendite." });
    expect(r.mc).toMatchObject({ over: 2, under: 1, multiWrong: 3 });
    expect(r.patterns.some((p) => p.id === "distractors")).toBe(true);
  });

  it("ordnet falsche Rechenergebnisse ein und meldet das häufigste Muster", () => {
    const attempts = [
      at("c1", false, { v: ["10,2", "1250"] }),
      at("c1", false, { v: ["10.2", "1250"] }),
      at("c1", true, { v: ["8,4", "1250"] }),
    ];
    const r = computeInsights(input({ attempts }));
    expect(r.calc.errors).toHaveLength(2);
    expect(r.calc.byKind).toEqual([{ kind: "step", count: 2 }]);
    expect(r.patterns.find((p) => p.id === "calc-step")?.ids).toEqual(["c1"]);
  });

  it("zählt verfehlte Kernpunkte und erkennt eine Wahr-Tendenz", () => {
    const attempts = [
      at("s1", false, { miss: [1], sc: 66 }),
      at("s1", false, { miss: [1, 2], sc: 33 }),
      ...Array.from({ length: 8 }, (_, i) => at("t1", i >= 4, { tf: i < 4 })),
      ...Array.from({ length: 8 }, () => at("t2", true, { tf: true })),
    ];
    const r = computeInsights(input({ attempts }));
    expect(r.short.points[0]).toMatchObject({ point: "Punkt B", missed: 2, attempts: 2 });
    expect(r.tf.falseStatements).toMatchObject({ n: 8, wrong: 4 });
    expect(r.tf.trueStatements).toMatchObject({ n: 8, wrong: 0 });
    expect(r.patterns.some((p) => p.id === "tf-true")).toBe(true);
  });

  it("findet Dauerbrenner und Rückfälle im Lernstand", () => {
    let leech: ItemState | undefined;
    for (const ok of [false, false, true, false]) leech = review(leech, ok, 1000);
    let relapse: ItemState | undefined;
    for (const ok of [true, true, false]) relapse = review(relapse, ok, 1000);
    const r = computeInsights(input({ items: { "cf:m1": leech!, "cf:t1": relapse! } }));
    expect(r.leeches.map((l) => l.qid)).toEqual(["m1"]);
    expect(r.relapses.map((l) => l.qid)).toEqual(["t1"]);
  });

  it("nimmt Klausuren mit Antwortzeitpunkt auf", () => {
    const exam: ExamRecord = {
      id: "exam-1",
      subjectId: "cf",
      finishedAt: 10_000_000,
      durationSec: 3600,
      questionIds: ["m1", "t1", "c1", "s1"],
      optionOrder: {},
      answers: {
        m1: { kind: "mc", selected: ["a", "c"] },
        t1: { kind: "tf", value: true },
        c1: { kind: "short", text: encodeCalc({ values: ["10,2", "1250"], work: "" }) },
        s1: { kind: "short", text: "…" },
      },
      results: { m1: false, t1: false, c1: false, s1: false },
      partial: {},
      shortGrades: { s1: { score: 0, hit: [], missed: ["Punkt A"], feedback: "", source: "self" } },
      minutes: 60,
      answeredSec: { m1: 3000, t1: 600 },
    };
    const byId = new Map(questions.map((q) => [q.id, q]));
    const xs = examAttempts([exam], byId);
    expect(xs.find((a) => a.q === "m1")).toMatchObject({ m: "exam", sel: ["a", "c"], pos: 3000 / 3600, at: 10_000_000 - 600_000 });
    expect(xs.find((a) => a.q === "t1")?.tf).toBe(true);
    expect(xs.find((a) => a.q === "c1")?.v).toEqual(["10,2", "1250"]);
    expect(xs.find((a) => a.q === "s1")?.miss).toEqual([0]);
    const r = computeInsights(input({ exams: [exam] }));
    expect(r.examLogged).toBe(4);
    expect(r.calc.byKind[0].kind).toBe("step");
  });

  it("berechnet die Fehlerlandkarte aus dem Lernstand", () => {
    let s: ItemState | undefined;
    for (const ok of [false, true, false]) s = review(s, ok, 1000);
    const r = computeInsights(input({ items: { "cf:m1": s! } }));
    expect(r.map.cells).toEqual([{ lecture: "l1", type: "mc", n: 3, wrong: 2, rate: 2 / 3, ids: ["m1"] }]);
    expect(r.total).toMatchObject({ n: 3, wrong: 2 });
  });
});
