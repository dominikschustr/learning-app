"use client";

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calculator,
  CheckSquare,
  Clock,
  Grid3x3,
  Lightbulb,
  ListChecks,
  Repeat,
  ToggleLeft,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { fmtResult } from "@/lib/calc";
import {
  CALC_KIND_LABEL,
  CALC_KIND_TIP,
  MIN_SAMPLE,
  TYPE_LABEL,
  computeInsights,
  type Bucket,
  type Insights as Data,
  type Rate,
} from "@/lib/insights";
import type { Question, QuestionType, Subject } from "@/lib/schema";
import { useApp, useHydrated } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { alpha, cn, count } from "@/lib/utils";
import { FormulaText } from "./FormulaText";
import { Bar, ButtonLink, Chip, Skeleton } from "./ui";

/** Höchstzahl an Fragen in einem „Gezielt üben“-Link */
const PICK_MAX = 25;

const pct = (x: number) => `${Math.round(x * 100)}%`;

function questionText(q: Question | undefined): string {
  if (!q) return "";
  const t = q.type === "tf" ? q.statement : q.prompt;
  const flat = t.replace(/\s+/g, " ").trim();
  return flat.length > 140 ? `${flat.slice(0, 137)}…` : flat;
}

/** Fehleranalyse eines Fachs: wo, wie und wann Fehler passieren – mit Sprung ins gezielte Üben. */
export function Insights({ subject, questions }: { subject: Subject; questions: Question[] }) {
  const hydrated = useHydrated();
  const items = useApp((s) => s.items);
  const attempts = useApp((s) => s.attempts);
  const exams = useApp((s) => s.exams);
  const now = useNow();
  const data = useMemo(
    () =>
      computeInsights({
        subjectId: subject.id,
        questions,
        lectures: subject.lectures,
        items,
        attempts: attempts ?? [],
        exams,
        now,
      }),
    [subject, questions, items, attempts, exams, now],
  );
  const byId = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const base = `/s/${subject.id}`;

  if (!hydrated) return <Skeleton className="h-96" />;

  const ctx: Ctx = { data, byId, base, subject };
  const empty = data.total.n === 0 && data.examLogged === 0 && data.logged === 0;

  return (
    <div className="mx-auto max-w-4xl space-y-8 sm:space-y-10">
      <Link href={base} className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> {subject.name}
      </Link>

      <header>
        <p className="eyebrow">Mistake analysis · {subject.short}</p>
        <h1 className="display mt-2 text-3xl sm:text-5xl">Your mistake patterns</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Not just how much goes wrong, but where, how and when. Click a pattern to practise exactly those questions.
        </p>
        <Headline data={data} />
      </header>

      {empty ? (
        <div className="card p-6 text-center sm:p-10">
          <p className="display text-2xl">No answers yet</p>
          <p className="mx-auto mt-2 max-w-md text-muted">Answer a few questions and the app will show you here where your mistakes come from.</p>
          <ButtonLink className="mt-5" href={`${base}/practice?mode=smart`}>
            Recommended session
          </ButtonLink>
        </div>
      ) : (
        <>
          <Patterns {...ctx} />
          <ErrorMap {...ctx} />
          <MultipleChoice {...ctx} />
          <CalcErrors {...ctx} />
          <ShortAnswers {...ctx} />
          <TrueFalse {...ctx} />
          <Sticky {...ctx} />
          <Timing {...ctx} />
          <p className="text-xs text-muted">
            Based on all answers in your progress and all exams and tests. Details such as selected options, typed values and answer times in practice have only been recorded since{" "}
            {data.since ? new Date(data.since).toLocaleDateString("en-GB") : "today"} ({data.logged} attempts).
          </p>
        </>
      )}
    </div>
  );
}

type Ctx = { data: Data; byId: Map<string, Question>; base: string; subject: Subject };

function pickHref(base: string, ids: string[]): string {
  return `${base}/practice?mode=pick&q=${ids.slice(0, PICK_MAX).join(",")}`;
}

