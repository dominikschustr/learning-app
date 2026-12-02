import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FormulaText } from "@/components/FormulaText";

const html = (text: string) => renderToStaticMarkup(createElement(FormulaText, { text }));

describe("FormulaText", () => {
  it("stellt Indizes und Exponenten tief bzw. hoch", () => {
    expect(html("β_i = ρ_{i,M} × σ_i / σ_M")).toBe(
      "<span>β<sub>i</sub> = ρ<sub>i,M</sub> × σ<sub>i</sub> / σ<sub>M</sub></span>",
    );
    expect(html("E(R_M) − r_f")).toBe("<span>E(R<sub>M</sub>) − r<sub>f</sub></span>");
    expect(html("SR_(t−1) and Div_1")).toBe("<span>SR<sub>t−1</sub> and Div<sub>1</sub></span>");
    expect(html("(1.12)^4 and (1 + R)^(1/h)")).toBe("<span>(1.12)<sup>4</sup> and (1 + R)<sup>1/h</sup></span>");
  });

  it("lässt Variablennamen und Dateinamen unverändert", () => {
    for (const t of ["outlet_number (1.31)", "box_age", "online_spend", "β4·TV_spend", "08_DDM_Session 8_Student", "x_(not an index here)"]) {
      expect(html(t)).toBe(`<span>${t}</span>`);
    }
  });
});
