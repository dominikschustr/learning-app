import type { Attempt } from "./attempts";
import { checkResult, decodeCalc, parseNumbers, tolerance } from "./calc";
import type { Basis, CalcResult, MCQuestion, Question, QuestionType, ShortQuestion, Step } from "./schema";
import type { ItemState } from "./srs";
import type { ExamRecord } from "./store";
import { itemKey } from "./utils";

/**
 * Fehleranalyse eines Fachs: Muster in den Fehlern, berechnet aus
 * - dem Lernstand je Frage (ItemState, reicht zurück bis zur ersten Antwort),
 * - dem Versuchs-Log beim Üben (attempts.ts, erst seit dessen Einführung) und
 * - den gespeicherten Klausuren und Tests (enthalten jede Antwort vollständig).
 */

export type InsightInput = {
  subjectId: string;
  questions: Question[];
  lectures: { id: string; title: string }[];
  items: Record<string, ItemState>;
  attempts: Attempt[];
  exams: ExamRecord[];
  now: number;
};

/** Mindestzahl an Antworten, bevor eine Quote als Muster zählt */
export const MIN_SAMPLE = 8;

export type Rate = { n: number; wrong: number; rate: number };

const rate = (n: number, wrong: number): Rate => ({ n, wrong, rate: n ? wrong / n : 0 });

function tally<T>(xs: T[], isWrong: (x: T) => boolean): Rate {
  return rate(xs.length, xs.filter(isWrong).length);
}

const DAY = 86_400_000;

// ---------- Versuche aus Klausuren ----------

/** Klausuren und Tests als Versuche, damit sie in dieselben Auswertungen eingehen wie das Üben. */
export function examAttempts(exams: ExamRecord[], byId: Map<string, Question>): Attempt[] {
  const out: Attempt[] = [];
  for (const e of exams) {
    const start = e.finishedAt - e.durationSec * 1000;
    for (const qid of e.questionIds) {
      const q = byId.get(qid);
      const ok = e.results[qid];
      if (!q || ok === null || ok === undefined) continue;
      const sec = e.answeredSec?.[qid];
      const a: Attempt = {
        id: `x:${e.id}:${qid}`,
        s: e.subjectId,
        q: qid,
        at: sec !== undefined ? start + sec * 1000 : e.finishedAt,
        ok,
        m: "exam",
      };
      if (sec !== undefined && e.minutes) a.pos = Math.min(1, sec / (e.minutes * 60));
      const ans = e.answers[qid];
      if (q.type === "mc" && ans?.kind === "mc") a.sel = ans.selected;
      if (q.type === "tf" && ans?.kind === "tf" && ans.value !== null) a.tf = ans.value;
      if (q.type === "short") {
        const g = e.shortGrades?.[qid];
        const text = ans?.kind === "short" ? ans.text : "";
        if (q.results.length) a.v = decodeCalc(text, q.results.length).values;
        else if (g) a.miss = g.missed.map((k) => q.keyPoints.indexOf(k)).filter((i) => i >= 0);
        if (g) a.sc = g.score;
      }
      out.push(a);
    }
  }
  return out;
}

// ---------- Fehlerlandkarte ----------

export type MapCell = Rate & { lecture: string; type: QuestionType; ids: string[] };

export type Dimension = { key: string; label: string; rows: (Rate & { label: string; ids: string[] })[] };

export const TYPE_LABEL: Record<QuestionType, string> = { mc: "Multiple Choice", tf: "Wahr/Falsch", short: "Kurzantwort" };
const VERB_LABEL: Record<ShortQuestion["verb"], string> = {
  define: "Definieren",
  state: "Aufzählen",
  explain: "Erklären",
  calculate: "Rechnen",
};
const BASIS_LABEL: Record<Basis["kind"], string> = {
  exam: "Altklausur",
  slides: "Folien",
  case: "Übung der Vorlesung",
  quiz: "Quiz",
  video: "Theorievideo",
  own: "Eigene Aufgabe",
};

