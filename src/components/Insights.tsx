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
import { alpha, cn } from "@/lib/utils";
import { FormulaText } from "./FormulaText";
import { Bar, ButtonLink, Chip, Skeleton } from "./ui";

/** Höchstzahl an Fragen in einem „Gezielt üben“-Link */
const PICK_MAX = 25;

const pct = (x: number) => `${Math.round(x * 100)} %`;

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
        <p className="eyebrow">Fehleranalyse · {subject.short}</p>
        <h1 className="display mt-2 text-3xl sm:text-5xl">Deine Fehlermuster</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Nicht nur wie viel falsch ist, sondern wo, wie und wann. Klick auf ein Muster, um genau diese Fragen zu üben.
        </p>
        <Headline data={data} />
      </header>

      {empty ? (
        <div className="card p-6 text-center sm:p-10">
          <p className="display text-2xl">Noch keine Antworten</p>
          <p className="mx-auto mt-2 max-w-md text-muted">Beantworte ein paar Fragen – dann zeigt die App hier, wo deine Fehler herkommen.</p>
          <ButtonLink className="mt-5" href={`${base}/practice?mode=smart`}>
            Empfohlene Session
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
            Grundlage: alle Antworten im Lernstand und alle Klausuren und Tests. Details wie gewählte Optionen, eingetippte
            Werte und Antwortzeiten beim Üben werden erst seit{" "}
            {data.since ? new Date(data.since).toLocaleDateString("de-DE") : "jetzt"} erfasst ({data.logged} Versuche).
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
      <Stat label="Antworten insgesamt" value={total.n.toLocaleString("de-DE")} />
      <Stat label="Davon falsch" value={total.n ? pct(total.rate) : "–"} />
      <Stat
        label="Fehlerquote letzte 7 Tage"
        value={week.n ? pct(week.rate) : "–"}
        note={
          delta === null ? (
            week.n ? `${week.n} Antworten` : "keine Antworten"
          ) : (
            <span className={cn("inline-flex items-center gap-1", delta <= 0 ? "text-good" : "text-bad")}>
              {delta <= 0 ? <ArrowDownRight className="size-3.5" /> : <ArrowUpRight className="size-3.5" />}
              {Math.abs(Math.round(delta * 100))} Punkte {delta <= 0 ? "besser" : "schlechter"} als die Woche davor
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
    <Section icon={Lightbulb} title="Was dir die meisten Punkte kostet" sub="Die auffälligsten Muster in deinen Fehlern, das stärkste zuerst.">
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
                  {Math.min(p.ids.length, PICK_MAX)} Fragen üben <ArrowRight className="size-4" />
                </ButtonLink>
              ) : p.lecture ? (
                <ButtonLink variant="secondary" className="shrink-0" href={`${base}/practice?mode=lecture&lecture=${p.lecture}`}>
                  Kapitel üben <ArrowRight className="size-4" />
                </ButtonLink>
              ) : null}
            </li>
          ))}
        </ol>
      ) : (
        <Empty>Noch kein deutliches Muster – entweder läuft es gut, oder es gibt noch zu wenige Antworten. Übe weiter, die Auswertung wird mit jeder Antwort genauer.</Empty>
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
      title="Fehlerlandkarte"
      sub="Anteil falscher Antworten je Kapitel und Fragetyp – je kräftiger, desto mehr Fehler. Klick auf ein Feld übt die Fragen, die du dort schon falsch hattest."
    >
      <div className="card overflow-x-auto p-3 sm:p-5">
        <table className="w-full border-separate border-spacing-[2px] text-sm">
          <thead>
            <tr>
              <th className="text-left text-xs font-semibold text-muted">Kapitel</th>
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
                    const tip = `${l.title} · ${TYPE_LABEL[t]}: ${c.wrong} von ${c.n} Antworten falsch (${pct(c.rate)})`;
                    const body = (
                      <span className="flex h-12 flex-col items-center justify-center rounded-lg tabular-nums">
                        <span className="font-semibold">{pct(c.rate)}</span>
                        <span className="text-[11px] text-muted">{c.n} Antw.</span>
                      </span>
                    );
                    return (
                      <td
                        key={t}
                        className="min-w-20 rounded-lg p-0 transition hover:ring-2 hover:ring-ink/20"
                        style={{ background: thin ? "var(--surface-2)" : alpha(subject.color, 0.06 + c.rate * 0.6) }}
                        title={thin ? `${tip} – noch wenige Antworten` : tip}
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
        <p className="mt-3 text-xs text-muted">Grau: weniger als {MIN_SAMPLE} Antworten, noch nicht aussagekräftig.</p>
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
          <li key={r.label} title={`${r.wrong} von ${r.n} Antworten falsch`}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className={cn(thin && "text-muted")}>{r.label}</span>
              <span className="tabular-nums text-ink-2">
                {thin ? <span className="text-xs text-muted">{r.n} Antw. – zu wenige</span> : `${pct(r.rate)} falsch`}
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
      title="Multiple Choice: welche falschen Optionen dich locken"
      sub="Wählst du dieselbe falsche Option mehrmals, steckt meist ein Missverständnis dahinter. Die Begründung zeigt, wo der Denkfehler liegt."
    >
      {multiWrong >= 3 && (
        <div className="card mb-3 p-4">
          <p className="text-sm font-semibold">Falsche „Select all“-Antworten ({multiWrong})</p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {(
              [
                ["Zu viel angekreuzt", over, "eine falsche Option zusätzlich"],
                ["Zu wenig angekreuzt", under, "eine richtige Option fehlte"],
                ["Beides", both, "falsche dabei und richtige fehlte"],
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
                      <span className="text-muted">Du wählst: </span>
                      <FormulaText text={d.text} className="font-semibold text-bad" />
                      {d.why && (
                        <p className="mt-0.5 text-ink-2">
                          <FormulaText text={d.why} />
                        </p>
                      )}
                    </div>
                    <Chip className={cn("shrink-0", d.count >= 2 && "border-bad/40 text-bad")}>
                      {d.count}× von {d.attempts}
                    </Chip>
                  </li>
                ))}
              </ul>
              <Link href={pickHref(base, [qid])} className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent">
                Nochmal üben <ArrowRight className="size-3.5" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Noch keine falsch gewählten Optionen erfasst. Die App merkt sich ab jetzt beim Üben, welche Option du gewählt hast; Klausuren und Tests zählen schon.</Empty>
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
      title="Rechenaufgaben: welche Art Fehler"
      sub="Jedes falsche Ergebnis wird mit der Lösung verglichen: Vorzeichen, Prozent statt Dezimalzahl, Tausender, Rundung – oder ein Zwischenergebnis aus dem Lösungsweg."
    >
      {total ? (
        <div className="grid gap-3 lg:grid-cols-[2fr_3fr]">
          <div className="card p-4">
            <p className="text-sm font-semibold">{total} falsche Ergebnisse</p>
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
            <p className="text-sm font-semibold">Zuletzt</p>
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
                      {e.step ? ` · „${e.step}“` : ""}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <Empty>Noch keine falschen Rechenergebnisse erfasst. Die App merkt sich ab jetzt deine eingetippten Werte; Klausuren und Tests zählen schon.</Empty>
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
      title="Kurzantworten: welche Kernpunkte fehlen"
      sub="Aus der KI- oder Selbstbewertung: welche Kernpunkte du am häufigsten auslässt und bei welcher Aufgabenart du die wenigsten Punkte holst."
    >
      {points.length || byVerb.length ? (
        <div className="grid gap-3 lg:grid-cols-[2fr_3fr]">
          <div className="card p-4">
            <p className="text-sm font-semibold">Erreichte Kernpunkte nach Aufgabenart</p>
            <ul className="mt-3 space-y-2.5">
              {byVerb.map((v) => (
                <li key={v.verb}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span>{v.verb}</span>
                    <span className="tabular-nums text-ink-2">
                      Ø {Math.round(v.avg)} % <span className="text-xs text-muted">· {v.n}×</span>
                    </span>
                  </div>
                  <Bar className="mt-1" value={v.avg / 100} color="var(--ink-2)" />
                </li>
              ))}
            </ul>
          </div>
          <div className="card p-4">
            <p className="text-sm font-semibold">Am häufigsten vergessen</p>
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
        <Empty>Noch keine bewerteten Kurzantworten erfasst.</Empty>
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
      title="Wahr/Falsch: deine Tendenz"
      sub="Fällst du eher auf falsche Aussagen herein, oder verwirfst du wahre? Beides lässt sich gezielt abtrainieren."
    >
      {n ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card p-4">
            <TfRow label="Falsche Aussagen für wahr gehalten" r={falseStatements} />
            <TfRow label="Wahre Aussagen für falsch gehalten" r={trueStatements} />
          </div>
          <div className="card p-4">
            <p className="text-sm font-semibold">Fallen, auf die du hereinfällst</p>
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
              <p className="mt-2 text-sm text-muted">Keine – falsche Aussagen erkennst du bisher zuverlässig.</p>
            )}
          </div>
        </div>
      ) : (
        <Empty>Noch keine Wahr/Falsch-Antworten erfasst. Die App merkt sich ab jetzt deine Antworten (auch im Blitz).</Empty>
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
            Üben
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
    <Section icon={Repeat} title="Dauerbrenner und Rückfälle" sub="Fragen, die immer wieder danebengehen – hier hilft Verstehen mehr als Wiederholen.">
      <div className="grid gap-3 lg:grid-cols-2">
        {list("Dauerbrenner", "mindestens dreimal falsch beantwortet", leeches, (r) => `${r.wrong}× falsch`)}
        {list("Rückfälle", "schon mehrmals gekonnt, zuletzt falsch", relapses, (r) => `${r.correct}× richtig, dann falsch`)}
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
      title="Wann Fehler passieren"
      sub="Fehlerquote nach Dauer der Lernsession, Tageszeit, Antworttempo und Klausurphase."
    >
      {any ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="card p-4">
            <p className="text-sm font-semibold">Nach Minuten in der Session</p>
            <RateBars rows={fatigue.filter((b) => b.n > 0)} color={subject.color} />
          </div>
          <div className="card p-4">
            <p className="text-sm font-semibold">Nach Tageszeit</p>
            <RateBars rows={daytime.filter((b) => b.n > 0)} color={subject.color} />
          </div>
          <Compare
            title="Antworttempo (Multiple Choice, Wahr/Falsch)"
            a={{ label: "Schneller als üblich", ...fast }}
            b={{ label: "Normales Tempo", ...normal }}
            color={subject.color}
          />
          <Compare
            title="Klausuren und Tests"
            a={{ label: "Letztes Fünftel der Zeit", ...examEnd }}
            b={{ label: "Davor", ...examRest }}
            color={subject.color}
          />
        </div>
      ) : (
        <Empty>Noch keine Zeitdaten. Die App misst ab jetzt beim Üben, wann und wie schnell du antwortest.</Empty>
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
          <AlertTriangle className="size-4" /> Noch keine Daten
        </p>
      )}
    </div>
  );
}
