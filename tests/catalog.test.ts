import { afterEach, describe, expect, it } from "vitest";
import { checkCatalog, findSemester } from "@/lib/catalog";
import { getAllContent, getCatalog, getSchools } from "@/lib/content";
import { mergeSync } from "@/lib/merge";
import { syncSnapshot, useApp } from "@/lib/store";
import { accountsToGrant } from "../scripts/grant-access.mjs";

describe("Hochschulen und Semester", () => {
  it("jedes sichtbare Fach steht in einem Semester, jedes Semester hat Fächer", () => {
    const listed = new Set(getCatalog().flatMap((s) => s.semesters.flatMap((x) => x.subjects)));
    expect([...listed].sort()).toEqual(getAllContent().map((c) => c.subject.id).sort());
    expect(findSemester(getCatalog(), { school: "escp", semester: "s2" })?.subjects).toEqual(["sustainability", "law"]);
  });

  it("meldet unbekannte und nicht zugeordnete Fächer", () => {
    const catalog = [{ id: "x", name: "X", programme: "", semesters: [{ id: "s1", name: "Semester 1", subjects: ["a", "typo"] }] }];
    const errors = checkCatalog(catalog, [
      { id: "a", draft: false },
      { id: "b", draft: false },
      { id: "c", draft: true },
    ]);
    expect(errors).toHaveLength(2);
    expect(errors.join()).toContain('"typo"');
    expect(errors.join()).toContain('"b"');
  });

  it("zeigt Hochschulen ohne Fächer nur auf der Website", () => {
    expect(getSchools().map((s) => s.id)).toEqual(["edhec", "escp", "hec", "dauphine"]);
    expect(getCatalog().map((s) => s.id)).toEqual(["escp"]);
  });

  it("findet nichts ohne Auswahl oder wenn es das Semester nicht mehr gibt", () => {
    expect(findSemester(getCatalog(), null)).toBeUndefined();
    expect(findSemester(getCatalog(), { school: "escp", semester: "s9" })).toBeUndefined();
  });
});

describe("Gewähltes Semester", () => {
  afterEach(() => useApp.getState().reset());

  it("gehört zum Konto: die neuere Auswahl gewinnt, ältere Cloud-Stände löschen sie nicht", () => {
    expect(syncSnapshot(useApp.getState())).not.toHaveProperty("course");
    useApp.getState().setCourse("escp", "s2");
    const here = syncSnapshot(useApp.getState());
    const there = { ...here, course: { school: "escp", semester: "s1", at: here.course!.at - 1 } };
    expect(mergeSync(here, there).course?.semester).toBe("s2");
    expect(mergeSync(there, here).course?.semester).toBe("s2");
    const old = { ...here, course: undefined };
    expect(mergeSync(here, old).course?.semester).toBe("s2");
    useApp.getState().applySync(old);
    expect(useApp.getState().course?.semester).toBe("s2");
  });
});

describe("Zugang für bestehende Konten", () => {
  it("bekommen alle, die es vor der Paywall gab, aber niemand doppelt", () => {
    const progress = new Map([["alt", 10], ["neu", 99], ["drin", 5]]);
    const users = new Map([["alt", 200], ["nurRangliste", 20]]);
    expect(accountsToGrant([progress, users], new Map([["drin", 7]]), 50).sort()).toEqual(["alt", "nurRangliste"]);
  });
});