/** Antworten und Fehler je Frage aus dem Lernstand (alle Antworten seit Beginn, ohne Wiederholungen in derselben Session). */
function counts(s: ItemState | undefined) {
  return { n: s ? s.correct + s.wrong : 0, wrong: s?.wrong ?? 0 };
}

function group(questions: Question[], st: (q: Question) => ItemState | undefined, keyOf: (q: Question) => string | null) {
  const out = new Map<string, { n: number; wrong: number; ids: string[] }>();
  for (const q of questions) {
    const k = keyOf(q);
    const c = counts(st(q));
    if (k === null || !c.n) continue;
    const g = out.get(k) ?? { n: 0, wrong: 0, ids: [] };
    g.n += c.n;
    g.wrong += c.wrong;
    if (c.wrong) g.ids.push(q.id);
    out.set(k, g);
  }
  return out;
}

function errorMap(input: InsightInput, st: (q: Question) => ItemState | undefined) {
  const cells: MapCell[] = [];
  const types: QuestionType[] = ["mc", "tf", "short"];
  for (const l of input.lectures) {
    for (const t of types) {
      const qs = input.questions.filter((q) => q.lecture === l.id && q.type === t);
      const g = group(qs, st, () => "x").get("x");
      if (g) cells.push({ lecture: l.id, type: t, ...rate(g.n, g.wrong), ids: g.ids });
    }
  }

  const dim = (key: string, label: string, keyOf: (q: Question) => string | null, order?: string[]): Dimension => {
    const g = group(input.questions, st, keyOf);
    const keys = order ? order.filter((k) => g.has(k)) : [...g.keys()];
    return { key, label, rows: keys.map((k) => ({ label: k, ...rate(g.get(k)!.n, g.get(k)!.wrong), ids: g.get(k)!.ids })) };
  };
  const dims: Dimension[] = [
    dim("type", "Fragetyp", (q) => TYPE_LABEL[q.type], Object.values(TYPE_LABEL)),
    dim("difficulty", "Schwierigkeit", (q) => ["leicht", "mittel", "schwer"][q.difficulty - 1], ["leicht", "mittel", "schwer"]),
    dim(
      "verb",
      "Aufgabenart (Kurzantworten)",
      (q) => (q.type === "short" ? (q.results.length ? "Rechnen" : VERB_LABEL[q.verb]) : null),
      Object.values(VERB_LABEL),
    ),
    dim("basis", "Herkunft", (q) => (q.basis[0] ? BASIS_LABEL[q.basis[0].kind] : null), Object.values(BASIS_LABEL)),
  ].filter((d) => d.rows.length > 1);

  return { cells, dims };
}

// ---------- Multiple Choice ----------

export type Distractor = { qid: string; option: string; text: string; why?: string; count: number; attempts: number; last: number };

export type MCPattern = {
  distractors: Distractor[];
  /** falsche Antworten bei „select all that apply“: zu viel angekreuzt, zu wenig, beides */
  over: number;
  under: number;
  both: number;
  multiWrong: number;
  /** Single-Choice-Fehler (nur eine Antwort richtig) */
  singleWrong: number;
};

function mcPattern(attempts: Attempt[], byId: Map<string, Question>): MCPattern {
  const dist = new Map<string, Distractor>();
  const seen = new Map<string, number>();
  let over = 0;
  let under = 0;
  let both = 0;
  let multiWrong = 0;
  let singleWrong = 0;
  for (const a of attempts) {
    const q = byId.get(a.q);
    if (q?.type !== "mc" || !a.sel) continue;
    seen.set(q.id, (seen.get(q.id) ?? 0) + 1);
    if (a.ok) continue;
    const correct = new Set(q.correct);
    const extra = a.sel.filter((o) => !correct.has(o));
    const missing = q.correct.filter((o) => !a.sel!.includes(o));
    if (q.single) singleWrong++;
    else {
      multiWrong++;
      if (extra.length && missing.length) both++;
      else if (extra.length) over++;
      else if (missing.length) under++;
    }
    for (const o of extra) {
      const opt = (q as MCQuestion).options.find((x) => x.id === o);
      if (!opt) continue;
      const k = `${q.id}|${o}`;
      const d = dist.get(k) ?? { qid: q.id, option: o, text: opt.text, why: opt.why, count: 0, attempts: 0, last: 0 };
      d.count++;
      d.last = Math.max(d.last, a.at);
      dist.set(k, d);
    }
  }
  const distractors = [...dist.values()]
    .map((d) => ({ ...d, attempts: seen.get(d.qid) ?? d.count }))
    .sort((x, y) => y.count - x.count || y.last - x.last);
  return { distractors, over, under, both, multiWrong, singleWrong };
}

