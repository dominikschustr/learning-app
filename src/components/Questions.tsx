"use client";

import { Check, CheckCircle2, ChevronDown, Circle, FileText, Loader2, ScrollText, Sparkles, X } from "lucide-react";
import { motion } from "motion/react";
import { useParams } from "next/navigation";
import { Fragment, useCallback, useMemo, useState } from "react";
import { checkResult, decodeCalc, encodeCalc, fmtResult, isCalc } from "@/lib/calc";
import type { Case, MCQuestion, Question, ShortQuestion, TFQuestion } from "@/lib/schema";
import { shortPassed, type OptionVerdict } from "@/lib/scoring";
import type { ShortGrade } from "@/lib/store";
import { cn, itemKey } from "@/lib/utils";
import { AnswerOutline } from "./AnswerOutline";
import { FormulaText } from "./FormulaText";
import { MarkableText } from "./MarkableText";
import { BasisLine, DataTable, SolutionSteps } from "./Solution";
import { Button } from "./ui";

const VERB_LABEL = { define: "Define", state: "State", explain: "Explain", calculate: "Calculate" };

/** Liefert zu einer Frage ihre Fallbeschreibung (falls sie sich auf einen Fall bezieht). */
export function useCaseOf(cases: Case[]) {
  const byId = useMemo(() => new Map(cases.map((c) => [c.id, c])), [cases]);
  return useCallback((q: Question) => (q.case ? byId.get(q.case) : undefined), [byId]);
}

/**
 * Fallbeschreibung mit Tabellen über einer Frage, wie in der Prüfung. Im Text lassen sich Stellen markieren; die
 * Markierungen gehören zum Fall (Fach + Fall-id), stehen also bei jeder Aufgabe zu diesem Fall an derselben Stelle.
 */
export function CaseContext({ c }: { c: Case }) {
  const { id: subjectId = "" } = useParams<{ id?: string }>() ?? {};
  return (
    <details open className="group mb-4 rounded-2xl border border-line bg-surface-2/60 sm:mb-6">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-semibold sm:px-4 sm:py-3">
        <FileText className="size-4 shrink-0 text-accent" />
        <span className="flex-1">{c.title}</span>
        <ChevronDown className="size-4 shrink-0 text-muted transition group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-t border-line px-3 pb-3 pt-2.5 text-[13px] leading-relaxed text-ink-2 sm:space-y-4 sm:px-4 sm:pb-4 sm:pt-3 sm:text-sm">
        <MarkableText storeKey={itemKey(subjectId, c.id)} paragraphs={c.text}>
          {c.tables.map((t, i) => (
            <DataTable key={i} t={t} />
          ))}
        </MarkableText>
      </div>
    </details>
  );
}

/**
 * Hervorhebung einer Aufgabe, die in keiner Probeklausur steht: „Weitere Klausuraufgabe“ für Originalaufgaben aus einer
 * echten Klausur, sonst „Zusatzaufgabe“ (selbst erstellt oder an eine Klausur angelehnt).
 */
export function ExtraBadge({ q, className }: { q: Pick<Question, "original" | "basis">; className?: string }) {
  const source = q.basis[0]?.source;
  return q.original ? (
    <span
      title={`Originalaufgabe${source ? ` aus „${source}“` : " aus einer Klausur"} – steht nur in keiner Probeklausur der App`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-xs font-semibold text-white dark:bg-amber-400 dark:text-amber-950",
        className,
      )}
    >
      <ScrollText className="size-3 shrink-0" />
      Weitere Klausuraufgabe
    </span>
  ) : (
    <span
      title="Selbst erstellte Aufgabe im Klausurstil – steht in keiner Probeklausur"
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-600 px-2 py-0.5 text-xs font-semibold text-white dark:bg-indigo-400 dark:text-indigo-950",
        className,
      )}
    >
      <Sparkles className="size-3 shrink-0" />
      Zusatzaufgabe
    </span>
  );
}

