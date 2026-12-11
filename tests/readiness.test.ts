import { describe, expect, it } from "vitest";
import { CHANCE, DUE_FACTOR, examChance, paperReadiness, readinessLevel } from "@/lib/readiness";
import { PaperSchema } from "@/lib/schema";
import { review, type ItemState } from "@/lib/srs";
import type { ExamRecord } from "@/lib/store";

const paper = PaperSchema.parse({
  id: "p",
  title: "Probeklausur",
  minutes: 90,
  parts: [
    { title: "Part A – T/F", sections: [{ items: [{ q: "a", points: 1 }, { q: "b", points: 1 }] }] },
    { title: "Part B – Exercises", sections: [{ title: "Exercise 1", items: [{ q: "c", points: 4 }, { q: "d", points: 4 }] }] },
  ],
});

const NOW = 1_000_000_000;
const exam = (finishedAt: number, results: Record<string, boolean | null>): ExamRecord => ({
  id: "e",
  subjectId: "s",
  finishedAt,
  durationSec: 60,
  questionIds: Object.keys(results),
  optionOrder: {},
  answers: {},
  results,
  partial: {},
  shortGrades: {},
  paper: "p",
});

describe("Einschätzung einer Probeklausur", () => {
  it("gibt ohne bearbeitete Aufgabe keine Stufe, rechnet offene Aufgaben aber vorsichtig", () => {
    const r = paperReadiness(paper, () => undefined, [], NOW);
    expect(r.level).toBeNull();
    expect(r.open).toBe(4);
    expect(r.coverage).toBe(0);
    expect(r.expected).toBeCloseTo(10 * CHANCE.open);
  });

  it("gewichtet nach Punkten: falsche Rechenaufgaben drücken stärker als falsche Aussagen", () => {
    const right = review(undefined, true, NOW - 1000);
    const wrong = review(undefined, false, NOW - 1000);
    const st: Record<string, ItemState> = { a: wrong, b: wrong, c: right, d: right };
    const r = paperReadiness(paper, (id) => st[id], [], NOW);
    expect(r.expected).toBeCloseTo(2 * CHANCE.wrong + 8 * CHANCE.first);
    expect(r.coverage).toBe(1);
    // größte Lücke: Part A verliert 2 × 0,8 = 1,6 P., Part B nur 8 × 0,15 = 1,2 P.
    expect(r.gap?.part).toBe(0);
    expect(r.gap?.lost).toBeCloseTo(1.6);
  });

  it("nimmt je Aufgabe den jüngsten Beleg – Klausur oder Übung", () => {
    const practicedWrong = review(undefined, false, NOW - 5000);
    const st: Record<string, ItemState> = { c: practicedWrong };
    // Klausur danach: c richtig → zählt die Klausur
    const later = paperReadiness(paper, (id) => st[id], [exam(NOW - 1000, { c: true })], NOW);
    // Klausur davor: c richtig, danach falsch geübt → zählt die Übung
    const earlier = paperReadiness(paper, (id) => st[id], [exam(NOW - 9000, { c: true })], NOW);
    const rest = 6 * CHANCE.open;
    expect(later.expected).toBeCloseTo(rest + 4 * examChance(1));
    expect(earlier.expected).toBeCloseTo(rest + 4 * CHANCE.wrong);
  });

  it("zählt fällige Wiederholungen etwas schwächer", () => {
    const right = review(undefined, true, 0); // Box 2, seit Langem fällig
    const r = paperReadiness(paper, (id) => (id === "a" ? right : undefined), [], NOW);
    expect(r.expected).toBeCloseTo(CHANCE.first * DUE_FACTOR + 9 * CHANCE.open);
  });

  it("ignoriert unbewertete Klausurantworten", () => {
    const r = paperReadiness(paper, () => undefined, [exam(NOW, { c: null })], NOW);
    expect(r.open).toBe(4);
  });

  it("ordnet Stufen nach dem erwarteten Anteil", () => {
    expect(readinessLevel(0.9).label).toBe("Sitzt sicher");
    expect(readinessLevel(0.75).label).toBe("Gut vorbereitet");
    expect(readinessLevel(0.55).tone).toBe("warn");
    expect(readinessLevel(0.3).tone).toBe("bad");
  });
});
