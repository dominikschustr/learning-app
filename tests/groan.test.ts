import { describe, expect, it } from "vitest";
import { isAdrian } from "../src/lib/groan";

describe("Stöhnen nur bei Adrian", () => {
  it("erkennt Adrian am Anzeigenamen", () => {
    for (const n of ["Adrian", "adrian", " ADRIAN ", "Adrian K.", "Adrian_99"]) expect(isAdrian(n)).toBe(true);
  });
  it("lässt alle anderen in Ruhe", () => {
    for (const n of [undefined, "", "Dominik", "Adriana", "Max Adrian"]) expect(isAdrian(n)).toBe(false);
  });
});
