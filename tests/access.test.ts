import { describe, expect, it } from "vitest";
import { accessOf, grantValid, isFreePage } from "@/lib/access";

const NOW = Date.UTC(2027, 0, 10);
const none = () => false;
const free = (url: string, hasRecord: (id: string) => boolean = none) => {
  const u = new URL(url, "https://x.test");
  return isFreePage(u.pathname.split("/").filter(Boolean).slice(2), u.searchParams, "l1", hasRecord);
};

describe("Paywall", () => {
  it("öffnet ohne Zugang die Fachübersicht und das erste Kapitel", () => {
    for (const url of [
      "/s/cf/",
      "/s/cf/c/l1/",
      "/s/cf/c/l1/text/",
      "/s/cf/practice/?mode=lecture&lecture=l1",
      "/s/cf/cards/?lecture=l1",
      "/s/cf/exam/?chapter=l1",
    ]) {
      expect(free(url), url).toBe(true);
    }
  });

  it("sperrt alles andere", () => {
    for (const url of [
      "/s/cf/c/l2/",
      "/s/cf/practice/?mode=smart",
      "/s/cf/practice/?mode=lecture&lecture=l2",
      // frei gewählte Fragen halten sich nicht an das Kapitel im Link
      "/s/cf/practice/?mode=pick&lecture=l1&q=a,b",
      "/s/cf/practice/?mode=papers&lecture=l1&q=a,b",
      "/s/cf/cards/",
      "/s/cf/exam/",
      "/s/cf/exam/?review=x",
      "/s/cf/tasks/?set=all&lecture=l1",
      "/s/cf/formulas/",
    ]) {
      expect(free(url), url).toBe(false);
    }
    expect(free("/s/cf/exam/?review=x", (id) => id === "x")).toBe(true);
  });

  it("kennt unbefristeten, laufenden und abgelaufenen Zugang", () => {
    expect(grantValid({ until: null }, NOW)).toBe(true);
    expect(grantValid({ until: NOW + 1 }, NOW)).toBe(true);
    expect(grantValid({ until: NOW }, NOW)).toBe(false);
    expect(grantValid(null, NOW)).toBe(false);
  });

  it("ist ausgeschaltet, solange config.ts sie nicht einschaltet", () => {
    const s = { uid: "a", grant: null, status: "idle" as const, preview: false };
    expect(accessOf(s, "a", NOW)).toBe("full");
    expect(accessOf({ ...s, preview: true }, "a", NOW)).toBe("free");
    // Stand eines anderen Kontos auf demselben Gerät zählt nicht
    expect(accessOf({ ...s, preview: true, grant: { until: null } }, "b", NOW)).toBe("loading");
  });
});
