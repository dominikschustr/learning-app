import { describe, expect, it } from "vitest";
import { BOX_INTERVALS, intervalLabel, nextBox, review } from "@/lib/srs";

describe("Anki-Bewertung", () => {
  it("setzt neue Karten je nach Bewertung in Box 1–3", () => {
    expect(nextBox(undefined, "again")).toBe(1);
    expect(nextBox(undefined, "hard")).toBe(1);
    expect(nextBox(undefined, "good")).toBe(2);
    expect(nextBox(undefined, "easy")).toBe(3);
  });

  it("schwer hält die Box, einfach springt zwei weiter, höchstens Box 5", () => {
    const b3 = review(review(undefined, true, 0, "easy"), true, 0, "hard");
    expect(b3.box).toBe(3);
    expect(nextBox(b3, "easy")).toBe(5);
    expect(nextBox({ ...b3, box: 5 }, "easy")).toBe(5);
    expect(nextBox(b3, "again")).toBe(1);
  });

  it("zählt schwer als gewusst und nochmal als nicht gewusst", () => {
    const s = review(undefined, true, 0, "hard");
    expect(s.lastCorrect).toBe(true);
    expect(s.due).toBe(BOX_INTERVALS[1]);
    expect(review(s, false, 0, "again").wrong).toBe(1);
  });

  it("ohne Bewertung verhält sich review wie bisher", () => {
    expect(review(undefined, true, 0).box).toBe(2);
    expect(review(undefined, false, 0).box).toBe(1);
  });

  it("beschriftet die Abstände", () => {
    expect([1, 2, 3].map(intervalLabel)).toEqual(["10 Min", "1 Tag", "3 Tage"]);
  });
});
