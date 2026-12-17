import { describe, expect, it, vi } from "vitest";
import {
  DAILY_ALL_BONUS,
  DAILY_ALL_ID,
  claimableDailyXp,
  dailyChallenges,
  dailyContent,
  dailyProgress,
  dailyState,
  type DailyChallenge,
  type DailyContent,
  type DailyInput,
} from "@/lib/daily";
import { mergeSync } from "@/lib/merge";
import type { SubjectSummary } from "@/lib/schema";
import { review, type ItemState } from "@/lib/srs";

// Mittwoch, 25.11.2026, 10 Uhr
const NOW = new Date(2026, 10, 25, 10, 0).getTime();
const DAY = "2026-11-25";
const YESTERDAY = NOW - 86_400_000;

const summary = (id: string, items: SubjectSummary["items"], paperItems: SubjectSummary["paperItems"] = []) =>
  ({ subject: { id }, items, paperItems, cards: [] }) as unknown as SubjectSummary;

const q = (id: string, lecture: string, calc = false) => ({ id, type: "mc" as const, lecture, calc, checkup: false, mcSet: false, quiz: false, tutorial: false });

const CONTENT: DailyContent = dailyContent([
  summary("cf", [q("q1", "l1"), q("q2", "l1", true), q("q3", "l2", true), q("q4", "l3")], [{ id: "p1", lecture: "l2" }]),
  summary("hr", [q("h1", "l1")]),
]);

const input = (patch: Partial<DailyInput> = {}): DailyInput => ({
  items: {},
  cards: {},
  activity: {},
  dailyGoal: 30,
  counters: {},
  exams: [],
  ...patch,
});

const ch = (kind: DailyChallenge["kind"], target = 1): DailyChallenge => ({ id: `${kind}-${target}`, kind, target, xp: 10, title: "", why: "", icon: "" });

