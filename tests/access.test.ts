import { describe, expect, it } from "vitest";
import { PAYWALL } from "@/config";
import { accessOf, grantValid, isFreePage, isLockedHref } from "@/lib/access";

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

  it("gibt ohne eingetragenen Zugang nur das erste Kapitel frei", () => {
    const s = { uid: "a", grant: null, status: "idle" as const, preview: false };
    expect(PAYWALL.enabled).toBe(true);
    expect(accessOf(s, "a", NOW)).toBe("free");
    expect(accessOf({ ...s, grant: { until: null } }, "a", NOW)).toBe("full");
    // Stand eines anderen Kontos auf demselben Gerät zählt nicht
    expect(accessOf({ ...s, grant: { until: null } }, "b", NOW)).toBe("loading");
    expect(accessOf({ ...s, uid: null, status: "error" }, "a", NOW)).toBe("error");
  });

  it("ist ausgeschaltet ganz offen, bis auf die Vorschau", () => {
    const s = { uid: "a", grant: null, status: "idle" as const, preview: false };
    const was = PAYWALL.enabled;
    PAYWALL.enabled = false;
    try {
      expect(accessOf(s, "a", NOW)).toBe("full");
      expect(accessOf({ ...s, preview: true }, "a", NOW)).toBe("free");
    } finally {
      PAYWALL.enabled = was;
    }
  });

  it("erkennt Links, die zur Paywall führen", () => {
    expect(isLockedHref("/s/cf/c/l1", "l1")).toBe(false);
    expect(isLockedHref("/s/cf/cards?lecture=l1", "l1")).toBe(false);
    expect(isLockedHref("/s/cf/c/l2", "l1")).toBe(true);
    expect(isLockedHref("/s/cf/formulas#l1", "l1")).toBe(true);
    expect(isLockedHref("/s/cf/exam", "l1")).toBe(true);
  });
});
