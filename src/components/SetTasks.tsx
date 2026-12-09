"use client";

import { ArrowLeft, MessageCircleQuestion, NotebookPen, Play } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import type { Question, Subject } from "@/lib/schema";
import { useHydrated } from "@/lib/store";
import { isTaskSet, taskSetGroups, taskSetQuestions, type TaskSet } from "@/lib/tasksets";
import { cn } from "@/lib/utils";
import { TaskBrowser, type Group } from "./PaperTasks";
import { ButtonLink, Skeleton } from "./ui";

/**
 * Aufgaben-Tabelle eines Aufgabensatzes aus der Vorlesung (Übungsaufgaben bzw. Übungsblätter) – dasselbe System wie
 * die Klausuraufgaben: nach Kapitel, Fragetyp und Stand filtern, einzelne Aufgaben auswählen und üben.
 */
export function SetTasks({
  subject,
  questions,
  caseTitles,
}: {
  subject: Subject;
  /** Fragen der Aufgabensätze (Übungsaufgaben und Übungsblätter) */
  questions: Question[];
  /** Fall-id → Titel, als Untertitel der Position */
  caseTitles: Record<string, string>;
}) {
  const hydrated = useHydrated();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const quizOn = subject.quizTable && taskSetQuestions("quiz", questions).length > 0;
  const tutorialOn = taskSetQuestions("tutorial", questions).length > 0;
  const available: TaskSet[] = [...(quizOn ? (["quiz"] as const) : []), ...(tutorialOn ? (["tutorial"] as const) : [])];
  const raw = params.get("set");
  const set: TaskSet = isTaskSet(raw) && available.includes(raw) ? raw : (available[0] ?? "tutorial");
  const lecture = params.get("lecture") ?? "";
  const label = set === "quiz" ? subject.quizLabel : subject.tutorialLabel;
  const note = set === "quiz" ? subject.quizNote : subject.tutorialNote;

  const groups = useMemo<Group[]>(
    () =>
      taskSetGroups(set, questions, subject.lectures).map((g) => ({
        id: g.id,
        eyebrow: g.eyebrow,
        title: g.title,
        extra: false,
        rows: g.rows.map(({ q, slot }) => ({
          key: `${g.id}:${q.id}`,
          q,
          slot,
          section: (q.case && caseTitles[q.case]) || "",
          topic: q.topic || slot,
          points: 0,
        })),
      })),
    [set, questions, subject.lectures, caseTitles],
  );

  const base = `/s/${subject.id}`;
  const inChapter = subject.lectures.some((l) => l.id === lecture) ? lecture : "";
  // alle Aufgaben (des gewählten Kapitels) der Reihe nach, wie im Original
  const allHref = `${base}/practice?mode=${set}&from=${set}${inChapter ? `&lecture=${inChapter}` : ""}`;

  if (!hydrated) return <Skeleton className="h-96" />;
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={base} className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> {subject.name}
      </Link>
      <p className="eyebrow mt-8">Aus der Vorlesung{note ? ` · ${note}` : ""}</p>
      <h1 className="display mt-2 text-4xl sm:text-5xl">{label}</h1>
      <p className="mt-3 text-muted">
        Alle Aufgaben einzeln: Thema, Kapitel und ob du sie schon bearbeitet hast – gezielt auswählen und üben, wie bei den
        Klausuraufgaben.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        {available.length > 1 && (
          <div role="tablist" className="flex flex-1 rounded-full border border-line bg-surface p-1 sm:flex-none">
            {available.map((s) => {
              const Icon = s === "quiz" ? MessageCircleQuestion : NotebookPen;
              return (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={set === s}
                  onClick={() => router.replace(`${pathname}?set=${s}`, { scroll: false })}
                  className={cn(
                    "inline-flex h-9 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-semibold transition sm:flex-none sm:px-4",
                    set === s ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-2",
                  )}
                >
                  <Icon className="size-4 max-sm:hidden" /> {s === "quiz" ? subject.quizLabel : subject.tutorialLabel}
                </button>
              );
            })}
          </div>
        )}
        <ButtonLink href={allHref} variant="secondary" className="max-sm:w-full">
          <Play className="size-4" /> {inChapter ? "Kapitel der Reihe nach üben" : "Alle der Reihe nach üben"}
        </ButtonLink>
      </div>

      <div className="mt-6">
        <TaskBrowser
          key={set}
          subject={subject}
          groups={groups}
          query={`set=${set}`}
          showPoints={false}
          practiceHref={(ids, chapter, type) =>
            `${base}/practice?mode=pick&from=${set}&q=${ids.join(",")}${chapter === "all" ? "" : `&lecture=${chapter}`}${type === "all" ? "" : `&type=${type}`}`
          }
        />
      </div>
    </div>
  );
}