describe("Tageschallenge", () => {
  it("wählt je Tag drei feste Aufgaben – eine je Kategorie – und wechselt über die Tage", () => {
    const a = dailyChallenges(DAY, CONTENT);
    expect(a).toHaveLength(3);
    expect(dailyChallenges(DAY, CONTENT)).toEqual(a);
    expect(["recover", "again", "cards"]).toContain(a[0].kind);
    expect(["new", "chapters", "calc", "paper"]).toContain(a[1].kind);
    expect(["goal", "chapterTest", "xp"]).toContain(a[2].kind);
    const days = Array.from({ length: 21 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
    expect(new Set(days.map((d) => dailyChallenges(d, CONTENT).map((c) => c.id).join())).size).toBeGreaterThan(3);
    // jede Aufgabe kommt irgendwann vor
    const kinds = new Set(days.flatMap((d) => dailyChallenges(d, CONTENT).map((c) => c.kind)));
    expect(kinds.size).toBeGreaterThan(6);
  });

  it("bietet Rechen- und Klausuraufgaben nur an, wenn es solche Inhalte gibt", () => {
    const none = { hasCalc: false, hasPaper: false, hasChapters: true };
    const days = Array.from({ length: 60 }, (_, i) => `2027-01-${String((i % 28) + 1).padStart(2, "0")}-${i}`);
    for (const d of days) expect(dailyChallenges(d, none).map((c) => c.kind)).not.toContain("calc");
    for (const d of days) expect(dailyChallenges(d, none).map((c) => c.kind)).not.toContain("paper");
  });

  it("richtet sich nach dem, was im gewählten Semester und ohne Zugang offen ist, zählt aber weiter alles", () => {
    const list = [
      summary("cf", [q("q1", "l1"), q("q2", "l2", true), q("q3", "l3")], [{ id: "p1", lecture: "l2" }]),
      summary("law", [q("w1", "l1"), q("w2", "l2")]),
    ];
    const all = dailyContent(list);
    expect([all.hasCalc, all.hasPaper, all.hasChapters]).toEqual([true, true, true]);
    const free = dailyContent(list, (_, lecture) => lecture === "l1");
    expect([free.hasCalc, free.hasPaper, free.hasChapters]).toEqual([false, false, false]);
    expect(free.meta).toEqual(all.meta);
    const days = Array.from({ length: 28 }, (_, i) => `2027-01-${String(i + 1).padStart(2, "0")}`);
    expect(new Set(days.map((d) => dailyChallenges(d, free)[1].kind))).toEqual(new Set(["new"]));
  });

  it("leitet den Fortschritt aus den heute bearbeiteten Fragen ab", () => {
    // q1: gestern falsch, heute richtig → zurückgeholt
    const q1 = review(review(undefined, false, YESTERDAY), true, NOW);
    // q2: Rechenaufgabe, heute neu und richtig
    const q2 = review(undefined, true, NOW);
    // q3: Rechenaufgabe, gestern und heute richtig → erneut richtig
    const q3 = review(review(undefined, true, YESTERDAY), true, NOW);
    // q4: nur gestern
    const q4 = review(undefined, true, YESTERDAY);
    // p1: Klausuraufgabe, heute falsch
    const p1 = review(undefined, false, NOW);
    // h1: alter Stand ohne firstSeen, heute erneut gesehen
    const old: ItemState = { box: 2, due: 0, seen: 1, correct: 1, wrong: 0, lastCorrect: true, lastSeen: YESTERDAY };
    const h1 = review(old, true, NOW);
    const d = input({
      items: { "cf:q1": q1, "cf:q2": q2, "cf:q3": q3, "cf:q4": q4, "cf:p1": p1, "hr:h1": h1 },
      cards: { "cf:c1": review(undefined, true, NOW), "cf:c2": review(undefined, true, YESTERDAY) },
      activity: { [DAY]: 30 },
      counters: { a: { xp: 0, activity: {}, xpDays: { [DAY]: 100 } }, b: { xp: 0, activity: {}, xpDays: { [DAY]: 60, "2026-11-24": 999 } } },
      exams: [{ finishedAt: NOW, lecture: "l1" }, { finishedAt: NOW }, { finishedAt: YESTERDAY, lecture: "l2" }],
    });
    const p = (c: DailyChallenge) => dailyProgress(c, d, CONTENT, NOW);
    expect(p(ch("recover"))).toBe(1);
    expect(p(ch("again"))).toBe(2); // q3 und h1 (q1 war vorher nur falsch)
    expect(p(ch("cards"))).toBe(1);
    expect(p(ch("new"))).toBe(2); // q2 und p1; h1 hat keinen firstSeen
    expect(p(ch("chapters"))).toBe(3); // cf:l1, cf:l2, hr:l1
    expect(p(ch("calc"))).toBe(2); // q2, q3
    expect(p(ch("paper"))).toBe(1);
    expect(p(ch("goal"))).toBe(1);
    expect(p(ch("chapterTest"))).toBe(1);
    expect(p(ch("xp"))).toBe(160);
  });

  it("lässt erledigte Aufgaben einmal abholen und den Tagesbonus erst nach allen dreien", () => {
    // Stand, der jede mögliche Aufgabe erfüllt
    const items: Record<string, ItemState> = {};
    for (const [k] of Object.entries(CONTENT.meta)) items[k] = review(review(review(undefined, false, NOW), true, NOW), true, NOW);
    for (let i = 0; i < 20; i++) items[`x:${i}`] = review(review(review(undefined, false, NOW), true, NOW), true, NOW);
    const cards = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`c:${i}`, review(undefined, true, NOW)]));
    const everything = input({
      items,
      cards,
      activity: { [DAY]: 100 },
      counters: { a: { xp: 0, activity: {}, xpDays: { [DAY]: 500 } } },
      exams: [{ finishedAt: NOW, lecture: "l1" }],
    });
    const ids = dailyChallenges(DAY, CONTENT).map((c) => c.id);
    let log: Record<string, string[]> = {};
    expect(claimableDailyXp(dailyState(everything, CONTENT, log, NOW), DAILY_ALL_ID)).toBeNull();
    for (const id of ids) {
      expect(claimableDailyXp(dailyState(everything, CONTENT, log, NOW), id)).toBeGreaterThan(0);
      log = { [DAY]: [...(log[DAY] ?? []), id] };
      expect(claimableDailyXp(dailyState(everything, CONTENT, log, NOW), id)).toBeNull();
    }
    expect(claimableDailyXp(dailyState(everything, CONTENT, log, NOW), DAILY_ALL_ID)).toBe(DAILY_ALL_BONUS);
    // nichts gemacht → nichts abzuholen; morgen beginnt neu
    expect(claimableDailyXp(dailyState(input(), CONTENT, {}, NOW), ids[0])).toBeNull();
    const tomorrow = dailyState(everything, CONTENT, log, NOW + 86_400_000);
    expect(tomorrow.items.every((i) => !i.claimed && i.value === 0)).toBe(true);
    expect(dailyState(everything, CONTENT, log, NOW).endsAt).toBe(new Date(2026, 10, 26).getTime());
  });

  it("merkt sich den ersten Kontakt einer Frage auch über Wiederholungen hinweg", () => {
    const first = review(undefined, true, 1000);
    expect(first.firstSeen).toBe(1000);
    expect(review(first, false, 5000).firstSeen).toBe(1000);
    // alter Stand ohne Erfassung bekommt keinen erfundenen Zeitpunkt
    const old: ItemState = { box: 2, due: 0, seen: 1, correct: 1, wrong: 0, lastCorrect: true, lastSeen: 0 };
    expect(review(old, true, 5000).firstSeen).toBeUndefined();
  });

  it("vereinigt abgeholte Tagesaufgaben zweier Geräte", () => {
    const base = mergeSync(
      { ...emptySync(), daily: { [DAY]: ["a"] } },
      { ...emptySync(), daily: { [DAY]: ["b", "a"], "2026-11-24": ["all"] } },
    );
    expect(base.daily).toEqual({ [DAY]: ["a", "b"], "2026-11-24": ["all"] });
  });

  it("Store: Bonus-XP abholen – einmalig, ohne Fokus-Verdopplung, mit Achievement", async () => {
    const { useApp } = await import("@/lib/store");
    vi.useFakeTimers();
    try {
      vi.setSystemTime(NOW);
      useApp.getState().reset();
      useApp.getState().startFocus();
      const items: Record<string, ItemState> = {};
      for (const k of Object.keys(CONTENT.meta)) items[k] = review(review(review(undefined, false, NOW), true, NOW), true, NOW);
      for (let i = 0; i < 20; i++) items[`x:${i}`] = review(review(review(undefined, false, NOW), true, NOW), true, NOW);
      useApp.setState({
        items,
        cards: Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`c:${i}`, review(undefined, true, NOW)])),
        activity: { [DAY]: 300 },
        counters: { dev: { xp: 2000, activity: { [DAY]: 300 }, xpDays: { [DAY]: 2000 } } },
        exams: [
          {
            id: "e1",
            subjectId: "cf",
            lecture: "l1",
            finishedAt: NOW,
            durationSec: 60,
            questionIds: ["q1"],
            optionOrder: {},
            answers: {},
            results: { q1: true },
            partial: {},
            shortGrades: {},
          },
        ],
        xp: 2000,
        deviceId: "dev",
      });
      const tasks = dailyChallenges(DAY, CONTENT);
      const before = useApp.getState().xp;
      const ev = useApp.getState().claimDaily(tasks[0].id, CONTENT);
      expect(ev?.xp).toBe(tasks[0].xp);
      expect(useApp.getState().xp).toBe(before + tasks[0].xp);
      expect(useApp.getState().claimDaily(tasks[0].id, CONTENT)).toBeNull();
      for (const t of tasks.slice(1)) expect(useApp.getState().claimDaily(t.id, CONTENT)).not.toBeNull();
      const all = useApp.getState().claimDaily(DAILY_ALL_ID, CONTENT);
      expect(all?.xp).toBe(DAILY_ALL_BONUS);
      expect(all?.achievements.map((a) => a.id)).toContain("daily-1");
      expect(useApp.getState().daily[DAY]).toEqual([...tasks.map((t) => t.id), DAILY_ALL_ID].sort());
    } finally {
      vi.useRealTimers();
    }
  });
});

function emptySync() {
  return {
    deviceId: "a",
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
  };
}