// ---------- Rechenaufgaben ----------

export type CalcErrorKind = "blank" | "sign" | "percent" | "scale" | "step" | "rounding" | "other";

export const CALC_KIND_LABEL: Record<CalcErrorKind, string> = {
  blank: "Keine Eingabe",
  sign: "Vorzeichen vertauscht",
  percent: "Prozent ↔ Dezimalzahl",
  scale: "Einheit / Größenordnung (×1.000)",
  step: "Bei einem Zwischenschritt stehen geblieben",
  rounding: "Knapp daneben (Rundung)",
  other: "Anderer Rechenweg / Wert",
};

export const CALC_KIND_TIP: Record<CalcErrorKind, string> = {
  blank: "Auch ein grober Ansatz bringt in der Klausur oft Teilpunkte – lieber etwas hinschreiben.",
  sign: "Vor dem Eintragen kurz prüfen: Ist das ein Zufluss oder ein Abfluss, ein Gewinn oder ein Verlust?",
  percent: "Achte darauf, ob nach Prozent (13,8) oder Dezimalzahl (0,138) gefragt ist – und rechne nicht doppelt um.",
  scale: "Einheiten der Angaben prüfen (Tsd., Mio.) und im Ergebnis beibehalten.",
  step: "Der Ansatz stimmt, aber ein letzter Schritt fehlt. Lies am Ende nochmal, was genau gefragt ist.",
  rounding: "Zwischenergebnisse nicht zu früh runden – mit mehr Nachkommastellen weiterrechnen.",
  other: "Vergleiche deinen Weg mit dem Lösungsweg Schritt für Schritt.",
};

