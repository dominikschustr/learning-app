"use client";

import { RotateCcw, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import type { Case, Question, Subject } from "@/lib/schema";
import { TASK_TYPE, sessionPlan, taskType, type SessionEntry } from "@/lib/session";
import { FormulaText } from "./FormulaText";
import { Bar } from "./ui";

type Props<E extends SessionEntry> = {
  onClose: () => void;
  subject: Subject;
  queue: E[];
  index: number;
  results: ReadonlyMap<E, boolean>;
  caseOf: (q: Question) => Case | undefined;
};

/** Übersicht über den laufenden Durchgang: was noch ansteht (Anzahl, Aufgabentypen, Kapitel, Reihenfolge) und der bisherige Stand. */
export function SessionOverview<E extends SessionEntry>({ open, ...props }: Props<E> & { open: boolean }) {
  const { onClose } = props;
  // Esc schließt; die Seite dahinter scrollt nicht mit
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="session-overview"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-ink/30 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Übersicht über den Durchgang"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 32, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-line bg-bg shadow-soft"
          >
            <Panel {...props} />
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Panel<E extends SessionEntry>({ onClose, subject, queue, index, results, caseOf }: Props<E>) {
  const plan = sessionPlan(queue, index, results);
  const left = plan.open.length;
  const titleOf = new Map(subject.lectures.map((l) => [l.id, l.title]));
  const code = (lecture: string) => (titleOf.get(lecture) ?? lecture).split(" · ")[0];
  // Kapitel in der Reihenfolge des Fachs, nicht in der des Durchgangs
  const order = subject.lectures.map((l) => l.id);
  const lectures = [...plan.lectures].sort((a, b) => order.indexOf(a.lecture) - order.indexOf(b.lecture));
  const past = [
    `${plan.right} richtig`,
    `${plan.wrong} falsch`,
    plan.skipped > 0 && `${plan.skipped} übersprungen`,
  ].filter(Boolean);

  return (
    <>
      <header className="flex items-start justify-between gap-3 border-b border-line px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top))] sm:px-6">
        <div>
          <p className="eyebrow">Dieser Durchgang</p>
          <h2 className="display text-2xl">
            {left ? `Noch ${left} ${left === 1 ? "Aufgabe" : "Aufgaben"}` : "Keine Aufgabe mehr offen"}
          </h2>
          <p className="mt-1 text-sm text-muted">Bisher {past.join(" · ")}</p>
        </div>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="Übersicht schließen"
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
        >
          <X className="size-5" />
        </button>
      </header>

      <div className="flex-1 space-y-7 overflow-y-auto px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-5 sm:px-6">
        {left > 0 && (
          <>
            <Counts
              title="Aufgabentypen"
              total={left}
              color={subject.color}
              rows={plan.types.map(({ type, n }) => ({ key: type, label: TASK_TYPE[type][n === 1 ? 0 : 1], n }))}
            />
            {lectures.length > 1 && (
              <Counts
                title="Kapitel"
                total={left}
                color={subject.color}
                rows={lectures.map(({ lecture, n }) => ({ key: lecture, label: titleOf.get(lecture) ?? lecture, n }))}
              />
            )}
            <section>
              <h3 className="eyebrow">Reihenfolge</h3>
              {plan.retries > 0 && (
                <p className="mt-1 text-xs text-muted">
                  {plan.retries === 1 ? "Eine Aufgabe ist" : `${plan.retries} Aufgaben sind`} ein zweiter Versuch, weil du beim ersten Mal falsch
                  lagst.
                </p>
              )}
              <ol className="mt-2 divide-y divide-line/70">
                {plan.open.map(({ entry, pos }) => {
                  const { q, retry } = entry;
                  const current = pos === index + 1;
                  return (
                    <li key={pos} aria-current={current || undefined} className="flex gap-3 py-2.5 text-sm">
                      <span className="w-7 shrink-0 text-right tabular-nums text-muted">{pos}</span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 leading-snug text-ink-2">
                          <FormulaText text={q.type === "tf" ? q.statement : q.prompt} />
                        </span>
                        <span className="mt-0.5 block text-xs text-muted">
                          {current && <span className="font-semibold text-accent">Aktuell · </span>}
                          {[TASK_TYPE[taskType(q)][0], code(q.lecture), caseOf(q)?.title].filter(Boolean).join(" · ")}
                          {retry && (
                            <span className="ml-1.5 inline-flex items-center gap-1 font-semibold text-warn">
                              <RotateCcw className="size-3" /> Zweiter Versuch
                            </span>
                          )}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>
          </>
        )}
      </div>
    </>
  );
}

/** Anzahl je Gruppe mit Balken (Anteil an allen offenen Aufgaben). */
function Counts({
  title,
  rows,
  total,
  color,
}: {
  title: string;
  rows: { key: string; label: string; n: number }[];
  total: number;
  color: string;
}) {
  return (
    <section>
      <h3 className="eyebrow">{title}</h3>
      <ul className="mt-2.5 space-y-2.5">
        {rows.map((r) => (
          <li key={r.key} className="text-sm">
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate text-ink-2">{r.label}</span>
              <span className="shrink-0 font-semibold tabular-nums">{r.n}</span>
            </span>
            <Bar value={r.n / total} color={color} className="mt-1 h-1.5" />
          </li>
        ))}
      </ul>
    </section>
  );
}
