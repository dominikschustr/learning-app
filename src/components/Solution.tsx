import { AlertTriangle, BookOpenCheck, ListChecks, MonitorPlay, PenLine, Presentation, ScrollText } from "lucide-react";
import type { Basis, Step, Table } from "@/lib/schema";
import { cn } from "@/lib/utils";
import { FormulaText } from "./FormulaText";

/** Tabelle wie in der Prüfung (Fallbeschreibung oder Lösungsschritt). */
export function DataTable({ t, compact }: { t: Table; compact?: boolean }) {
  // Kreuz-Matrix (z. B. O/CPV-Framework): lange Zeilentitel umbrechen, Kreuze mittig – statt endlos breiter Zeilen
  const matrix = t.rows.every((r) => r.slice(1).every((c) => c.length <= 3)) && t.rows.some((r) => r[0].length > 40);
  return (
    <div>
      {t.caption && <p className="mb-1.5 font-semibold text-ink">{t.caption}</p>}
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className={cn("w-full text-left tabular-nums", !matrix && "min-w-max", compact ? "text-[0.78rem]" : "text-[0.8rem]")}>
          <thead className="bg-accent/10 text-ink">
            <tr>
              {t.head.map((h, j) => (
                <th key={j} className={cn("px-2.5 py-1.5 font-semibold sm:px-3 sm:py-2", matrix && j > 0 && "w-12 text-center")}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, j) => (
              <tr key={j} className="border-t border-line even:bg-surface-2/50">
                {r.map((cell, k) => (
                  <td
                    key={k}
                    className={cn("px-2.5 py-1 sm:px-3 sm:py-1.5", k === 0 && "font-medium text-ink", matrix && k > 0 && "text-center")}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Ausführlicher Lösungsweg: nummerierte Schritte mit Begründung, Rechnung, Tabelle und Ergebnis. */
export function SolutionSteps({ steps, pitfalls = [] }: { steps: Step[]; pitfalls?: string[] }) {
  return (
    <div className="space-y-3 text-sm">
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={i} className="rounded-xl border border-line bg-surface-2/40 p-3 sm:p-4">
            <p className="flex items-start gap-2.5 font-semibold leading-snug text-ink">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent/15 text-xs font-bold text-accent">
                {i + 1}
              </span>
              <span className="pt-0.5">{s.title}</span>
            </p>
            <div className="mt-2 space-y-2.5 sm:pl-[2.125rem]">
              {s.why && <FormulaText text={s.why} className="block leading-relaxed text-ink-2" />}
              {s.lines.length > 0 && (
                <div className="space-y-1 overflow-x-auto rounded-lg border border-line bg-surface px-3 py-2 text-[13px] tabular-nums leading-relaxed text-ink">
                  {s.lines.map((l, j) => (
                    <p key={j} className={cn(l.startsWith("  ") && "pl-4 text-ink-2")}>
                      <FormulaText text={l.trim()} />
                    </p>
                  ))}
                </div>
              )}
              {s.table && <DataTable t={s.table} compact />}
              {s.result && (
                <p className="rounded-lg bg-good-soft px-3 py-1.5 font-semibold text-ink">
                  → <FormulaText text={s.result} />
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
      {pitfalls.length > 0 && (
        <div className="rounded-xl border border-bad/25 bg-bad-soft p-3 sm:p-4">
          <p className="flex items-center gap-2 font-semibold text-bad">
            <AlertTriangle className="size-4" /> Common mistakes
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 leading-relaxed text-ink-2">
            {pitfalls.map((p) => (
              <li key={p}>
                <FormulaText text={p} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Art der Quelle: Symbol und Bezeichnung. */
const BASIS_KIND = {
  slides: {
    Icon: Presentation,
    label: "Slides",
  },
  exam: {
    Icon: ScrollText,
    label: "Past exam",
  },
  case: {
    Icon: BookOpenCheck,
    label: "Exercise",
  },
  quiz: {
    Icon: ListChecks,
    label: "Quiz",
  },
  video: {
    Icon: MonitorPlay,
    label: "Theory video",
  },
  own: {
    Icon: PenLine,
    label: "Custom question",
  },
} as const;
/** Niveau gemessen an den Unterlagen: Wissensfrage wie im Folien-Quiz, Einzelfrage wie in der Klausur, ganzer Klausurteil */
const LEVEL = { 1: "Slide quiz level", 2: "Exam question level", 3: "Main exam task level" } as const;

/**
 * „Orientiert an“: Altklausur, Folien oder Übungsfall, dazu das Niveau der Aufgabe – als ruhige Zeile neben der
 * Fragenart, ohne farbige Etiketten (die Frage selbst soll das Auffälligste sein).
 */
export function BasisLine({ basis, difficulty }: { basis: Basis[]; difficulty?: number }) {
  if (!basis.length && difficulty === undefined) return null;
  return (
    <>
      {basis.map((b, i) => {
        const k = BASIS_KIND[b.kind];
        // „Folien L3“ → „Folien“ + „L3“; Quelle gleich Bezeichnung („Eigene Aufgabe“) → nur die Angabe; sonst Quelle vollständig
        const rest =
          b.source === k.label ? "" : b.source.startsWith(`${k.label} `) ? b.source.slice(k.label.length + 1) : b.source;
        return (
          <span key={i} className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-xs text-muted">
            <k.Icon className="size-3.5 shrink-0" />
            <span className="min-w-0">
              <span className="font-medium text-ink-2">{k.label}</span>
              {rest && ` · ${rest}`}
              {b.ref && ` · ${b.ref}`}
            </span>
          </span>
        );
      })}
      {difficulty !== undefined && (
        <span className="inline-flex items-center gap-1.5 text-xs text-muted" title={LEVEL[difficulty as 1 | 2 | 3]}>
          <span className="flex gap-0.5" aria-hidden>
            {[1, 2, 3].map((d) => (
              <span key={d} className={cn("size-1.5 rounded-full", d <= difficulty ? "bg-accent" : "bg-line-strong")} />
            ))}
          </span>
          {LEVEL[difficulty as 1 | 2 | 3]}
        </span>
      )}
    </>
  );
}