/** Zahlen in einem Text, z. B. „WACC = 8,4 %“ → [8.4]; Indizes wie r_1 oder FCF_{t+1} zählen nicht. */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  for (const m of text.replace(/[−–]/g, "-").matchAll(/(?<![A-Za-z_{^\d.,])-?\d[\d.,']*/g)) {
    out.push(...parseNumbers(m[0].replace(/[.,]+$/, "")));
  }
  return out;
}

export function classifyCalc(r: CalcResult, raw: string, steps: Step[] = []): { kind: CalcErrorKind; step?: string } {
  if (!raw.trim()) return { kind: "blank" };
  const xs = parseNumbers(raw);
  if (!xs.length) return { kind: "other" };
  const v = r.value;
  const tol = tolerance(r) + 1e-9;
  const near = (x: number, y: number, t = tol) => Math.abs(x - y) <= t;
  if (v !== 0 && xs.some((x) => near(-x, v))) return { kind: "sign" };
  if (xs.some((x) => near(x * 100, v) || near(x / 100, v, Math.max(tol / 100, 1e-6)))) return { kind: "percent" };
  if (xs.some((x) => [1e3, 1e6].some((f) => near(x * f, v, tol * 1.01) || near(x / f, v, Math.max(tol / f, 1e-9)))))
    return { kind: "scale" };
  for (const s of steps) {
    const ns = numbersIn(s.result).filter((n) => !near(n, v, Math.max(tol, Math.abs(v) * 0.01)));
    if (ns.some((n) => xs.some((x) => Math.abs(x - n) <= Math.max(Math.abs(n) * 0.005, 0.01) + 1e-9))) {
      return { kind: "step", step: s.title };
    }
  }
  if (xs.some((x) => Math.abs(x - v) <= Math.max(tol * 4, Math.abs(v) * 0.02))) return { kind: "rounding" };
  return { kind: "other" };
}

export type CalcError = { qid: string; label: string; entered: string; expected: CalcResult; kind: CalcErrorKind; step?: string; at: number };

export type CalcPattern = { errors: CalcError[]; byKind: { kind: CalcErrorKind; count: number }[]; checked: number };

function calcPattern(attempts: Attempt[], byId: Map<string, Question>): CalcPattern {
  const errors: CalcError[] = [];
  let checked = 0;
  for (const a of attempts) {
    const q = byId.get(a.q);
    if (q?.type !== "short" || !q.results.length || !a.v) continue;
    q.results.forEach((r, i) => {
      checked++;
      const raw = a.v![i] ?? "";
      // richtig gelöste Ergebnisse überspringen (gleiche Prüfung wie in der App)
      if (checkResult(r, raw)) return;
      const { kind, step } = classifyCalc(r, raw, q.steps);
      errors.push({ qid: q.id, label: r.label, entered: raw, expected: r, kind, step, at: a.at });
    });
  }
  const byKind = new Map<CalcErrorKind, number>();
  for (const e of errors) byKind.set(e.kind, (byKind.get(e.kind) ?? 0) + 1);
  return {
    errors: errors.sort((x, y) => y.at - x.at),
    byKind: [...byKind.entries()].map(([kind, count]) => ({ kind, count })).sort((x, y) => y.count - x.count),
    checked,
  };
}

// ---------- Kurzantworten ----------

export type MissedPoint = { qid: string; point: string; missed: number; attempts: number };

export type ShortPattern = {
  points: MissedPoint[];
  byVerb: { verb: string; n: number; avg: number }[];
};

function shortPattern(attempts: Attempt[], byId: Map<string, Question>): ShortPattern {
  const points = new Map<string, MissedPoint>();
  const verbs = new Map<string, { n: number; sum: number }>();
  for (const a of attempts) {
    const q = byId.get(a.q);
    if (q?.type !== "short" || q.results.length || !a.miss || a.sc === undefined) continue;
    const v = VERB_LABEL[q.verb];
    const g = verbs.get(v) ?? { n: 0, sum: 0 };
    g.n++;
    g.sum += a.sc;
    verbs.set(v, g);
    q.keyPoints.forEach((point, i) => {
      const k = `${q.id}|${i}`;
      const p = points.get(k) ?? { qid: q.id, point, missed: 0, attempts: 0 };
      p.attempts++;
      if (a.miss!.includes(i)) p.missed++;
      points.set(k, p);
    });
  }
  return {
    points: [...points.values()].filter((p) => p.missed > 0).sort((x, y) => y.missed - x.missed || y.missed / y.attempts - x.missed / x.attempts),
    byVerb: [...verbs.entries()].map(([verb, g]) => ({ verb, n: g.n, avg: g.sum / g.n })).sort((x, y) => x.avg - y.avg),
  };
}

// ---------- Wahr/Falsch ----------

export type TFPattern = {
  /** Aussagen, die falsch sind: so oft fälschlich für wahr gehalten */
  falseStatements: Rate;
  /** Aussagen, die wahr sind: so oft fälschlich für falsch gehalten */
  trueStatements: Rate;
  /** Anteil „wahr“ an allen Antworten */
  saidTrue: number;
  n: number;
  /** am häufigsten fälschlich für wahr gehaltene Aussagen */
  traps: { qid: string; count: number }[];
};

function tfPattern(attempts: Attempt[], byId: Map<string, Question>): TFPattern {
  const tf = attempts.filter((a) => byId.get(a.q)?.type === "tf" && a.tf !== undefined);
  const ans = (a: Attempt) => (byId.get(a.q) as { answer: boolean }).answer;
  const onFalse = tf.filter((a) => !ans(a));
  const onTrue = tf.filter((a) => ans(a));
  const traps = new Map<string, number>();
  for (const a of onFalse) if (!a.ok) traps.set(a.q, (traps.get(a.q) ?? 0) + 1);
  return {
    falseStatements: tally(onFalse, (a) => !a.ok),
    trueStatements: tally(onTrue, (a) => !a.ok),
    saidTrue: tf.length ? tf.filter((a) => a.tf).length / tf.length : 0,
    n: tf.length,
    traps: [...traps.entries()].map(([qid, count]) => ({ qid, count })).sort((x, y) => y.count - x.count),
  };
}

// ---------- Rückfälle und Dauerbrenner ----------

export type Sticky = { qid: string; wrong: number; correct: number; lastSeen: number };

function sticky(questions: Question[], st: (q: Question) => ItemState | undefined) {
  const relapses: Sticky[] = [];
  const leeches: Sticky[] = [];
  for (const q of questions) {
    const s = st(q);
    if (!s) continue;
    const row = { qid: q.id, wrong: s.wrong, correct: s.correct, lastSeen: s.lastSeen };
    if (s.wrong >= 3) leeches.push(row);
    else if (!s.lastCorrect && s.correct >= 2) relapses.push(row);
  }
  return {
    relapses: relapses.sort((a, b) => b.correct - a.correct || b.lastSeen - a.lastSeen),
    leeches: leeches.sort((a, b) => b.wrong - a.wrong || b.lastSeen - a.lastSeen),
  };
}

// ---------- Zeit und Kontext ----------

export type Bucket = Rate & { label: string };

export type TimePattern = {
  /** Fehlerquote nach Minute in der Lernsession */
  fatigue: Bucket[];
  /** Fehlerquote nach Tageszeit */
  daytime: Bucket[];
  /** auffällig schnelle Antworten (unter der Hälfte deiner üblichen Zeit) gegenüber den übrigen */
  fast: Rate;
  normal: Rate;
  /** Klausuren: letztes Fünftel der Zeit gegenüber dem Rest */
  examEnd: Rate;
  examRest: Rate;
};

const SESSION_GAP = 20 * 60_000;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

function timePattern(practice: Attempt[], exam: Attempt[], byId: Map<string, Question>): TimePattern {
  // Ermüdung: Minuten seit Beginn der Session (Pause > 20 Min = neue Session); Blitz zählt nicht (Zeitdruck)
  const sorted = practice.filter((a) => a.m !== "blitz").sort((a, b) => a.at - b.at);
  const minute: { a: Attempt; min: number }[] = [];
  let start = 0;
  let prev = -Infinity;
  for (const a of sorted) {
    if (a.at - prev > SESSION_GAP) start = a.at;
    prev = a.at;
    minute.push({ a, min: (a.at - start) / 60_000 });
  }
  const fatigueEdges: [string, number, number][] = [
    ["0–10 Min", 0, 10],
    ["10–20 Min", 10, 20],
    ["20–40 Min", 20, 40],
    ["ab 40 Min", 40, Infinity],
  ];
  const fatigue = fatigueEdges.map(([label, lo, hi]) => ({
    label,
    ...tally(
      minute.filter((x) => x.min >= lo && x.min < hi),
      (x) => !x.a.ok,
    ),
  }));

  const all = [...practice, ...exam];
  const hourEdges: [string, (h: number) => boolean][] = [
    ["Morgens (5–11 Uhr)", (h) => h >= 5 && h < 11],
    ["Mittags (11–14 Uhr)", (h) => h >= 11 && h < 14],
    ["Nachmittags (14–18 Uhr)", (h) => h >= 14 && h < 18],
    ["Abends (18–22 Uhr)", (h) => h >= 18 && h < 22],
    ["Nachts (22–5 Uhr)", (h) => h >= 22 || h < 5],
  ];
  const daytime = hourEdges.map(([label, f]) => ({ label, ...tally(all.filter((a) => f(new Date(a.at).getHours())), (a) => !a.ok) }));

  // Tempo: nur MC und Wahr/Falsch beim Üben, verglichen mit dem eigenen Median je Typ
  const timed = practice.filter((a) => a.ms && a.m !== "blitz" && byId.get(a.q)?.type !== "short");
  const med: Record<string, number> = {};
  for (const t of ["mc", "tf"]) med[t] = median(timed.filter((a) => byId.get(a.q)?.type === t).map((a) => a.ms!));
  const isFast = (a: Attempt) => a.ms! < med[byId.get(a.q)!.type] * 0.5;
  const fast = tally(timed.filter(isFast), (a) => !a.ok);
  const normal = tally(timed.filter((a) => !isFast(a)), (a) => !a.ok);

  const posed = exam.filter((a) => a.pos !== undefined);
  return {
    fatigue,
    daytime,
    fast,
    normal,
    examEnd: tally(posed.filter((a) => a.pos! >= 0.8), (a) => !a.ok),
    examRest: tally(posed.filter((a) => a.pos! < 0.8), (a) => !a.ok),
  };
}

// ---------- Gesamtbild ----------

export type Pattern = {
  id: string;
  title: string;
  text: string;
  /** Stärke des Musters, zum Sortieren */
  weight: number;
  /** Fragen zum gezielten Üben */
  ids?: string[];
  lecture?: string;
};

export type Insights = {
  /** Antworten insgesamt (Lernstand) und Fehlerquote */
  total: Rate;
  /** Fehlerquote der letzten 7 Tage und der 7 Tage davor (Versuchs-Log und Klausuren) */
  week: Rate;
  prevWeek: Rate;
  /** Versuche im Log (Üben) und aus Klausuren */
  logged: number;
  examLogged: number;
  since: number | null;
  map: { cells: MapCell[]; dims: Dimension[] };
  mc: MCPattern;
  calc: CalcPattern;
  short: ShortPattern;
  tf: TFPattern;
  relapses: Sticky[];
  leeches: Sticky[];
  time: TimePattern;
  patterns: Pattern[];
};

const pctText = (x: number) => `${Math.round(x * 100)} %`;

export function computeInsights(input: InsightInput): Insights {
  const byId = new Map(input.questions.map((q) => [q.id, q]));
  const st = (q: Question) => input.items[itemKey(input.subjectId, q.id)];
  const practice = input.attempts.filter((a) => a.s === input.subjectId && byId.has(a.q));
  const exam = examAttempts(
    input.exams.filter((e) => e.subjectId === input.subjectId),
    byId,
  );
  const all = [...practice, ...exam];

  let n = 0;
  let wrong = 0;
  for (const q of input.questions) {
    const c = counts(st(q));
    n += c.n;
    wrong += c.wrong;
  }

  const inRange = (from: number, to: number) => all.filter((a) => a.at >= from && a.at < to);
  const map = errorMap(input, st);
  const mc = mcPattern(all, byId);
  const calc = calcPattern(all, byId);
  const short = shortPattern(all, byId);
  const tf = tfPattern(all, byId);
  const { relapses, leeches } = sticky(input.questions, st);
  const time = timePattern(practice, exam, byId);

  const result: Omit<Insights, "patterns"> = {
    total: rate(n, wrong),
    week: tally(inRange(input.now - 7 * DAY, input.now + 1), (a) => !a.ok),
    prevWeek: tally(inRange(input.now - 14 * DAY, input.now - 7 * DAY), (a) => !a.ok),
    logged: practice.length,
    examLogged: exam.length,
    since: practice.length ? Math.min(...practice.map((a) => a.at)) : null,
    map,
    mc,
    calc,
    short,
    tf,
    relapses,
    leeches,
    time,
  };
  return { ...result, patterns: patterns(result, input) };
}

/** Die auffälligsten Muster als Sätze, stärkste zuerst. */
function patterns(r: Omit<Insights, "patterns">, input: InsightInput): Pattern[] {
  const out: Pattern[] = [];
  const title = (id: string) => input.lectures.find((l) => l.id === id)?.title.split(" · ")[0] ?? id;
  const overall = r.total.rate;

  // schwächste Zelle der Fehlerlandkarte
  for (const c of r.map.cells) {
    if (c.n < MIN_SAMPLE || c.rate < 0.35 || c.rate < overall + 0.1) continue;
    out.push({
      id: `cell-${c.lecture}-${c.type}`,
      title: `${title(c.lecture)} · ${TYPE_LABEL[c.type]}`,
      text: `${pctText(c.rate)} deiner Antworten hier sind falsch – im Schnitt sind es ${pctText(overall)}.`,
      weight: (c.rate - overall) * Math.log2(c.n),
      ids: c.ids,
      lecture: c.lecture,
    });
  }

  // wiederholt gewählte falsche Option
  const top = r.mc.distractors.filter((d) => d.count >= 2);
  if (top.length) {
    out.push({
      id: "distractors",
      title: "Dieselbe falsche Antwort mehrmals",
      text:
        top.length === 1
          ? `Eine falsche Option hast du ${top[0].count}× gewählt – das spricht für ein Missverständnis, nicht für Pech.`
          : `${top.length} falsche Optionen hast du jeweils mehrmals gewählt – das spricht für Missverständnisse, nicht für Pech.`,
      weight: 1.5 + top.reduce((s, d) => s + d.count, 0) * 0.3,
      ids: [...new Set(top.map((d) => d.qid))],
    });
  }

  // zu viel / zu wenig angekreuzt
  const { over, under, multiWrong } = r.mc;
  if (multiWrong >= 5 && over >= under * 2 && over >= 4) {
    out.push({
      id: "over",
      title: "Zu viel angekreuzt",
      text: `Bei ${over} von ${multiWrong} falschen „Select all“-Antworten war eine falsche Option dabei, obwohl alle richtigen angekreuzt waren. Streiche zuerst, was sicher nicht stimmt.`,
      weight: 1 + over / multiWrong,
    });
  } else if (multiWrong >= 5 && under >= over * 2 && under >= 4) {
    out.push({
      id: "under",
      title: "Zu wenig angekreuzt",
      text: `Bei ${under} von ${multiWrong} falschen „Select all“-Antworten fehlte eine richtige Option. Prüfe jede Option einzeln – oft sind mehrere richtig.`,
      weight: 1 + under / multiWrong,
    });
  }

  // häufigster erkennbarer Rechenfehler
  const kind = r.calc.byKind.find((k) => k.kind !== "other" && k.kind !== "blank");
  if (kind && kind.count >= 2) {
    out.push({
      id: `calc-${kind.kind}`,
      title: `Rechenfehler: ${CALC_KIND_LABEL[kind.kind]}`,
      text: `${kind.count} deiner falschen Ergebnisse passen zu diesem Muster. ${CALC_KIND_TIP[kind.kind]}`,
      weight: 1.2 + kind.count * 0.3,
      ids: [...new Set(r.calc.errors.filter((e) => e.kind === kind.kind).map((e) => e.qid))],
    });
  }

  // schwächste Aufgabenart bei Kurzantworten
  const verb = r.short.byVerb[0];
  if (verb && r.short.byVerb.length > 1 && verb.n >= 4 && verb.avg < 60) {
    out.push({
      id: `verb-${verb.verb}`,
      title: `Kurzantworten: ${verb.verb}`,
      text: `Hier erreichst du im Schnitt nur ${Math.round(verb.avg)} % der Kernpunkte.`,
      weight: 1 + (60 - verb.avg) / 30,
    });
  }

  // Wahr/Falsch-Tendenz
  const { falseStatements: fs, trueStatements: ts } = r.tf;
  if (fs.n >= MIN_SAMPLE && fs.rate >= ts.rate + 0.15 && fs.wrong >= 3) {
    out.push({
      id: "tf-true",
      title: "Falsche Aussagen wirken auf dich wahr",
      text: `Falsche Aussagen hältst du in ${pctText(fs.rate)} der Fälle für wahr, wahre Aussagen verwirfst du nur in ${pctText(ts.rate)}. Achte auf einzelne Wörter, die eine Aussage kippen („immer“, „nur“, „steigt“ statt „sinkt“).`,
      weight: 1 + (fs.rate - ts.rate) * 3,
      ids: r.tf.traps.map((t) => t.qid),
    });
  } else if (ts.n >= MIN_SAMPLE && ts.rate >= fs.rate + 0.15 && ts.wrong >= 3) {
    out.push({
      id: "tf-false",
      title: "Wahre Aussagen verwirfst du zu oft",
      text: `Wahre Aussagen hältst du in ${pctText(ts.rate)} der Fälle für falsch. Du suchst womöglich zu sehr nach dem Haken.`,
      weight: 1 + (ts.rate - fs.rate) * 3,
    });
  }

  if (r.leeches.length >= 2) {
    out.push({
      id: "leeches",
      title: "Dauerbrenner",
      text: `${r.leeches.length} Fragen hast du schon mindestens dreimal falsch beantwortet. Wiederholen allein hilft hier nicht – lies den Lösungsweg und erkläre ihn dir selbst.`,
      weight: 1.3 + r.leeches.length * 0.1,
      ids: r.leeches.map((l) => l.qid),
    });
  }
  if (r.relapses.length >= 3) {
    out.push({
      id: "relapses",
      title: "Rückfälle",
      text: `${r.relapses.length} Fragen konntest du schon mehrmals und hast sie zuletzt trotzdem falsch beantwortet – ein Zeichen für Auswendiglernen statt Verstehen.`,
      weight: 1 + r.relapses.length * 0.08,
      ids: r.relapses.map((l) => l.qid),
    });
  }

  // Ermüdung
  const fat = r.time.fatigue.filter((b) => b.n >= MIN_SAMPLE);
  if (fat.length >= 2 && fat[fat.length - 1].rate - fat[0].rate >= 0.12) {
    out.push({
      id: "fatigue",
      title: "Konzentration lässt nach",
      text: `In den ersten Minuten einer Session liegst du bei ${pctText(fat[0].rate)} Fehlern, ${fat[fat.length - 1].label.replace("ab ", "nach ")} bei ${pctText(fat[fat.length - 1].rate)}. Kürzere Sessions mit Pausen bringen mehr.`,
      weight: 1 + (fat[fat.length - 1].rate - fat[0].rate) * 4,
    });
  }

  // zu schnell geantwortet
  const { fast, normal } = r.time;
  if (fast.n >= 6 && normal.n >= MIN_SAMPLE && fast.rate >= normal.rate + 0.15) {
    out.push({
      id: "fast",
      title: "Zu schnell geantwortet",
      text: `Wenn du schneller als üblich antwortest, liegst du in ${pctText(fast.rate)} der Fälle falsch – sonst in ${pctText(normal.rate)}. Lies die Frage bis zum Ende.`,
      weight: 1 + (fast.rate - normal.rate) * 4,
    });
  }

  // Zeitdruck in Klausuren
  const { examEnd, examRest } = r.time;
  if (examEnd.n >= 5 && examRest.n >= MIN_SAMPLE && examEnd.rate >= examRest.rate + 0.15) {
    out.push({
      id: "exam-end",
      title: "Fehler unter Zeitdruck",
      text: `Im letzten Fünftel der Klausurzeit sind ${pctText(examEnd.rate)} deiner Antworten falsch, vorher ${pctText(examRest.rate)}. Plane die Zeit pro Aufgabe vorher ein.`,
      weight: 1 + (examEnd.rate - examRest.rate) * 4,
    });
  }

  return out.sort((a, b) => b.weight - a.weight);
}
