/**
 * Textmarker in Fallbeschreibungen: markierte Stellen je Fall, gespeichert als Zeichenbereiche im angezeigten Text
 * eines Absatzes (nach der Formel-Darstellung, also ohne „_“ und „{…}“). Der markierte Wortlaut wird mitgespeichert,
 * damit eine Markierung ihre Stelle wiederfindet, wenn sich der Falltext später ändert (sonst verschwindet sie).
 */

/** Markierte Stelle: Absatz p, Zeichen s bis e (exklusiv), markierter Wortlaut q. */
export type TextSpan = { p: number; s: number; e: number; q: string };

/** Markierungen eines Falls; at = letzte Änderung (beim Synchronisieren gewinnt die neuere). */
export type CaseMarks = { spans: TextSpan[]; at: number };

const byPos = (a: TextSpan, b: TextSpan) => a.p - b.p || a.s - b.s || a.e - b.e;

/** Sortiert, schneidet auf den Absatz und ohne Leerraum am Rand zu und verbindet überlappende oder aneinanderstoßende Stellen. */
export function normalizeSpans(spans: TextSpan[], texts: string[]): TextSpan[] {
  const out: TextSpan[] = [];
  for (const sp of [...spans].sort(byPos)) {
    const t = texts[sp.p];
    if (t === undefined) continue;
    const s0 = Math.max(0, Math.min(sp.s, t.length));
    const cut = trimRange(t, s0, Math.max(s0, Math.min(sp.e, t.length)));
    if (!cut) continue;
    const { s, e } = cut;
    const last = out.at(-1);
    if (last && last.p === sp.p && s <= last.e) {
      last.e = Math.max(last.e, e);
      last.q = t.slice(last.s, last.e);
    } else {
      out.push({ p: sp.p, s, e, q: t.slice(s, e) });
    }
  }
  return out;
}

/** Bereich ohne Leerraum am Rand; null, wenn nur Leerraum markiert wäre. */
export function trimRange(text: string, s: number, e: number): { s: number; e: number } | null {
  while (s < e && /\s/.test(text[s])) s++;
  while (e > s && /\s/.test(text[e - 1])) e--;
  return e > s ? { s, e } : null;
}

/** Fügt Bereiche hinzu (Vereinigung mit bestehenden Markierungen). */
export function addSpans(spans: TextSpan[], ranges: Omit<TextSpan, "q">[], texts: string[]): TextSpan[] {
  const fresh: TextSpan[] = [];
  for (const r of ranges) {
    const t = texts[r.p];
    const cut = t === undefined ? null : trimRange(t, r.s, r.e);
    if (cut) fresh.push({ p: r.p, ...cut, q: t.slice(cut.s, cut.e) });
  }
  return normalizeSpans([...spans, ...fresh], texts);
}

/** Nimmt Bereiche aus den Markierungen heraus (Reste links und rechts bleiben markiert). */
export function removeSpans(spans: TextSpan[], ranges: Omit<TextSpan, "q">[], texts: string[]): TextSpan[] {
  let out = spans;
  for (const r of ranges) {
    const next: TextSpan[] = [];
    for (const sp of out) {
      if (sp.p !== r.p || r.e <= sp.s || r.s >= sp.e) {
        next.push(sp);
        continue;
      }
      if (sp.s < r.s) next.push({ ...sp, e: r.s });
      if (r.e < sp.e) next.push({ ...sp, s: r.e });
    }
    out = next;
  }
  return normalizeSpans(out, texts);
}

/** Überschneidet einer der Bereiche eine Markierung? */
export function overlaps(spans: TextSpan[], ranges: Omit<TextSpan, "q">[]): boolean {
  return ranges.some((r) => spans.some((sp) => sp.p === r.p && r.s < sp.e && r.e > sp.s));
}

/** Alle Fundstellen von q in t. */
function occurrences(t: string, q: string): number[] {
  const out: number[] = [];
  for (let i = t.indexOf(q); i >= 0; i = t.indexOf(q, i + 1)) out.push(i);
  return out;
}

/**
 * Gleicht gespeicherte Markierungen mit dem aktuellen Falltext ab: Stimmt der Wortlaut an der Stelle noch, bleibt sie;
 * sonst wird er gesucht (erst im selben Absatz, dann in allen, jeweils die nächstgelegene Fundstelle). Ohne Fund fällt
 * die Markierung weg.
 */
export function resolveSpans(spans: TextSpan[], texts: string[]): TextSpan[] {
  const found: TextSpan[] = [];
  for (const sp of spans) {
    if (!sp.q) continue;
    if (texts[sp.p]?.slice(sp.s, sp.e) === sp.q) {
      found.push(sp);
      continue;
    }
    const near = (p: number) => occurrences(texts[p] ?? "", sp.q).sort((a, b) => Math.abs(a - sp.s) - Math.abs(b - sp.s))[0];
    let p = sp.p;
    let s = near(p);
    for (let i = 0; s === undefined && i < texts.length; i++) {
      p = i;
      s = near(i);
    }
    if (s !== undefined) found.push({ p, s, e: s + sp.q.length, q: sp.q });
  }
  return normalizeSpans(found, texts);
}

/** Zerlegt Teilstücke eines Absatzes an den Grenzen der Markierungen: je Stück, welche Markierung (Index) es trägt, sonst -1. */
export function splitAtSpans<T extends { t: string }>(
  parts: T[],
  spans: { s: number; e: number }[],
): { part: T; t: string; mark: number }[] {
  const out: { part: T; t: string; mark: number }[] = [];
  let pos = 0;
  for (const part of parts) {
    const end = pos + part.t.length;
    let at = pos;
    while (at < end) {
      const i = spans.findIndex((sp) => sp.s <= at && at < sp.e);
      let next = end;
      if (i >= 0) next = Math.min(end, spans[i].e);
      else for (const sp of spans) if (sp.s > at && sp.s < next) next = sp.s;
      out.push({ part, t: part.t.slice(at - pos, next - pos), mark: i });
      at = next;
    }
    pos = end;
  }
  return out;
}
