import { describe, expect, it } from "vitest";
import { comboPrize, funVerdict, isAdrian, pickFresh, soundFor } from "../src/lib/fun";

const first = <T,>(l: readonly T[]) => l[0];

describe("Töne", () => {
  it("erkennt Adrian am Anzeigenamen", () => {
    for (const n of ["Adrian", "adrian", " ADRIAN ", "Adrian K.", "Adrian_99"]) expect(isAdrian(n)).toBe(true);
    for (const n of [undefined, "", "Dominik", "Adriana", "Max Adrian"]) expect(isAdrian(n)).toBe(false);
  });
  it("ohne Spaßmodus hört nur Adrian etwas, und nur bei richtigen Antworten", () => {
    const off = { on: false, sound: true };
    expect(soundFor({ ...off, correct: true, adrian: true }, first)).toBe("groan");
    expect(soundFor({ ...off, correct: false, adrian: true }, first)).toBeNull();
    expect(soundFor({ ...off, correct: true, adrian: false }, first)).toBeNull();
    expect(soundFor({ ...off, correct: false, adrian: false }, first)).toBeNull();
  });
  it("im Spaßmodus gibt es für alle Töne, bei richtig andere als bei falsch", () => {
    const all = <T,>(correct: boolean) => {
      let list: readonly T[] = [];
      soundFor({ on: true, sound: true, adrian: false, correct }, (l) => ((list = l as unknown as T[]), l[0]));
      return list;
    };
    expect(all(true).length).toBeGreaterThan(2);
    expect(all(true).filter((s) => all(false).includes(s))).toEqual([]);
  });
  it("„Töne“ aus macht alles stumm, auch bei Adrian", () => {
    for (const on of [true, false]) expect(soundFor({ on, sound: false, correct: true, adrian: true }, first)).toBeNull();
  });
});

describe("Auswahl und Belohnungen", () => {
  it("nimmt nie zweimal hintereinander denselben Eintrag", () => {
    const list = ["a", "b", "c"];
    let prev = "";
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const x = pickFresh(list);
      expect(x).not.toBe(prev);
      seen.add((prev = x));
    }
    expect(seen.size).toBe(3);
    expect(pickFresh(["x"])).toBe("x");
  });
  it("belohnt runde Combos", () => {
    expect([1, 2, 4, 26].map(comboPrize)).toEqual([null, null, null, null]);
    for (const n of [3, 5, 10, 15, 20, 25, 30]) expect(comboPrize(n)?.text).toContain(`${n}er-Combo`);
  });
  it("hat für jede Trefferquote ein Urteil", () => {
    expect(new Set([0, 0.2, 0.5, 0.7, 0.9, 1].map(funVerdict)).size).toBe(6);
  });
});
