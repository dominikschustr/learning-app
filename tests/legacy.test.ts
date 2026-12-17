import { describe, expect, it } from "vitest";
import { keepFormerExamDates } from "@/lib/legacy";
import { mergeSync } from "@/lib/merge";
import { syncSnapshot, useApp } from "@/lib/store";

const OLD = { "2026-11-02": 12 };

describe("keepFormerExamDates", () => {
  it("übernimmt die früheren Vorgaben nur in bestehende Konten", () => {
    expect(keepFormerExamDates({}, OLD)["corporate-finance"]).toEqual({ date: "2026-12-16", at: 1 });
    expect(keepFormerExamDates({}, {})).toEqual({});
    expect(keepFormerExamDates(undefined, { "2027-01-05": 3 })).toEqual({});
  });

  it("lässt eigene und danach entfernte Termine in Ruhe", () => {
    const own = { accounting: { date: "2026-11-30", at: 50 } };
    expect(keepFormerExamDates(own, OLD).accounting).toEqual(own.accounting);
    // vor der Umstellung hieß "" „zurück zur Vorgabe“
    expect(keepFormerExamDates({ accounting: { date: "", at: 50 } }, OLD).accounting).toEqual({ date: "2026-11-24", at: 51 });
    const removed = { accounting: { date: "", at: Date.UTC(2027, 0, 1) } };
    expect(keepFormerExamDates(removed, OLD).accounting).toEqual(removed.accounting);
  });

  it("ist wiederholbar und verliert beim Zusammenführen gegen spätere Einträge", () => {
    const once = keepFormerExamDates({}, OLD);
    expect(keepFormerExamDates(once, OLD)).toEqual(once);
    const a = { ...syncSnapshot(useApp.getState()), examDates: once };
    const b = { ...a, examDates: { hr: { date: "2027-02-01", at: 999 } } };
    expect(mergeSync(a, b).examDates?.hr.date).toBe("2027-02-01");
  });
});
