import { describe, expect, it } from "vitest";
import { inviteMailto, normalizeEmail, parseEmails } from "@/lib/leagues";

describe("Einladungen per E-Mail-Adresse", () => {
  it("vereinheitlicht Adressen und trennt ungültige ab", () => {
    expect(normalizeEmail(" Anna@Uni.DE ")).toBe("anna@uni.de");
    expect(normalizeEmail("anna@uni")).toBeNull();
    expect(parseEmails("Anna@uni.de, ben@uni.de;anna@uni.de\nquatsch")).toEqual({
      emails: ["anna@uni.de", "ben@uni.de"],
      invalid: ["quatsch"],
    });
    expect(parseEmails("  ")).toEqual({ emails: [], invalid: [] });
  });

  it("bereitet eine E-Mail mit Liga und Link vor", () => {
    const url = new URL(inviteMailto(["a@uni.de", "b@uni.de"], "Die & Wir", "https://app.test/leaderboard/"));
    expect(decodeURIComponent(url.pathname)).toBe("a@uni.de,b@uni.de");
    expect(url.searchParams.get("subject")).toContain("„Die & Wir“");
    expect(url.searchParams.get("body")).toContain("https://app.test/leaderboard/");
  });
});
