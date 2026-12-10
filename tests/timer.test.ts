import { describe, expect, it } from "vitest";
import { IDLE, pauseRun, resumeRun, startRun, timerView } from "@/lib/timer";

const T0 = new Date(2026, 11, 10, 9, 0).getTime();
const MIN = 60_000;

describe("Fokus-Timer", () => {
  it("läuft 60 Minuten und ist danach abgelaufen", () => {
    expect(timerView(IDLE, T0)).toEqual({ status: "idle" });
    const run = startRun(T0);
    const v = timerView(run, T0 + 15 * MIN);
    expect(v.status).toBe("running");
    if (v.status === "running") {
      expect(v.remaining).toBe(45 * MIN);
      expect(v.progress).toBeCloseTo(0.25);
    }
    expect(timerView(run, T0 + 60 * MIN).status).toBe("done");
  });

  it("steht in der Pause und läuft danach mit der Restzeit weiter", () => {
    const paused = pauseRun(startRun(T0), T0 + 20 * MIN);
    // zwei Stunden Pause ändern nichts
    expect(timerView(paused, T0 + 140 * MIN)).toMatchObject({ status: "paused", remaining: 40 * MIN });
    const resumed = resumeRun(paused, T0 + 140 * MIN);
    expect(timerView(resumed, T0 + 170 * MIN)).toMatchObject({ status: "running", remaining: 10 * MIN });
    expect(timerView(resumed, T0 + 180 * MIN).status).toBe("done");
  });

  it("Pause und Weiter sind ohne laufenden bzw. pausierten Timer wirkungslos", () => {
    expect(pauseRun(IDLE, T0)).toBe(IDLE);
    const run = startRun(T0);
    expect(resumeRun(run, T0 + MIN)).toBe(run);
    const paused = pauseRun(run, T0 + MIN);
    expect(pauseRun(paused, T0 + 2 * MIN)).toBe(paused);
  });
});
