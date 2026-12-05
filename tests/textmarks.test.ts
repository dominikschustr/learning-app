import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FormulaText, formulaParts, formulaPlain } from "@/components/FormulaText";
import { mergeSync, type SyncData } from "@/lib/merge";
import { addSpans, removeSpans, resolveSpans, splitAtSpans, type CaseMarks } from "@/lib/textmarks";

const TEXTS = ["The division manufactures products A and B.", "Overhead costs are prorated to direct labour time."];

describe("Textmarker: Bereiche", () => {
  it("fügt hinzu, schneidet Leerraum ab und verbindet überlappende Stellen", () => {
    let spans = addSpans([], [{ p: 0, s: 3, e: 13 }], TEXTS); // " division " → ohne Rand-Leerraum
    expect(spans).toEqual([{ p: 0, s: 4, e: 12, q: "division" }]);
    spans = addSpans(spans, [{ p: 0, s: 8, e: 25 }], TEXTS);
    expect(spans).toEqual([{ p: 0, s: 4, e: 25, q: "division manufactures" }]);
    // nur Leerraum → nichts
    expect(addSpans([], [{ p: 0, s: 3, e: 4 }], TEXTS)).toEqual([]);
  });

  it("markiert über Absätze hinweg und entfernt Teile, Reste bleiben markiert", () => {
    const all = addSpans(
      [],
      [
        { p: 0, s: 26, e: TEXTS[0].length },
        { p: 1, s: 0, e: 14 },
      ],
      TEXTS,
    );
    expect(all.map((s) => s.q)).toEqual(["products A and B.", "Overhead costs"]);
    const cut = removeSpans(all, [{ p: 0, s: 37, e: 40 }], TEXTS); // „and“
    expect(cut.map((s) => s.q)).toEqual(["products A", "B.", "Overhead costs"]);
  });

  it("findet Markierungen wieder, wenn sich der Falltext verschoben hat, und lässt verschwundene weg", () => {
    const spans = addSpans([], [{ p: 1, s: 0, e: 14 }], TEXTS);
    const changed = ["Intro.", TEXTS[0], "Note: " + TEXTS[1]];
    expect(resolveSpans(spans, changed)).toEqual([{ p: 2, s: 6, e: 20, q: "Overhead costs" }]);
    expect(resolveSpans(spans, ["Ganz anderer Text."])).toEqual([]);
    expect(resolveSpans(spans, TEXTS)).toEqual(spans);
  });

  it("zählt Stellen im angezeigten Text, auch mit Indizes", () => {
    const text = "Cost of equity r_E is 8%.";
    expect(formulaPlain(text)).toBe("Cost of equity rE is 8%.");
    const pieces = splitAtSpans(formulaParts(text), [{ s: 15, e: 17 }]);
    expect(pieces.map((p) => [p.t, p.part.k ?? "", p.mark])).toEqual([
      ["Cost of equity ", "", -1],
      ["r", "", 0],
      ["E", "sub", 0],
      [" is 8%.", "", -1],
    ]);
    // Darstellung ohne Markierungen unverändert
    expect(renderToStaticMarkup(createElement(FormulaText, { text }))).toBe("<span>Cost of equity r<sub>E</sub> is 8%.</span>");
  });
});

describe("Textmarker: Synchronisation", () => {
  const base = (deviceId: string, caseMarks?: Record<string, CaseMarks>): SyncData => ({
    deviceId,
    counters: {},
    xp: 0,
    activity: {},
    items: {},
    cards: {},
    streak: { current: 0, best: 0, lastDay: null },
    dailyGoal: 30,
    dailyGoalAt: 0,
    bestCombo: 0,
    achievements: {},
    exams: [],
    blitzBest: {},
    marks: {},
    ...(caseMarks ? { caseMarks } : {}),
  });
  const span = { p: 0, s: 0, e: 3, q: "The" };

  it("nimmt je Fall den zuletzt geänderten Stand, auch das Entfernen; ältere Cloud-Stände ohne Markierungen bleiben heil", () => {
    const a = base("a", { "mc:vm11": { spans: [span], at: 10 }, "mc:vm12": { spans: [span], at: 50 } });
    const b = base("b", { "mc:vm11": { spans: [], at: 20 }, "mc:vm13": { spans: [span], at: 5 } });
    for (const m of [mergeSync(a, b).caseMarks!, mergeSync(b, a).caseMarks!]) {
      expect(m["mc:vm11"].spans).toEqual([]);
      expect(m["mc:vm12"].spans).toEqual([span]);
      expect(m["mc:vm13"].spans).toEqual([span]);
    }
    expect(mergeSync(a, base("old")).caseMarks).toEqual(a.caseMarks);
    expect(mergeSync(base("old"), a).caseMarks).toEqual(a.caseMarks);
  });

  it("speichert Markierungen im Lernstand und übernimmt sie aus dem Sync", async () => {
    const { useApp, syncSnapshot } = await import("@/lib/store");
    vi.useFakeTimers();
    try {
      vi.setSystemTime(1000);
      useApp.getState().reset();
      useApp.getState().setCaseMarks("mc:vm11", [span]);
      expect(syncSnapshot(useApp.getState()).caseMarks).toEqual({ "mc:vm11": { spans: [span], at: 1000 } });
      // älterer Cloud-Stand ohne caseMarks lässt die lokalen stehen
      useApp.getState().applySync({ ...syncSnapshot(useApp.getState()), deviceId: "cloud", caseMarks: undefined });
      expect(useApp.getState().caseMarks["mc:vm11"].spans).toEqual([span]);
    } finally {
      vi.useRealTimers();
    }
  });
});
