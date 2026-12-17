"use client";

import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { allSemesters, findSemester } from "@/lib/catalog";
import { cloudConfigured } from "@/lib/cloud";
import type { Catalog, SubjectSummary } from "@/lib/schema";
import { useApp } from "@/lib/store";
import { useSync } from "@/lib/sync";
import { cn, tint } from "@/lib/utils";
import { Icon } from "./Icon";
import { useAccessState } from "./Paywall";

/** So lange wartet ein neues Gerät auf den Stand des Kontos, bevor es nach dem Semester fragt. */
const SYNC_WAIT_MS = 5000;

/**
 * true, solange noch offen ist, ob das Konto schon ein Semester gewählt hat: Auf einem neuen Gerät kommt die Auswahl erst
 * mit der ersten Synchronisation. Ohne Verbindung oder nach ein paar Sekunden wird trotzdem gefragt.
 */
export function useCoursePending(): boolean {
  const waiting = useSync((s) => s.lastSync === null && (s.status === "idle" || s.status === "syncing"));
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), SYNC_WAIT_MS);
    return () => clearTimeout(t);
  }, []);
  return cloudConfigured() && waiting && !timedOut;
}

/** Erster Schritt nach der Anmeldung: Semester wählen. Danach zeigt die Startseite nur dessen Fächer. */
export function SemesterPicker({ catalog, summaries }: { catalog: Catalog; summaries: SubjectSummary[] }) {
  const setCourse = useApp((s) => s.setCourse);
  const free = useAccessState() === "free";
  const byId = new Map(summaries.map((s) => [s.subject.id, s.subject]));

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="display text-3xl sm:text-5xl">
        Which <span className="marker">semester</span> are you in?
      </h1>
      <p className="mt-3 max-w-xl text-ink-2">
        We’ll show you the subjects of that semester. You can switch at any time on the overview.
        {free && " The first chapter of every subject is free."}
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {allSemesters(catalog).map(({ school, semester }) => (
          <li key={`${school}/${semester.id}`}>
            <button
              type="button"
              onClick={() => {
                setCourse(school, semester.id);
                window.scrollTo(0, 0);
              }}
              className="card group flex h-full w-full flex-col p-5 text-left transition-colors hover:border-ink sm:p-6"
            >
              <span className="flex w-full items-center justify-between gap-3 border-b border-line pb-4">
                <span className="display text-2xl">{semester.name}</span>
                <ArrowRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink" />
              </span>
              <span className="mt-4 grid gap-3">
                {semester.subjects.map((id) => {
                  const subject = byId.get(id);
                  if (!subject) return null;
                  return (
                    <span key={id} className="flex items-center gap-3">
                      <Icon name={subject.icon} className="size-5 shrink-0" strokeWidth={1.75} style={{ color: tint(subject.color) }} />
                      {subject.name}
                    </span>
                  );
                })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Wechsel des Semesters neben der Überschrift „Your subjects“. */
export function SemesterSwitch({ catalog }: { catalog: Catalog }) {
  const course = useApp((s) => s.course);
  const setCourse = useApp((s) => s.setCourse);
  const current = findSemester(catalog, course);
  const options = allSemesters(catalog);
  if (options.length < 2) return null;
  return (
    <div role="radiogroup" aria-label="Semester" className="inline-flex shrink-0 rounded-lg border border-line p-1">
      {options.map(({ school, semester }) => {
        const active = course?.school === school && current?.id === semester.id;
        return (
          <button
            key={`${school}/${semester.id}`}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => {
              if (!active) setCourse(school, semester.id);
            }}
            className={cn(
              "h-9 whitespace-nowrap rounded-md px-3 text-sm font-semibold transition",
              active ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-2",
            )}
          >
            {semester.name}
          </button>
        );
      })}
    </div>
  );
}