function Headline({ data }: { data: Data }) {
  const { total, week, prevWeek } = data;
  const delta = week.n >= MIN_SAMPLE && prevWeek.n >= MIN_SAMPLE ? week.rate - prevWeek.rate : null;
  return (
    <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Stat label="Answers in total" value={total.n.toLocaleString("en-GB")} />
      <Stat label="Of these wrong" value={total.n ? pct(total.rate) : "–"} />
      <Stat
        label="Error rate, last 7 days"
        value={week.n ? pct(week.rate) : "–"}
        note={
          delta === null ? (
            week.n ? count(week.n, "answer") : "no answers"
          ) : (
            <span className={cn("inline-flex items-center gap-1", delta <= 0 ? "text-good" : "text-bad")}>
              {delta <= 0 ? <ArrowDownRight className="size-3.5" /> : <ArrowUpRight className="size-3.5" />}
              {Math.abs(Math.round(delta * 100))} points {delta <= 0 ? "better" : "worse"} than the week before
            </span>
          )
        }
      />
    </dl>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: React.ReactNode }) {
  return (
    <div className="card p-4 last:max-sm:col-span-2">
      <dt className="text-xs font-semibold text-muted">{label}</dt>
      <dd className="display mt-1 text-2xl tabular-nums sm:text-3xl">{value}</dd>
      {note && <dd className="mt-1 text-xs text-muted">{note}</dd>}
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  sub,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="display flex items-start gap-2 text-2xl">
        <Icon className="mt-1.5 size-5 shrink-0 text-muted" /> {title}
      </h2>
      {sub && <p className="mt-1 max-w-2xl text-sm text-muted">{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line-strong p-4 text-sm text-muted">{children}</p>;
}

function QuestionLine({ q, className }: { q: Question | undefined; className?: string }) {
  return <FormulaText text={questionText(q)} className={cn("text-sm font-medium", className)} />;
}

// ---------- Muster ----------

function Patterns({ data, base }: Ctx) {
  const list = data.patterns.slice(0, 5);
  return (
    <Section icon={Lightbulb} title="What costs you the most points" sub="The most striking patterns in your mistakes, strongest first.">
      {list.length ? (
        <ol className="grid gap-3">
          {list.map((p, i) => (
            <li key={p.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
              <span className="display grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-lg tabular-nums">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{p.title}</p>
                <p className="mt-0.5 text-sm text-ink-2">{p.text}</p>
              </div>
              {p.ids?.length ? (
                <ButtonLink variant="secondary" className="shrink-0" href={pickHref(base, p.ids)}>
                  {Math.min(p.ids.length, PICK_MAX)} Practise questions <ArrowRight className="size-4" />
                </ButtonLink>
              ) : p.lecture ? (
                <ButtonLink variant="secondary" className="shrink-0" href={`${base}/practice?mode=lecture&lecture=${p.lecture}`}>
                  Practise chapter <ArrowRight className="size-4" />
                </ButtonLink>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <Empty>No clear pattern yet. Either things are going well, or there aren’t enough answers. Keep practising, the analysis gets sharper with every answer.</Empty>
      )}
    </Section>
  );
}

// ---------- Fehlerlandkarte ----------

const TYPES: QuestionType[] = ["mc", "tf", "short"];

function ErrorMap({ data, base, subject }: Ctx) {
  const { cells, dims } = data.map;
  const types = TYPES.filter((t) => cells.some((c) => c.type === t));
  const lectures = subject.lectures.filter((l) => cells.some((c) => c.lecture === l.id));
  if (!cells.length) return null;
  const cell = (l: string, t: QuestionType) => cells.find((c) => c.lecture === l && c.type === t);
  return (
    <Section
      icon={Grid3x3}
      title="Mistake map"
      sub="Share of wrong answers by chapter and question type. The stronger the colour, the more mistakes. Click a field to practise the questions you got wrong there."
    >
      <div className="card overflow-x-auto p-3 sm:p-5">
        <table className="w-full border-separate border-spacing-[2px] text-sm">
          <thead>
            <tr>
              <th className="text-left text-xs font-semibold text-muted">Chapter</th>
              {types.map((t) => (
                <th key={t} className="px-2 text-center text-xs font-semibold text-muted">
                  {TYPE_LABEL[t]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lectures.map((l) => {
              const [code, ...rest] = l.title.split(" · ");
              return (
                <tr key={l.id}>
                  <th className="max-w-56 py-1 pr-3 text-left font-medium" title={l.title}>
                    <span className="font-bold">{code}</span> <span className="text-muted max-sm:hidden">{rest.join(" · ")}</span>
                  </th>
                  {types.map((t) => {
                    const c = cell(l.id, t);
                    if (!c) return <td key={t} className="rounded-lg bg-surface-2/60" />;
                    const thin = c.n < MIN_SAMPLE;
                    const tip = `${l.title} · ${TYPE_LABEL[t]}: ${c.wrong} of ${c.n} answers wrong (${pct(c.rate)})`;
                    const body = (
                      <span className="flex h-12 flex-col items-center justify-center rounded-lg tabular-nums">
                        <span className="font-semibold">{pct(c.rate)}</span>
                        <span className="text-[11px] text-muted">{c.n} ans.</span>
                      </span>
                    );
                    return (
                      <td
                        key={t}
                        className="min-w-20 rounded-lg p-0 transition hover:ring-2 hover:ring-ink/20"
                        style={{ background: thin ? "var(--surface-2)" : alpha(subject.color, 0.06 + c.rate * 0.6) }}
                        title={thin ? `${tip}, still few answers` : tip}
                      >
                        {c.ids.length ? (
                          <Link href={pickHref(base, c.ids)} className="block" aria-label={tip}>
                            {body}
                          </Link>
                        ) : (
                          body
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted">Grey: fewer than {MIN_SAMPLE} answers, not meaningful yet.</p>
      </div>

      {dims.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {dims.map((d) => (
            <div key={d.key} className="card p-4">
              <p className="text-sm font-semibold">{d.label}</p>
              <RateBars rows={d.rows} color={subject.color} />
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

function RateBars({ rows, color }: { rows: (Rate & { label: string })[]; color: string }) {
  const max = Math.max(0.01, ...rows.map((r) => (r.n >= MIN_SAMPLE ? r.rate : 0)));
  return (
    <ul className="mt-3 space-y-2.5">
      {rows.map((r) => {
        const thin = r.n < MIN_SAMPLE;
        return (
          <li key={r.label} title={`${r.wrong} of ${r.n} answers wrong`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={cn(thin && "text-muted")}>{r.label}</span>
              <span className="tabular-nums text-ink-2">
                {thin ? <span className="text-xs text-muted">{r.n} ans., too few</span> : `${pct(r.rate)} wrong`}
              </span>
            </div>
            <Bar className="mt-1" value={thin ? 0 : r.rate / max} color={color} />
          </li>
        );
      })}
    </ul>
  );
}

// ---------- Multiple Choice ----------

function MultipleChoice({ data, byId, base }: Ctx) {
  const { distractors, over, under, both, multiWrong } = data.mc;
  const hasMc = [...byId.values()].some((q) => q.type === "mc");
  if (!hasMc) return null;
  // falsch gewählte Optionen je Frage bündeln, Fragen mit den häufigsten Fehlgriffen zuerst
  const groups: { qid: string; options: typeof distractors }[] = [];
  for (const d of distractors) {
    const g = groups.find((x) => x.qid === d.qid);
    if (g) g.options.push(d);
    else groups.push({ qid: d.qid, options: [d] });
  }
  groups.splice(6);
  return (
    <Section
      icon={CheckSquare}
      title="Multiple choice: which wrong options tempt you"
      sub="If you pick the same wrong option several times, there is usually a misconception behind it. The explanation shows where the error in reasoning lies."
    >
      {multiWrong >= 3 && (
        <div className="card mb-3 p-4">
          <p className="text-sm font-semibold">Wrong “select all” answers ({multiWrong})</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {(
              [
                ["Ticked too many", over, "one wrong option too many"],
                ["Ticked too few", under, "a correct option was missing"],
                ["Both", both, "wrong ones included and correct ones missing"],
              ] as const
            ).map(([label, n, hint]) => (
              <div key={label} className="rounded-xl bg-surface-2 p-3" title={hint}>
                <p className="display text-2xl tabular-nums">{n}</p>
                <p className="text-xs font-semibold">{label}</p>
                <p className="mt-0.5 text-[11px] text-muted max-sm:hidden">{hint}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      {groups.length ? (
        <ul className="grid gap-3">
          {groups.map(({ qid, options }) => (
            <li key={qid} className="card p-4">
              <QuestionLine q={byId.get(qid)} />
              <ul className="mt-2 space-y-2">
                {options.map((d) => (
                  <li key={d.option} className="flex items-start gap-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <span className="text-muted">You pick: </span>
                      <FormulaText text={d.text} className="font-semibold text-bad" />
                      {d.why && (
                        <p className="mt-0.5 text-ink-2">
                          <FormulaText text={d.why} />
                        </p>
                      )}
                    </div>
                    <Chip className={cn("shrink-0", d.count >= 2 && "border-bad/40 text-bad")}>
                      {d.count}× in {d.attempts}
                    </Chip>
                  </li>
                ))}
              </ul>
              <Link href={pickHref(base, [qid])} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent">
                Practise again <ArrowRight className="size-3.5" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No wrongly selected options recorded yet. From now on the app remembers which option you picked while practising. Exams and tests already count.</Empty>
      )}
    </Section>
  );
}

// ---------- Rechenaufgaben ----------

function CalcErrors({ data, byId, base }: Ctx) {
  const { errors, byKind } = data.calc;
  const hasCalc = [...byId.values()].some((q) => q.type === "short" && q.results.length);
  if (!hasCalc) return null;
  const total = errors.length;
  // gleiche Aufgabe, gleiches Ergebnis, gleiche Eingabe nur einmal zeigen
  const recent = errors.filter((e, i) => errors.findIndex((x) => x.qid === e.qid && x.label === e.label && x.entered.trim() === e.entered.trim()) === i).slice(0, 8);
  return (
    <Section
      icon={Calculator}
      title="Calculations: what kind of mistake"
      sub="Every wrong result is compared with the solution: sign, percent instead of decimal, thousands, rounding, or an intermediate result from the worked solution."
    >
      {total ? (
        <div className="grid gap-3 lg:grid-cols-[2fr_3fr]">
          <div className="card p-4">
            <p className="text-sm font-semibold">{total} wrong results</p>
            <ul className="mt-3 space-y-3">
              {byKind.map((k) => (
                <li key={k.kind}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span>{CALC_KIND_LABEL[k.kind]}</span>
                    <span className="tabular-nums text-ink-2">{k.count}</span>
                  </div>
                  <Bar className="mt-1" value={k.count / total} color="var(--ink-2)" />
                  <p className="mt-1 text-xs text-muted">{CALC_KIND_TIP[k.kind]}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="card p-4">
            <p className="text-sm font-semibold">Most recent</p>
            <ul className="mt-2 divide-y divide-line/70">
              {recent.map((e, i) => (
                <li key={`${e.qid}-${e.label}-${i}`} className="py-2.5">
                  <Link href={pickHref(base, [e.qid])} className="group block">
                    <QuestionLine q={byId.get(e.qid)} className="line-clamp-1 text-muted group-hover:text-ink" />
                    <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm">
                      <FormulaText text={e.label} className="font-medium" />
                      <span className="tabular-nums text-bad line-through">{e.entered.trim() || "—"}</span>
                      <span className="tabular-nums font-semibold">{fmtResult(e.expected)}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {CALC_KIND_LABEL[e.kind]}
                      {e.step ? ` · “${e.step}”` : ""}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <Empty>No wrong calculation results recorded yet. From now on the app remembers the values you type. Exams and tests already count.</Empty>
      )}
    </Section>
  );
}

// ---------- Kurzantworten ----------

function ShortAnswers({ data, byId, base }: Ctx) {
  const { points, byVerb } = data.short;
  const hasText = [...byId.values()].some((q) => q.type === "short" && !q.results.length);
  if (!hasText) return null;
  return (
    <Section
      icon={ListChecks}
      title="Short answers: which key points are missing"
      sub="From AI grading or self-assessment: which key points you leave out most often and which task type earns you the fewest points."
    >
      {points.length || byVerb.length ? (
        <div className="grid gap-3 lg:grid-cols-[2fr_3fr]">
          <div className="card p-4">
            <p className="text-sm font-semibold">Key points covered by task type</p>
            <ul className="mt-3 space-y-2.5">
              {byVerb.map((v) => (
                <li key={v.verb}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span>{v.verb}</span>
                    <span className="tabular-nums text-ink-2">
                      Ø {Math.round(v.avg)}% <span className="text-xs text-muted">· {v.n}×</span>
                    </span>
                  </div>
                  <Bar className="mt-1" value={v.avg / 100} color="var(--ink-2)" />
                </li>
              ))}
            </ul>
          </div>
          <div className="card p-4">
            <p className="text-sm font-semibold">Most often forgotten</p>
            <ul className="mt-2 divide-y divide-line/70">
              {points.slice(0, 6).map((p) => (
                <li key={`${p.qid}-${p.point}`} className="py-2.5">
                  <Link href={pickHref(base, [p.qid])} className="group block">
                    <p className="flex items-start justify-between gap-3 text-sm">
                      <FormulaText text={p.point} className="font-medium" />
                      <span className="shrink-0 tabular-nums text-bad">
                        {p.missed}/{p.attempts}
                      </span>
                    </p>
                    <QuestionLine q={byId.get(p.qid)} className="mt-0.5 line-clamp-1 text-xs font-normal text-muted group-hover:text-ink" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <Empty>No graded short answers recorded yet.</Empty>
      )}
    </Section>
  );
}

// ---------- Wahr/Falsch ----------

function TrueFalse({ data, byId, base }: Ctx) {
  const { falseStatements, trueStatements, n, traps } = data.tf;
  const hasTf = [...byId.values()].some((q) => q.type === "tf");
  if (!hasTf) return null;
  return (
    <Section
      icon={ToggleLeft}
      title="True/false: your tendency"
      sub="Do you tend to fall for false statements, or do you reject true ones? You can train yourself out of both."
    >
      {n ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card p-4">
            <TfRow label="False statements taken for true" r={falseStatements} />
            <TfRow label="True statements taken for false" r={trueStatements} />
          </div>
          <div className="card p-4">
            <p className="text-sm font-semibold">Traps you fall for</p>
            {traps.length ? (
              <ul className="mt-2 divide-y divide-line/70">
                {traps.slice(0, 4).map((t) => (
                  <li key={t.qid} className="py-2">
                    <Link href={pickHref(base, [t.qid])} className="flex items-start justify-between gap-3 hover:text-accent">
                      <QuestionLine q={byId.get(t.qid)} className="line-clamp-2" />
                      <span className="shrink-0 text-sm tabular-nums text-bad">{t.count}×</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted">None. So far you spot false statements reliably.</p>
            )}
          </div>
        </div>
      ) : (
        <Empty>No true/false answers recorded yet. From now on the app remembers your answers (in blitz rounds too).</Empty>
      )}
    </Section>
  );
}

function TfRow({ label, r }: { label: string; r: Rate }) {
  return (
    <div className="py-2 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-ink-2">{r.n ? `${pct(r.rate)} · ${r.wrong}/${r.n}` : "–"}</span>
      </div>
      <Bar className="mt-1" value={r.rate} color="var(--ink-2)" />
    </div>
  );
}

// ---------- Dauerbrenner und Rückfälle ----------

function Sticky({ data, byId, base }: Ctx) {
  const { leeches, relapses } = data;
  if (!leeches.length && !relapses.length) return null;
  const list = (title: string, hint: string, rows: typeof leeches, render: (r: (typeof leeches)[number]) => string) =>
    rows.length > 0 && (
      <div className="card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">
              {title} · {rows.length}
            </p>
            <p className="mt-0.5 text-xs text-muted">{hint}</p>
          </div>
          <ButtonLink variant="secondary" className="h-9 shrink-0 px-4" href={pickHref(base, rows.map((r) => r.qid))}>
            Practise
          </ButtonLink>
        </div>
        <ul className="mt-2 divide-y divide-line/70">
          {rows.slice(0, 5).map((r) => (
            <li key={r.qid} className="flex items-start justify-between gap-3 py-2">
              <QuestionLine q={byId.get(r.qid)} className="line-clamp-2" />
              <span className="shrink-0 text-xs tabular-nums text-muted">{render(r)}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <Section icon={Repeat} title="Repeat offenders and relapses" sub="Questions that keep going wrong. Understanding helps more than repetition here.">
      <div className="grid gap-3 lg:grid-cols-2">
        {list("Repeat offenders", "answered wrong at least three times", leeches, (r) => `${r.wrong}× wrong`)}
        {list("Relapses", "known several times, last answered wrong", relapses, (r) => `${r.correct}× correct, then wrong`)}
      </div>
    </Section>
  );
}

// ---------- Zeit ----------

function Timing({ data, subject }: Ctx) {
  const { fatigue, daytime, fast, normal, examEnd, examRest } = data.time;
  const any = [...fatigue, ...daytime].some((b) => b.n > 0) || fast.n + examEnd.n > 0;
  return (
    <Section
      icon={Clock}
      title="When mistakes happen"
      sub="Error rate by length of the study session, time of day, answer speed and phase of the exam."
    >
      {any ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card p-4">
            <p className="text-sm font-semibold">By minutes into the session</p>
            <RateBars rows={fatigue.filter((b) => b.n > 0)} color={subject.color} />
          </div>
          <div className="card p-4">
            <p className="text-sm font-semibold">By time of day</p>
            <RateBars rows={daytime.filter((b) => b.n > 0)} color={subject.color} />
          </div>
          <Compare
            title="Answer speed (multiple choice, true/false)"
            a={{ label: "Faster than usual", ...fast }}
            b={{ label: "Normal speed", ...normal }}
            color={subject.color}
          />
          <Compare
            title="Exams and tests"
            a={{ label: "Last fifth of the time", ...examEnd }}
            b={{ label: "Before that", ...examRest }}
            color={subject.color}
          />
        </div>
      ) : (
        <Empty>No timing data yet. From now on the app measures when and how fast you answer while practising.</Empty>
      )}
    </Section>
  );
}

function Compare({ title, a, b, color }: { title: string; a: Bucket; b: Bucket; color: string }) {
  return (
    <div className="card p-4">
      <p className="text-sm font-semibold">{title}</p>
      {a.n + b.n ? (
        <RateBars rows={[a, b]} color={color} />
      ) : (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted">
          <AlertTriangle className="size-4" /> No data yet
        </p>
      )}
    </div>
  );
}