export function QuestionMeta({
  kind,
  extra,
  label,
  q,
}: {
  kind: "mc" | "tf" | "short";
  extra?: React.ReactNode;
  label?: string;
  /** zeigt „Orientiert an …“ und das Niveau, wenn die Frage eine Grundlage hat */
  q?: Question;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="eyebrow">{label ?? { mc: "Multiple Choice", tf: "True / False", short: "Kurzantwort" }[kind]}</span>
        {q?.extra && <ExtraBadge q={q} />}
        {extra}
      </div>
      {q && <BasisLine basis={q.basis} difficulty={q.difficulty} />}
      {q?.instruction && (
        <p className="mt-4 whitespace-pre-line text-base font-bold leading-snug sm:mt-5 sm:text-lg">{q.instruction}</p>
      )}
    </div>
  );
}

export function MCView({
  q,
  order,
  selected,
  onToggle,
  verdicts,
  context,
}: {
  q: MCQuestion;
  order: string[];
  selected: string[];
  onToggle?: (id: string) => void;
  verdicts?: Record<string, OptionVerdict> | null;
  context?: Case;
}) {
  const byId = new Map(q.options.map((o) => [o.id, o]));
  return (
    <div>
      {context && <CaseContext c={context} />}
      <QuestionMeta
        kind="mc"
        q={q}
        extra={
          <span className="text-xs text-muted">
            {q.single ? "· genau eine Antwort" : "· mehrere Antworten können richtig sein"}
          </span>
        }
      />
      <h2 className="mt-2 whitespace-pre-line text-lg font-semibold leading-snug sm:mt-3 sm:text-2xl">
        <FormulaText text={q.prompt} />
      </h2>
      <div className="mt-4 grid gap-2 sm:mt-6 sm:gap-2.5">
        {order.map((id, i) => {
          const o = byId.get(id);
          if (!o) return null;
          const isSel = selected.includes(id);
          const v = verdicts?.[id];
          return (
            <button
              key={id}
              type="button"
              disabled={!onToggle || !!verdicts}
              onClick={() => onToggle?.(id)}
              aria-pressed={isSel}
              className={cn(
                "group flex w-full items-start gap-3 rounded-2xl border-2 p-3 text-left text-[15px] transition sm:p-4 sm:text-base",
                !verdicts && (isSel ? "border-accent bg-accent/5" : "border-line bg-surface hover:border-line-strong"),
                v === "hit" && "border-good bg-good-soft",
                v === "wrong" && "border-bad bg-bad-soft",
                v === "missed" && "border-dashed border-good bg-good-soft/60",
                v === "neutral" && (o.why ? "border-line bg-surface" : "border-line bg-surface opacity-55"),
              )}
            >
              <span
                className={cn(
                  "mt-0.5 grid size-6 shrink-0 place-items-center border-2 transition",
                  q.single ? "rounded-full" : "rounded-md",
                  !verdicts && (isSel ? "border-transparent bg-accent text-white" : "border-line-strong"),
                  v === "hit" && "border-transparent bg-good text-white",
                  v === "wrong" && "border-transparent bg-bad text-white",
                  v === "missed" && "border-good text-good",
                  v === "neutral" && "border-line-strong",
                )}
              >
                {v === "wrong" ? (
                  <X className="size-4" strokeWidth={3} />
                ) : (isSel || v === "missed") && <Check className="size-4" strokeWidth={3} />}
              </span>
              <span className="flex-1">
                <FormulaText text={o.text} className={cn(v === "neutral" && o.why && "text-muted")} />
                {/* nach dem Beantworten: warum diese Option richtig oder falsch ist */}
                {verdicts && o.why && (
                  <FormulaText text={o.why} className="mt-1.5 block text-sm leading-relaxed text-ink-2" />
                )}
              </span>
              {v && v !== "neutral" && <VerdictTag v={v} single={q.single} />}
              {!verdicts && <span className="kbd hidden shrink-0 sm:inline-flex">{i + 1}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Ankreuztabelle wie im Klausurbogen: je Zeile eine Aussage, in den Spalten die zwei möglichen Antworten. Mit `revealed`
 * zeigt sie die Auswertung: richtige Antwort grün, falsch gesetztes Kreuz rot, darunter die Begründung.
 */
export function ChoiceTable({
  questions,
  selected,
  onToggle,
  revealed,
  context,
  rowExtra,
  stickyClass = "top-[calc(3.5rem+env(safe-area-inset-top))]",
}: {
  questions: MCQuestion[];
  selected: (q: MCQuestion) => string[];
  onToggle?: (q: MCQuestion, optionId: string) => void;
  revealed?: boolean;
  context?: Case;
  rowExtra?: (q: MCQuestion) => React.ReactNode;
  /** Abstand, in dem die Spaltentitel beim Scrollen stehen bleiben (Standard: unter der Kopfzeile der App) */
  stickyClass?: string;
}) {
  const first = questions[0];
  if (!first) return null;
  return (
    <div>
      {context && <CaseContext c={context} />}
      {first.instruction && <p className="whitespace-pre-line text-base font-bold leading-snug sm:text-lg">{first.instruction}</p>}
      <div className="mt-4 rounded-2xl border border-line bg-surface">
        <table className="w-full table-fixed text-left text-sm sm:text-[15px]">
          <colgroup>
            <col />
            {first.options.map((o) => (
              <col key={o.id} className="w-[5.5rem] sm:w-32" />
            ))}
          </colgroup>
          {/* Spaltentitel bleiben beim Scrollen unter der Kopfzeile (in der Klausur: unter der Uhr) stehen */}
          <thead
            className={cn("sticky z-10 text-xs sm:text-sm", stickyClass)}
          >
            <tr>
              <th scope="col" className="rounded-tl-2xl bg-surface-2 px-3 py-2.5 font-semibold sm:px-4">Item</th>
              {first.options.map((o) => (
                <th key={o.id} scope="col" className="bg-surface-2 px-1 py-2.5 text-center font-semibold leading-tight last:rounded-tr-2xl">
                  {o.text}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {questions.map((q) => {
              const sel = selected(q);
              return (
                <Fragment key={q.id}>
                <tr className="border-t border-line align-top">
                  <th scope="row" className="px-3 py-3 font-medium leading-snug sm:px-4">
                    <FormulaText text={q.prompt} />
                  </th>
                  {q.options.map((o) => {
                    const on = sel.includes(o.id);
                    const right = q.correct.includes(o.id);
                    return (
                      <td key={o.id} className="p-0 text-center">
                        <button
                          type="button"
                          disabled={!onToggle || revealed}
                          onClick={() => onToggle?.(q, o.id)}
                          aria-pressed={on}
                          aria-label={`${q.prompt}: ${o.text}${revealed ? (right ? " (richtig)" : on ? " (falsch gewählt)" : "") : ""}`}
                          className="group grid min-h-12 w-full place-items-center px-1 py-2.5"
                        >
                          <span
                            className={cn(
                              "grid size-7 place-items-center rounded-md border-2 transition",
                              !revealed && (on ? "border-transparent bg-accent text-white" : "border-line-strong group-hover:border-accent"),
                              revealed && right && on && "border-transparent bg-good text-white",
                              revealed && right && !on && "border-dashed border-good text-good",
                              revealed && !right && on && "border-transparent bg-bad text-white",
                              revealed && !right && !on && "border-line",
                            )}
                          >
                            {revealed && !right && on ? (
                              <X className="size-4" strokeWidth={3} />
                            ) : (
                              (on || (revealed && right)) && <Check className="size-4" strokeWidth={3} />
                            )}
                          </span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
                {revealed && (
                  <tr>
                    <td colSpan={q.options.length + 1} className="px-3 pb-3 text-[13px] leading-relaxed text-ink-2 sm:px-4 sm:text-sm">
                      {!sel.length && <span className="mr-1 font-semibold text-bad">Nicht beantwortet.</span>}
                      <FormulaText text={q.explanation} />
                      {rowExtra?.(q)}
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const VERDICT_TAG: Record<Exclude<OptionVerdict, "neutral">, { label: string; cls: string }> = {
  hit: { label: "richtig", cls: "bg-good text-white" },
  wrong: { label: "falsch gewählt", cls: "bg-bad text-white" },
  missed: { label: "richtig, nicht gewählt", cls: "border border-good text-good" },
};

function VerdictTag({ v, single }: { v: Exclude<OptionVerdict, "neutral">; single: boolean }) {
  const t = VERDICT_TAG[v];
  const label = single && v === "missed" ? "richtige Antwort" : t.label;
  return (
    <span className={cn("mt-0.5 shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold", t.cls)}>
      {label}
    </span>
  );
}

export function TFView({
  q,
  value,
  onChange,
  revealed,
  context,
}: {
  q: TFQuestion;
  value: boolean | null;
  onChange?: (v: boolean) => void;
  revealed?: boolean;
  context?: Case;
}) {
  return (
    <div>
      {context && <CaseContext c={context} />}
      <QuestionMeta kind="tf" q={q} />
      <h2 className="mt-2 whitespace-pre-line text-lg font-semibold leading-snug sm:mt-3 sm:text-2xl">
        <FormulaText text={q.statement} />
      </h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-6">
        {([true, false] as const).map((opt) => {
          const isSel = value === opt;
          const isRight = q.answer === opt;
          return (
            <button
              key={String(opt)}
              type="button"
              disabled={!onChange || revealed}
              onClick={() => onChange?.(opt)}
              className={cn(
                "flex h-16 flex-col items-center justify-center rounded-2xl border-2 text-lg font-semibold transition sm:h-20",
                !revealed &&
                  (isSel ? "border-accent bg-accent/5 text-accent" : "border-line bg-surface hover:border-line-strong"),
                revealed && isRight && "border-good bg-good text-white",
                revealed && isSel && !isRight && "border-bad bg-bad-soft text-bad",
                revealed && !isSel && !isRight && "border-line bg-surface text-muted opacity-55",
              )}
            >
              <span className="flex items-center gap-2">
                {revealed && isRight && <Check className="size-5" strokeWidth={3} />}
                {revealed && isSel && !isRight && <X className="size-5" strokeWidth={3} />}
                {opt ? "True" : "False"}
                {!revealed && <span className="kbd hidden sm:inline-flex">{opt ? "T" : "F"}</span>}
              </span>
              {revealed && (isRight || isSel) && (
                <span className="text-xs font-medium opacity-90">
                  {isRight ? (isSel ? "Deine Antwort · richtig" : "Richtige Antwort") : "Deine Antwort"}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ShortInput({
  q,
  text,
  onChange,
  disabled,
  context,
}: {
  q: ShortQuestion;
  text: string;
  onChange?: (t: string) => void;
  disabled?: boolean;
  context?: Case;
}) {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  if (isCalc(q)) return <CalcInput q={q} text={text} onChange={onChange} disabled={disabled} context={context} />;
  return (
    <div>
      {context && <CaseContext c={context} />}
      <QuestionMeta
        kind="short"
        q={q}
        extra={
          <span className="rounded-md bg-accent/10 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-accent">
            {VERB_LABEL[q.verb]}
          </span>
        }
      />
      <h2 className="mt-2 whitespace-pre-line text-lg font-semibold leading-snug sm:mt-3 sm:text-2xl">
        <FormulaText text={q.prompt} />
      </h2>
      <textarea
        value={text}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={disabled}
        rows={6}
        placeholder="Deine Antwort – Englisch oder Deutsch …"
        className="mt-6 w-full resize-y rounded-2xl border-2 border-line bg-surface p-4 leading-relaxed outline-none transition placeholder:text-muted focus:border-accent disabled:opacity-70"
      />
      <p className="mt-1 text-right text-xs text-muted">{words} Wörter</p>
    </div>
  );
}

/** Rechenaufgabe: ein Feld je Ergebnis, darunter optional der eigene Rechenweg. */
function CalcInput({
  q,
  text,
  onChange,
  disabled,
  context,
}: {
  q: ShortQuestion;
  text: string;
  onChange?: (t: string) => void;
  disabled?: boolean;
  context?: Case;
}) {
  const answer = decodeCalc(text, q.results.length);
  const set = (patch: Partial<typeof answer>) => onChange?.(encodeCalc({ ...answer, ...patch }));
  return (
    <div>
      {context && <CaseContext c={context} />}
      <QuestionMeta
        kind="short"
        q={q}
        label="Rechenaufgabe"
        extra={<span className="text-xs text-muted max-sm:hidden">· Ergebnisse werden automatisch geprüft</span>}
      />
      <h2 className="mt-2 whitespace-pre-line text-base font-semibold leading-snug sm:mt-3 sm:text-xl">
        <FormulaText text={q.prompt} />
      </h2>
      <div className="mt-4 grid gap-2 sm:mt-6 sm:gap-2.5">
        {q.results.map((r, i) => (
          <label
            key={r.label}
            className="flex items-center gap-3 rounded-2xl border-2 border-line bg-surface p-2.5 pl-3 transition focus-within:border-accent sm:gap-4 sm:p-3"
          >
            <FormulaText text={r.label} className="flex-1 text-sm font-medium" />
            <span className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={answer.values[i]}
                disabled={disabled}
                onChange={(e) => set({ values: answer.values.map((v, j) => (j === i ? e.target.value : v)) })}
                placeholder="Ergebnis"
                className="w-28 rounded-xl border border-line bg-surface-2 px-3 py-2 text-right tabular-nums outline-none placeholder:text-muted focus:border-accent disabled:opacity-70 sm:w-36"
              />
              <span className="w-7 shrink-0 text-sm text-muted sm:w-10">{r.unit}</span>
            </span>
          </label>
        ))}
      </div>
      <textarea
        value={answer.work}
        onChange={(e) => set({ work: e.target.value })}
        disabled={disabled}
        rows={3}
        placeholder="Rechenweg (optional, nur für dich) …"
        className="mt-3 w-full resize-y rounded-2xl border-2 border-line bg-surface p-4 text-sm leading-relaxed outline-none transition placeholder:text-muted focus:border-accent disabled:opacity-70"
      />
      <p className="mt-1 text-xs text-muted">
        Prozent als Prozentzahl (13,8) oder Dezimalzahl (0,138). Kleine Rundungsabweichungen zählen als richtig.
      </p>
    </div>
  );
}

/** Eingegebene Ergebnisse neben der Lösung, je Zeile richtig oder falsch. */
function CalcCheck({ q, answer }: { q: ShortQuestion; answer: string }) {
  const { values } = decodeCalc(answer, q.results.length);
  return (
    <ul className="mt-3 divide-y divide-line/70 text-sm">
      {q.results.map((r, i) => {
        const ok = checkResult(r, values[i]);
        return (
          <li key={r.label} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            {ok ? <CheckCircle2 className="size-4 shrink-0 text-good" /> : <X className="size-4 shrink-0 text-bad" />}
            <FormulaText text={r.label} className="min-w-0 flex-1" />
            <span className="tabular-nums">
              {!ok && <span className="mr-2 text-ink-2 line-through">{values[i].trim() || "—"}</span>}
              <span className="font-semibold">{fmtResult(r)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Was in der Auswertung unter „Deine Antwort“ steht: bei Rechenaufgaben nur der Rechenweg. */
export function answerText(q: ShortQuestion, text: string): string {
  return isCalc(q) ? decodeCalc(text, q.results.length).work : text;
}

/** Ergebnis einer Kurzantwort: KI-Bewertung oder Selbstbewertung + Musterlösung. */
export function ShortResult({
  q,
  grade,
  pending,
  onSelfGrade,
  answer = "",
}: {
  q: ShortQuestion;
  grade: ShortGrade | null;
  pending?: boolean;
  onSelfGrade?: (hit: string[]) => void;
  /** eigene Antwort, für den Abgleich der Ergebnisse bei Rechenaufgaben */
  answer?: string;
}) {
  const [checked, setChecked] = useState<string[]>([]);
  const calc = isCalc(q);

  return (
    <div className="space-y-4">
      {pending && (
        <div className="flex items-center gap-2 rounded-2xl bg-surface-2 p-4 text-sm text-muted">
          <Loader2 className="size-4 animate-spin" /> Antwort wird bewertet …
        </div>
      )}

      {grade && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className={cn(
            "rounded-2xl border p-4",
            shortPassed(grade) ? "border-good/30 bg-good-soft" : "border-bad/30 bg-bad-soft",
          )}
        >
          <div className="flex items-center gap-3">
            <span className="display text-3xl tabular-nums">{grade.score}</span>
            <span className="text-sm">
              <span className="block font-semibold">
                {shortPassed(grade)
                  ? calc
                    ? "Alle Ergebnisse richtig"
                    : "Gut – zählt als richtig"
                  : calc
                    ? "Noch nicht alle Ergebnisse richtig"
                    : "Noch nicht ausreichend"}
              </span>
              <span className="flex items-center gap-1 text-muted">
                {grade.source === "ai" ? (
                  <>
                    <Sparkles className="size-3" /> KI-Bewertung
                  </>
                ) : grade.source === "auto" ? (
                  "Automatisch geprüft"
                ) : (
                  "Selbstbewertung"
                )}
              </span>
            </span>
          </div>
          {grade.source === "ai" && <p className="mt-2 text-sm">{grade.feedback}</p>}
          {calc ? (
            <CalcCheck q={q} answer={answer} />
          ) : (
            <ul className="mt-3 space-y-1.5 text-sm">
              {q.keyPoints.map((k) => {
                const hit = grade.hit.includes(k);
                return (
                  <li key={k} className="flex gap-2">
                    {hit ? (
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-good" />
                    ) : (
                      <Circle className="mt-0.5 size-4 shrink-0 text-bad" />
                    )}
                    <FormulaText text={k} className={hit ? "" : "text-ink-2"} />
                  </li>
                );
              })}
            </ul>
          )}
        </motion.div>
      )}

      {!grade && !pending && onSelfGrade && (
        <div className="rounded-2xl border border-line bg-surface p-4">
          <p className="font-semibold">Selbstbewertung</p>
          <p className="text-sm text-muted">
            Die KI-Bewertung ist gerade nicht verfügbar. Hake ab, welche Kernpunkte deine Antwort enthält.
          </p>
          <div className="mt-3 grid gap-2">
            {q.keyPoints.map((k) => {
              const on = checked.includes(k);
              return (
                <label key={k} className="flex cursor-pointer gap-3 rounded-xl border border-line p-3 text-sm hover:bg-surface-2">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 accent-[var(--accent)]"
                    checked={on}
                    onChange={() => setChecked(on ? checked.filter((c) => c !== k) : [...checked, k])}
                  />
                  <FormulaText text={k} />
                </label>
              );
            })}
          </div>
          <Button className="mt-3" onClick={() => onSelfGrade(checked)}>
            Bewertung übernehmen
          </Button>
        </div>
      )}

      <details className="group rounded-2xl border border-line bg-surface p-4" open={!!grade}>
        <summary className="cursor-pointer text-sm font-semibold">
          {calc || q.steps.length ? "Lösungsweg" : "Musterlösung"}
        </summary>
        {q.steps.length ? (
          <div className="mt-3">
            <SolutionSteps steps={q.steps} pitfalls={q.pitfalls} />
          </div>
        ) : q.outline ? (
          <AnswerOutline outline={q.outline} prose={q.modelAnswer} />
        ) : (
          <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink-2">
            <FormulaText text={q.modelAnswer} />
          </p>
        )}
      </details>
    </div>
  );
}

export function Explanation({
  correct,
  text,
  partial,
  q,
  answer,
}: {
  correct: boolean;
  text: string;
  partial?: number;
  /** richtige Antwort, die bei falscher Antwort im Kopf genannt wird (z. B. „True“) */
  answer?: string;
  /** Multiple Choice oder Wahr/Falsch mit Lösungsweg: Schritte unter der Erklärung */
  q?: MCQuestion | TFQuestion;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        "rounded-2xl border p-4",
        correct ? "border-good/30 bg-good-soft" : "border-bad/30 bg-bad-soft",
      )}
    >
      <p className={cn("flex items-center gap-2 font-semibold", correct ? "text-good" : "text-bad")}>
        {correct ? <CheckCircle2 className="size-5" /> : <X className="size-5" />}
        {correct ? "Richtig!" : answer ? `Nicht ganz – richtig ist „${answer}“.` : "Nicht ganz."}
        {partial !== undefined && !correct && !(q?.type === "mc" && q.single) && (
          <span className="text-sm font-normal text-ink-2">
            {Math.round(partial * 100)} % der Optionen richtig beurteilt
          </span>
        )}
      </p>
      {text && (
        <p className="mt-2 text-sm leading-relaxed text-ink-2">
          <FormulaText text={text} />
        </p>
      )}
      {q && q.steps.length > 0 && (
        <details className="mt-3 rounded-xl bg-surface p-3" open>
          <summary className="cursor-pointer text-sm font-semibold">Lösungsweg</summary>
          <div className="mt-3">
            <SolutionSteps steps={q.steps} pitfalls={q.pitfalls} />
          </div>
        </details>
      )}
    </motion.div>
  );
}
