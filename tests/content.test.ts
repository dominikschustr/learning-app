import { describe, expect, it } from "vitest";
import { getAllContent, loadAllContent, paperQuestions, practiceContent } from "@/lib/content";
import { buildQueue } from "@/lib/queue";
import { tableRun } from "@/lib/tables";

describe("Content", () => {
  it("Klausuren heißen überall gleich: „<Jahr> exam“, offizielle Probeklausuren „<Jahr> mock exam“, eigene „Concept mock exam <Nr.>“", () => {
    for (const { subject, papers } of loadAllContent()) {
      const past = papers.filter((p) => p.origin.kind === "altklausur").map((p) => p.title);
      const own = papers.filter((p) => p.origin.kind === "neu").map((p) => p.title);
      for (const t of past) expect(t, subject.id).toMatch(/^20\d{2}(\/\d{2})? (mock )?exam( \([^)]+\))?$/);
      expect(own, subject.id).toEqual(own.map((_, i) => `Concept mock exam ${i + 1}`));
      expect(new Set(past).size, subject.id).toBe(past.length);
      // erst die echten, die jüngsten oben, danach die selbst erstellten
      expect(papers.map((p) => p.title), subject.id).toEqual([...past, ...own]);
      const years = past.map((t) => Number(t.slice(0, 4)));
      expect(years, subject.id).toEqual(years.toSorted((a, b) => b - a));
    }
  });

  it("Sternchen für Fettung nur in gegliederten Lösungen (outline), sonst stünden sie sichtbar im Text", () => {
    for (const { questions, cases } of loadAllContent())
      for (const item of [...questions, ...cases])
        expect(JSON.stringify({ ...item, outline: undefined }).includes("**"), item.id).toBe(false);
  });

  it("keine Klausur steht doppelt in der App: zwei Klausuren teilen höchstens ein Drittel ihrer Fragen", () => {
    for (const { subject, papers } of loadAllContent()) {
      const sets = papers.map((p) => ({ title: p.title, ids: new Set(paperItems(p).map((i) => i.q)) }));
      for (const [i, a] of sets.entries())
        for (const b of sets.slice(i + 1)) {
          const shared = [...a.ids].filter((id) => b.ids.has(id)).length;
          expect(shared / Math.min(a.ids.size, b.ids.size), `${subject.id}: ${a.title} / ${b.title}`).toBeLessThan(1 / 3);
        }
    }
  });

  it("alle Fächer (auch Entwürfe) sind gültig", () => {
    expect(loadAllContent().length).toBeGreaterThan(0);
  });

  it("jedes sichtbare Fach hat Fragen und reicht für eine Simulation", () => {
    const all = getAllContent();
    expect(all.length).toBeGreaterThan(0);
    for (const c of all) expect(c.questions.length).toBeGreaterThan(0);
  });

  it("Fach-ids und Kürzel sind eindeutig", () => {
    const all = loadAllContent();
    expect(new Set(all.map((c) => c.subject.id)).size).toBe(all.length);
    expect(new Set(all.map((c) => c.subject.short.toLowerCase())).size).toBe(all.length);
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ShortResult } from "@/components/Questions";
import { getFormulas, getFrameworks, getSummaries, getTexts } from "@/lib/content";
import { paperItems } from "@/lib/schema";

describe("Lesetexte", () => {
  it("alle Lesetexte gehören zu einem Kapitel ihres Fachs", () => {
    for (const c of loadAllContent()) for (const t of getTexts(c.subject.id)) expect(t.sections.length).toBeGreaterThan(0);
  });

  it.each(["management-control", "marketing", "accounting", "strategy"])("jedes Kapitel von %s hat einen gültigen Text", (id) => {
    const content = getAllContent().find((c) => c.subject.id === id)!;
    const texts = getTexts(id);
    expect(texts.map((t) => t.lecture).sort()).toEqual(content.subject.lectures.map((l) => l.id).sort());
    for (const t of texts) expect(t.sections.length).toBeGreaterThan(0);
  });
});

describe("Fallstudien", () => {
  it("jeder Fall wird von mindestens einer Frage genutzt", () => {
    for (const c of loadAllContent()) {
      const used = new Set(c.questions.map((q) => q.case).filter(Boolean));
      for (const k of c.cases) expect(used, `${c.subject.id}: Fall ${k.id}`).toContain(k.id);
    }
  });
});

describe("Framework-Steckbriefe", () => {
  it("sind gültig und decken bei Strategy jedes Kapitel ab", () => {
    for (const c of loadAllContent()) getFrameworks(c.subject.id);
    const strategy = getAllContent().find((c) => c.subject.id === "strategy")!;
    const lectures = new Set(getFrameworks("strategy").map((f) => f.lecture));
    for (const l of strategy.subject.lectures) expect(lectures, l.id).toContain(l.id);
  });
});

describe("HRM – Multiple-Choice-Set", () => {
  const hr = loadAllContent().find((c) => c.subject.id === "hr")!;
  const set = hr.questions.filter((q) => q.mcSet);

  it("hat in jedem Kapitel 30 Single-Choice-Fragen mit genau einer richtigen Antwort", () => {
    for (const l of hr.subject.lectures) {
      const qs = set.filter((q) => q.lecture === l.id);
      expect(qs, l.id).toHaveLength(30);
      for (const q of qs) {
        expect(q.type, q.id).toBe("mc");
        if (q.type !== "mc") continue;
        expect(q.single, q.id).toBe(true);
        expect(q.correct, q.id).toHaveLength(1);
        expect(q.paperOnly, q.id).toBe(false);
      }
    }
  });

  it("jede Frage nennt ihre Herkunft: Lecture-Folien, Kahoot oder Theorievideo", () => {
    for (const q of set) {
      expect(q.basis.length, q.id).toBeGreaterThan(0);
      for (const b of q.basis) expect(["slides", "video", "quiz"], q.id).toContain(b.kind);
    }
    // Theorievideos zu H1 (RBV), H3/H4 (R&S, Employer Branding), H5 (PM), H6/H7 (Rewards); H2 hat kein Video
    for (const id of ["h1", "h3", "h4", "h5", "h6", "h7"])
      expect(set.some((q) => q.lecture === id && q.basis.some((b) => b.kind === "video")), id).toBe(true);
  });
});

describe("Management Control – MCQ im Klausurstil", () => {
  const mc = loadAllContent().find((c) => c.subject.id === "management-control")!;
  const set = mc.questions.filter((q) => q.mcSet);

  it("hat in jedem Kapitel Single-Choice-Fragen mit genau einer richtigen Antwort und einer Begründung je Option", () => {
    for (const l of mc.subject.lectures) expect(set.filter((q) => q.lecture === l.id).length, l.id).toBeGreaterThanOrEqual(12);
    for (const q of set) {
      expect(q.type, q.id).toBe("mc");
      if (q.type !== "mc") continue;
      expect(q.single, q.id).toBe(true);
      expect(q.correct, q.id).toHaveLength(1);
      expect(q.paperOnly, q.id).toBe(false);
      for (const o of q.options) expect(o.why, `${q.id}/${o.id}`).toMatch(o.id === q.correct[0] ? /^Right:/ : /^Wrong:/);
    }
  });
});

describe("Management Control – Objective oder CPV", () => {
  const mc = loadAllContent().find((c) => c.subject.id === "management-control")!;
  const byId = new Map(mc.questions.map((q) => [q.id, q]));

  it.each([["p7", 1], ["p8", 2], ["p9", 2]] as const)("%s zeigt die 12 Aussagen je Text als eine Tabelle", (id, tables) => {
    const ids = paperItems(mc.papers.find((p) => p.id === id)!).map((i) => i.q);
    const starts = new Set(ids.flatMap((_, i) => {
      const run = tableRun(ids, i, byId);
      if (run) expect(run.ids).toHaveLength(12);
      return run ? [run.start] : [];
    }));
    expect(starts.size).toBe(tables);
  });

  it.each(["p8", "p9"])("%s enthält nur die beiden Tabellen und die Aufgabe zu Lead und Lag indicator", (id) => {
    const items = paperItems(mc.papers.find((p) => p.id === id)!);
    expect(items.filter((i) => !i.q.includes("-o")).map((i) => i.q)).toEqual([`sa-${id}-01`]);
    expect(new Set(items.map((i) => byId.get(i.q)!.lecture))).toEqual(new Set(["s34"]));
  });

  it("die Übungen haben zu jedem Kapitel mindestens drei Fallaufgaben mit gegliederter Lösung oder Lösungsweg", () => {
    const set = mc.questions.filter((q) => q.tutorial);
    for (const l of mc.subject.lectures) expect(set.filter((q) => q.lecture === l.id).length, l.id).toBeGreaterThanOrEqual(3);
    for (const q of set) {
      expect(q.type === "short" && (!!q.outline || q.steps.length > 0), q.id).toBe(true);
      expect(q.paperOnly, q.id).toBe(false);
    }
  });

  it("beim Üben kommt zu einer Aussage immer die ganze Tabelle", () => {
    const papers = paperQuestions(mc);
    const queue = (ids: string[], random = false) =>
      buildQueue({ mode: "papers", subjectId: "management-control", questions: [], items: {}, now: 0, papers, ids, random }).map((q) => q.id);
    const table = Array.from({ length: 12 }, (_, i) => `mc-p8-o${String(i + 1).padStart(2, "0")}`);
    expect(queue(["mc-p8-o05"])).toEqual(table);
    expect(queue(["mc-p8-o05", "mc-p8-o02", "sa-p7-01"])).toEqual([...table, "sa-p7-01"]);
    expect(queue(table, true)).toEqual(table);
  });

  it("andere Fragen bleiben einzeln", () => {
    const others = mc.papers.filter((p) => !["p7", "p8", "p9"].includes(p.id));
    for (const p of others) {
      const ids = paperItems(p).map((i) => i.q);
      ids.forEach((q, i) => expect(tableRun(ids, i, byId), q).toBeNull());
    }
  });
});

describe("Accounting", () => {
  const acc = loadAllContent().find((c) => c.subject.id === "accounting")!;

  it("hat nur Single-Choice-Fragen mit genau einer richtigen Antwort (außer im Quiz der Vorlesung)", () => {
    for (const q of acc.questions)
      if (q.type === "mc" && !q.quiz) {
        expect(q.single, q.id).toBe(true);
        expect(q.correct, q.id).toHaveLength(1);
      }
  });

  it("hat in jedem Kapitel die Check-up-Fragen vom Ende der Vorlesung", () => {
    for (const l of acc.subject.lectures)
      expect(acc.questions.filter((q) => q.checkup && q.lecture === l.id).length, l.id).toBeGreaterThan(0);
    expect(acc.questions.filter((q) => q.checkup)).toHaveLength(45);
  });

  it("hat das Quiz zu Topic 1–5 vollständig und in Originalreihenfolge", () => {
    const quiz = acc.questions.filter((q) => q.quiz);
    const per = Object.fromEntries(acc.subject.lectures.map((l) => [l.id, quiz.filter((q) => q.lecture === l.id).length]));
    expect(per).toEqual({ t1: 11, t2: 11, t3: 12, t4: 10, t5: 10 });
    for (const q of quiz) {
      expect(q.basis[0]?.kind, q.id).toBe("quiz");
      expect(q.checkup || q.mcSet || q.paperOnly, q.id).toBe(false);
    }
    for (const l of ["t1", "t2", "t3", "t4", "t5"]) {
      const nums = quiz.filter((q) => q.lecture === l).map((q) => Number(q.basis[0].ref.split("Question ")[1]));
      expect(nums, l).toEqual(nums.map((_, i) => i + 1));
    }
  });

  it("jede Frage nennt ihre Grundlage (Altklausur, Folien oder Übung), jede offene Aufgabe hat einen Lösungsweg", () => {
    for (const q of acc.questions) {
      expect(q.basis.length, q.id).toBeGreaterThan(0);
      if (q.type === "short") expect(q.steps.length, q.id).toBeGreaterThan(0);
    }
  });

  it("hat in T1 sechs Zusatzaufgaben zur Darstellung (Single/Two statements, Nature/Function) als Klausuraufgaben", () => {
    const extra = acc.questions.filter((q) => q.extra);
    expect(extra).toHaveLength(6);
    const inPapers = new Set(paperQuestions(acc).map((q) => q.id));
    const inPractice = new Set(practiceContent(acc).questions.map((q) => q.id));
    for (const q of extra) {
      expect(q.lecture, q.id).toBe("t1");
      expect(q.case, q.id).toBeTruthy();
      expect(inPapers.has(q.id), q.id).toBe(true);
      expect(inPractice.has(q.id), q.id).toBe(false);
    }
  });

  it("übt die Übungsfälle der Vorlesung aus jedem Topic", () => {
    for (const l of acc.subject.lectures)
      expect(
        acc.questions.some((q) => q.lecture === l.id && q.basis.some((b) => b.kind === "case")),
        l.id,
      ).toBe(true);
  });
});

describe("Marketing", () => {
  const mk = getAllContent().find((c) => c.subject.id === "marketing")!;

  it("jede Frage nennt ihre Grundlage (Altklausur, Quiz, Folien, Übung oder eigene Aufgabe)", () => {
    for (const q of mk.questions) expect(q.basis.length, q.id).toBeGreaterThan(0);
  });

  it("hat beide DDM quizzes (Session 1–5 ohne Dopplungen, Session 6–10) als eigenen Quiz-Modus", () => {
    const quiz = mk.questions.filter((q) => q.quiz);
    const per = Object.fromEntries(mk.subject.lectures.map((l) => [l.id, quiz.filter((q) => q.lecture === l.id).length]));
    expect(per).toEqual({ s01: 10, s02: 13, s03: 8, s04: 10, s05: 10, s06: 7, s07: 7, s08: 7, s09: 6, s10: 3 });
    const statements = quiz.map((q) => (q.type === "tf" ? q.statement : ""));
    expect(new Set(statements).size).toBe(81);
    // Session 6–10: alle 30 Fragen des Quiz, jede genau einmal
    const refs = quiz.filter((q) => q.basis[0]?.source === "DDM quiz Session 6–10").map((q) => q.basis[0]?.ref);
    expect(new Set(refs)).toEqual(new Set(Array.from({ length: 30 }, (_, i) => `No. ${i + 1}`)));
    for (const q of quiz) {
      expect(q.type, q.id).toBe("tf");
      expect(q.basis[0]?.kind, q.id).toBe("quiz");
      expect(q.checkup || q.mcSet || q.paperOnly, q.id).toBe(false);
    }
  });

  it("jedes Kapitel hat Aufgaben aus Altklausuren oder im Klausurstil", () => {
    for (const l of mk.subject.lectures)
      expect(
        mk.questions.filter((q) => q.lecture === l.id && q.basis.some((b) => b.kind === "exam" || b.kind === "own")).length,
        l.id,
      ).toBeGreaterThanOrEqual(5);
  });
});

describe("Corporate Finance", () => {
  const cf = getAllContent().find((c) => c.subject.id === "corporate-finance")!;

  it("jedes Kapitel hat Formeln und Rechenaufgaben, aber keine Multiple-Choice-Fragen zum Üben", () => {
    const formulas = new Set(getFormulas("corporate-finance").map((f) => f.lecture));
    const summary = getSummaries().find((s) => s.subject.id === "corporate-finance")!;
    for (const l of cf.subject.lectures) {
      expect(formulas, l.id).toContain(l.id);
      expect(summary.items.filter((i) => i.lecture === l.id && i.calc).length, l.id).toBeGreaterThanOrEqual(5);
    }
    // Multiple Choice und True/False nur in den Übungsaufgaben und Übungsblättern (eigene Modi), nicht beim Üben
    expect(summary.items.some((i) => i.type !== "short" && !i.quiz && !i.tutorial)).toBe(false);
  });

  it("Probeklausuren haben 20 Punkte wie die echte Klausur, Ergebnisse von Rechenaufgaben sind endlich", () => {
    for (const p of cf.papers) {
      expect(paperItems(p).reduce((s, i) => s + i.points, 0), p.id).toBeCloseTo(20, 6);
    }
    for (const q of cf.questions) if (q.type === "short") for (const r of q.results) expect(Number.isFinite(r.value), q.id).toBe(true);
  });

  it("Übungsaufgaben: in Kapitelreihenfolge, jede mit Quelle, Rechenaufgaben mit Lösungsweg", () => {
    const quiz = cf.questions.filter((q) => q.quiz);
    expect(quiz.length).toBeGreaterThanOrEqual(100);
    const order = cf.subject.lectures.map((l) => l.id);
    const idx = quiz.map((q) => order.indexOf(q.lecture));
    expect(idx).toEqual([...idx].sort((a, b) => a - b));
    for (const q of quiz) {
      expect(q.basis[0]?.kind, q.id).toBe("quiz");
      expect(q.paperOnly || q.extra || q.mcSet || q.checkup, q.id).toBe(false);
      if (q.type === "short") expect(q.steps.length, q.id).toBeGreaterThan(0);
      if (q.type === "mc" && q.single) expect(q.correct, q.id).toHaveLength(1);
    }
  });

  it("Übungsblätter: Document 1 und 2 vollständig, jede Aufgabe mit Quelle und Lösungsweg", () => {
    const tut = cf.questions.filter((q) => q.tutorial);
    expect(tut.length).toBe(47);
    expect(cf.subject.quizTable).toBe(true);
    const sources = [...new Set(tut.map((q) => q.basis[0].source))];
    expect(sources).toHaveLength(7);
    for (const s of sources) expect(s).toMatch(/^Document [12] · Part \d – /);
    for (const q of tut) {
      expect(q.basis[0].kind, q.id).toBe("case");
      expect(q.basis[0].ref, q.id).not.toBe("");
      expect(q.topic, q.id).not.toBe("");
      expect(q.quiz || q.paperOnly || q.mcSet, q.id).toBe(false);
      if (q.type === "short") expect(q.steps.length, q.id).toBeGreaterThan(0);
      if (q.type === "mc") expect(q.correct, q.id).toHaveLength(1);
    }
  });
});

import { renderFormula } from "@/lib/tex";

describe("Formelübersicht", () => {
  it("jede Formel ist gültiges LaTeX und erklärt ihre Symbole", () => {
    for (const c of loadAllContent())
      for (const f of getFormulas(c.subject.id)) {
        expect(() => renderFormula(f), f.id).not.toThrow();
        expect(f.vars.length, f.id).toBeGreaterThan(0);
      }
  });
});

describe("Gegliederte Musterlösungen", () => {
  it("jede offene Strategy-Frage hat eine gegliederte Antwort", () => {
    const c = loadAllContent().find((s) => s.subject.id === "strategy")!;
    const missing = c.questions.filter((q) => q.type === "short" && !q.outline).map((q) => q.id);
    expect(missing).toEqual([]);
  });

  it("die Auswertung zeigt jede gegliederte Antwort samt Fließtext", () => {
    for (const c of loadAllContent())
      for (const q of c.questions) {
        if (q.type !== "short" || !q.outline) continue;
        const html = renderToStaticMarkup(createElement(ShortResult, { q, grade: null }));
        expect(html, q.id).toContain("As continuous text");
        expect(html, q.id).not.toContain("**");
      }
  });

  it("Hervorhebungen (**fett**) sind immer geschlossen", () => {
    for (const c of loadAllContent())
      for (const q of c.questions) {
        if (q.type !== "short" || !q.outline) continue;
        const { blocks, conclusion, note } = q.outline;
        const texts = [conclusion, note, ...blocks.flatMap((b) => [b.intro, ...b.items.flatMap((i) => [...i.points, ...i.pros, ...i.cons])])];
        for (const t of texts) expect(t.split("**").length % 2, `${q.id}: ${t}`).toBe(1);
      }
  });
});
