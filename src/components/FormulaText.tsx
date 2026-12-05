/**
 * Ist „_“ hier ein Index? Nicht bei Variablennamen wie outlet_number oder box_age (Basis ist ein
 * kleingeschriebenes Wort; TV_spend), Dateinamen wie Session_4_Culture und bei „_(…)“ mit Leerzeichen (Fließtext).
 * r_U, σ_M, Div_1, SR_(t−1), E(R_M) bleiben Indizes.
 */
function isIndex(before: string, paren: string | undefined, word: string | undefined): boolean {
  const base = before.match(/[\p{L}\p{N}_]*$/u)![0];
  if (!base || base.includes("_") || /^\p{N}+$/u.test(base)) return false;
  if (base.length >= 2 && /\p{L}/u.test(base) && base === base.toLowerCase()) return false;
  // TV_spend: Basis aus mehreren Zeichen + ausgeschriebenes Wort → Variablenname (P_close, σ_annual bleiben Indizes)
  if (base.length >= 2 && word && word.length >= 4 && /^\p{Ll}+$/u.test(word)) return false;
  if (paren !== undefined && (paren.length > 8 || /\s/.test(paren))) return false;
  return true;
}

/** Teilstück einer Formel: normaler Text, Index (sub) oder Exponent (sup). */
export type FormulaPart = { t: string; k?: "sub" | "sup" };

/** Zerlegt Text in normale, tief- und hochgestellte Stücke (siehe FormulaText). */
export function formulaParts(text: string): FormulaPart[] {
  const parts: FormulaPart[] = [];
  const re = /([_^])(?:\{([^}]*)\}|\(([^)]*)\)|([\p{L}\p{N}]+))/gu;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m[1] === "_" && !isIndex(text.slice(0, m.index), m[3], m[4])) continue;
    if (m.index > last) parts.push({ t: text.slice(last, m.index) });
    parts.push({ t: m[2] ?? m[3] ?? m[4], k: m[1] === "_" ? "sub" : "sup" });
    last = m.index + m[0].length;
  }
  parts.push({ t: text.slice(last) });
  return parts;
}

/** Angezeigter Text (ohne Formel-Zeichen) – darauf beziehen sich die Stellen der Textmarker. */
export function formulaPlain(text: string): string {
  return formulaParts(text)
    .map((p) => p.t)
    .join("");
}

/** Ein Teilstück als Element (Index/Exponent) oder Text. */
export function renderPart(p: FormulaPart, t: string, key: React.Key): React.ReactNode {
  if (p.k === "sub") return <sub key={key}>{t}</sub>;
  if (p.k === "sup") return <sup key={key}>{t}</sup>;
  return t;
}

/**
 * Formel in Unicode mit Tief- und Hochstellung: r_{E}, r_E, σ_annual → Index; σ^{2}, σ^2, (1 + R)^(1/n) → Exponent.
 * Ohne Klammern gilt das folgende Wort (Buchstaben/Ziffern) als Index bzw. Exponent.
 */
export function FormulaText({ text, className }: { text: string; className?: string }) {
  return <span className={className}>{formulaParts(text).map((p, i) => renderPart(p, p.t, i))}</span>;
}
