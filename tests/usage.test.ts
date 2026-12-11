import { describe, expect, it } from "vitest";
import { gradeExam } from "@/lib/exam";
import { mergeSync, type SyncData } from "@/lib/merge";
import { buildQueue } from "@/lib/queue";
import type { Question } from "@/lib/schema";
import { resumedExam, type ActiveExam } from "@/lib/store";
import { formatDuration, usageStats } from "@/lib/usage";

// Mittwoch, 25.11.2026, 10:00 lokal → Woche ab Montag 23.11.
const WED = new Date(2026, 10, 25, 10, 0).getTime();

function base(deviceId: string, patch: Partial<SyncData> = {}): SyncData {
  return {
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
    ...patch,
  };
}

describe("Lernzeit", () => {
  it("summiert alle Geräte: insgesamt, heute, diese Woche, pro Lerntag", () => {
    const u = usageStats(
      {
        laptop: { xp: 0, activity: {}, timeDays: { "2026-11-20": 3600, "2026-11-24": 600, "2026-11-25": 1200 } },
        phone: { xp: 0, activity: {}, timeDays: { "2026-11-25": 300 } },
        old: { xp: 10, activity: {} },
      },
      WED,
    );
    expect(u.total).toBe(5700);
    expect(u.today).toBe(1500);
    expect(u.week).toBe(2100);
    expect(u.days).toBe(3);
    expect(u.since).toBe("2026-11-20");
  });

  it("ohne Messung ist alles 0", () => {
    expect(usageStats({}, WED)).toEqual({ total: 0, today: 0, week: 0, days: 0, since: null });
  });

  it("formatiert Dauern", () => {
    expect(formatDuration(0)).toBe("0 Min");
    expect(formatDuration(30)).toBe("< 1 Min");
    expect(formatDuration(12 * 60 + 5)).toBe("12 Min");
    expect(formatDuration(3 * 3600)).toBe("3 Std");
    expect(formatDuration(3 * 3600 + 12 * 60)).toBe("3 Std 12 Min");
  });

  it("geht beim Synchronisieren nicht verloren und zählt nicht doppelt", () => {
    const laptop = base("laptop", { counters: { laptop: { xp: 0, activity: {}, timeDays: { "2026-11-25": 600 } } } });
    const phone = base("phone", {
      counters: {
        phone: { xp: 0, activity: {}, timeDays: { "2026-11-25": 300 } },
        laptop: { xp: 0, activity: {}, timeDays: { "2026-11-25": 400 } },
      },
    });
    const merged = mergeSync(laptop, phone);
    expect(merged.counters.laptop.timeDays).toEqual({ "2026-11-25": 600 });
    expect(usageStats(mergeSync(merged, phone).counters, WED).today).toBe(900);
  });
});

describe("Klausur pausieren", () => {
  const exam: ActiveExam = {
    subjectId: "s",
    questionIds: ["q1"],
    optionOrder: {},
    answers: { q1: { kind: "tf", value: true } },
    flagged: [],
    current: 0,
    startedAt: WED,
    minutes: 60,
    answeredAt: { q1: WED + 5 * 60_000 },
    pausedAt: WED + 10 * 60_000,
  };

  it("rückt Start und Antwortzeiten um die Pause nach", () => {
    const r = resumedExam(exam, WED + 40 * 60_000);
    expect(r.pausedAt).toBeUndefined();
    expect(r.startedAt).toBe(WED + 30 * 60_000);
    expect(r.answeredAt).toEqual({ q1: WED + 35 * 60_000 });
  });

  it("zählt die Pause nicht zur Bearbeitungszeit", () => {
    const q: Question = {
      type: "tf",
      id: "q1",
      lecture: "a",
      topic: "",
      difficulty: 1,
      statement: "",
      answer: true,
      explanation: "",
      steps: [],
      pitfalls: [],
      paperOnly: false,
      extra: false,
      original: false,
      checkup: false,
      mcSet: false,
      quiz: false,
      tutorial: false,
      basis: [],
    };
    const byId = new Map([[q.id, q]]);
    // pausiert abgegeben: Dauer bis zur Pause
    expect(gradeExam(exam, byId, WED + 50 * 60_000).durationSec).toBe(600);
    // nach der Pause weiter und 5 Minuten später abgegeben: 15 Minuten
    const resumed = resumedExam(exam, WED + 40 * 60_000);
    const rec = gradeExam(resumed, byId, WED + 45 * 60_000);
    expect(rec.durationSec).toBe(15 * 60);
    expect(rec.answeredSec).toEqual({ q1: 5 * 60 });
  });
});

describe("Ausgewählte Aufgaben gemischt üben", () => {
  const pool: Question[] = Array.from({ length: 30 }, (_, i) => ({
    type: "tf",
    id: `p-${i}`,
    lecture: i < 15 ? "a" : "b",
    topic: "",
    difficulty: 1,
    statement: "",
    answer: true,
    explanation: "",
    steps: [],
    pitfalls: [],
    paperOnly: true,
    extra: false,
    original: false,
    checkup: false,
    mcSet: false,
    quiz: false,
    tutorial: false,
    basis: [],
    ...(i === 3 || i === 4 ? { case: "c1" } : {}),
  }));
  const ids = pool.map((q) => q.id);

  it("ohne Mischen in Auswahlreihenfolge, gemischt in anderer Reihenfolge – jede Aufgabe genau einmal", () => {
    const opts = { mode: "papers" as const, subjectId: "s", questions: [], items: {}, now: 0, papers: pool, ids };
    expect(buildQueue(opts).map((q) => q.id)).toEqual(ids);
    const orders = Array.from({ length: 5 }, () => buildQueue({ ...opts, random: true }).map((q) => q.id));
    for (const o of orders) expect([...o].sort()).toEqual([...ids].sort());
    expect(orders.some((o) => o.join() !== ids.join())).toBe(true);
    // Teilaufgaben eines Falls bleiben zusammen und in ihrer Reihenfolge
    for (const o of orders) expect(o.indexOf("p-4") - o.indexOf("p-3")).toBe(1);
  });

  it("mischt auch die Auswahl aus den Aufgabensätzen (mode pick)", () => {
    const opts = { mode: "pick" as const, subjectId: "s", questions: pool, items: {}, now: 0, ids };
    expect(buildQueue(opts).map((q) => q.id)).toEqual(ids);
    const orders = Array.from({ length: 5 }, () => buildQueue({ ...opts, random: true }).map((q) => q.id));
    expect(orders.some((o) => o.join() !== ids.join())).toBe(true);
  });
});
