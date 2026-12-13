import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DUCK_KINDS, DUCKS, duckProgress, pickDuck, type DuckKind } from "../src/lib/ducks";
import { comboPrize, escapeDuck, funVerdict, hitDuck, interjection, isAdrian, NIGHT_INTERJECTIONS, pickFresh, SECRETS, sendDuck, soundFor, typeSecret, useFun, useFunStage } from "../src/lib/fun";
import { ACHIEVEMENTS } from "../src/lib/gamification";
import { useApp } from "../src/lib/store";
import { useToasts } from "../src/lib/toast";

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
    for (const n of [3, 5, 7, 10, 15, 20, 25, 30]) expect(comboPrize(n)?.text).toContain(`${n}er-Combo`);
  });
  it("hat für jede Trefferquote ein Urteil", () => {
    expect(new Set([0, 0.2, 0.5, 0.7, 0.9, 1].map(funVerdict)).size).toBe(6);
  });
});

describe("Entenjagd", () => {
  const AT = { x: 0.5, y: 0.9 };
  let now = 0;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    useApp.getState().reset();
    useToasts.setState({ toasts: [] });
    useFunStage.setState({ ducks: [], bubble: null });
    useFun.setState({ on: true, sound: false, ducks: 0, kinds: {}, escaped: 0, burst: 0 });
    now += 1_000_000;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const send = (kind: DuckKind) => {
    sendDuck(kind);
    return useFunStage.getState().ducks.at(-1)!.id;
  };
  /** Schießt, bis die Ente erledigt ist; step = ms zwischen zwei Enten. */
  const kill = (kind: DuckKind, step = 60_000) => {
    const id = send(kind);
    now += step;
    for (let i = 0; i < DUCKS[kind].hp; i++) hitDuck(id, AT, now);
  };
  const has = (id: string) => !!useApp.getState().achievements[id];

  it("jedes Enten-Abzeichen hat einen Fortschritt und umgekehrt", () => {
    const ids = ACHIEVEMENTS.filter((a) => a.id.startsWith("duck-")).map((a) => a.id);
    expect(Object.keys(duckProgress(useFun.getState())).sort()).toEqual(ids.sort());
  });

  it("erste Ente: Abzeichen genau einmal", () => {
    kill("normal");
    kill("normal");
    vi.advanceTimersByTime(2000);
    expect(useFun.getState().ducks).toBe(2);
    expect(useToasts.getState().toasts.map((t) => t.title)).toEqual(["Ente gut, alles gut"]);
  });

  it("die Boss-Gans hält fünf Treffer aus", () => {
    const id = send("goose");
    for (let i = 0; i < 4; i++) hitDuck(id, AT, now);
    expect(has("duck-goose")).toBe(false);
    hitDuck(id, AT, now);
    hitDuck(id, AT, now); // schon erledigt
    expect(has("duck-goose")).toBe(true);
    expect(useFun.getState().kinds.goose).toBe(1);
  });

  it("Goldenten zählen fünffach, Küken gar nicht", () => {
    kill("gold");
    expect(useFun.getState().ducks).toBe(5);
    kill("chick");
    expect(useFun.getState().ducks).toBe(5);
    expect(has("duck-chick")).toBe(true);
    kill("gold");
    expect(has("duck-10")).toBe(true);
  });

  it("Hattrick nur innerhalb von fünf Sekunden", () => {
    for (let i = 0; i < 3; i++) kill("normal", 3000);
    expect(has("duck-burst")).toBe(false);
    for (let i = 0; i < 3; i++) kill("normal", 1000);
    expect(has("duck-burst")).toBe(true);
  });

  it("alle Arten: fünf reichen, das Küken braucht es nicht", () => {
    for (const k of DUCK_KINDS) if (k !== "chick" && k !== "goose") kill(k);
    expect(has("duck-all")).toBe(false);
    kill("goose");
    expect(has("duck-all")).toBe(true);
  });

  it("alle 25 Enten schlagen sie zurück", () => {
    useFun.setState({ ducks: 24 });
    kill("normal");
    expect(useFunStage.getState().ducks).toHaveLength(8);
  });

  it("entkommene Enten zählen, erlegte nicht", () => {
    for (let i = 0; i < 20; i++) escapeDuck(send("normal"));
    const id = send("normal");
    hitDuck(id, AT, now);
    escapeDuck(id);
    expect(useFun.getState().escaped).toBe(20);
    expect(has("duck-escaped")).toBe(true);
  });

  it("jede Art kann vorkommen", () => {
    expect(new Set(Array.from({ length: 100 }, (_, i) => pickDuck(() => i / 100))).size).toBe(DUCK_KINDS.length);
  });
});

describe("Geheimwörter und Zwischenrufe", () => {
  it("erkennt Wörter, auch mitten im Getippten", () => {
    const type = (text: string) => {
      let typed = "";
      const found: string[] = [];
      for (const key of text) {
        const r = typeSecret(typed, key);
        typed = r.typed;
        if (r.word) found.push(r.word);
      }
      return found;
    };
    for (const w of Object.keys(SECRETS)) expect(type(`xy${w.toUpperCase()}`)).toEqual([w]);
    expect(type("quakquak")).toEqual(["quak", "quak"]);
    expect(type("qua k")).toEqual([]);
    expect(typeSecret("qua", "Shift")).toEqual({ typed: "qua", word: null });
  });
  it("nachts geht es ums Schlafen", () => {
    for (const h of [23, 0, 4]) expect(NIGHT_INTERJECTIONS).toContain(interjection(h));
    for (const h of [5, 14, 22]) expect(NIGHT_INTERJECTIONS).not.toContain(interjection(h));
  });
});
