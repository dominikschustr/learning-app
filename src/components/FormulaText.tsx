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

/**
 * Formel in Unicode mit Tief- und Hochstellung: r_{E}, r_E, σ_annual → Index; σ^{2}, σ^2, (1 + R)^(1/n) → Exponent.
 * Ohne Klammern gilt das folgende Wort (Buchstaben/Ziffern) als Index bzw. Exponent.
 */
export function FormulaText({ text, className }: { text: string; className?: string }) {
  const parts: React.ReactNode[] = [];
  const re = /([_^])(?:\{([^}]*)\}|\(([^)]*)\)|([\p{L}\p{N}]+))/gu;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m[1] === "_" && !isIndex(text.slice(0, m.index), m[3], m[4])) continue;
    if (m.index > last) parts.push(text.slice(last, m.index));
    const inner = m[2] ?? m[3] ?? m[4];
    parts.push(m[1] === "_" ? <sub key={m.index}>{inner}</sub> : <sup key={m.index}>{inner}</sup>);
    last = m.index + m[0].length;
  }
  parts.push(text.slice(last));
  return <span className={className}>{parts}</span>;
}
