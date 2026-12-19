"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { PAYWALL } from "@/config";
import { useApp, useHydrated } from "@/lib/store";
import { cn, tint } from "@/lib/utils";
import { AuthScreen } from "../AuthScreen";
import { Icon } from "../Icon";
import { Skeleton } from "../ui";
import { SiteHeader } from "./SiteChrome";
import { schoolLabel, semesterFigures, startHref, type SiteData } from "./data";

/**
 * Einstieg von der Website: Hochschule wählen, dann Semester, dann Konto anlegen. Die Schritte stehen im Link
 * (?school=…&semester=…), damit „Zurück“ im Browser funktioniert. inApp: schon angemeldet, die Wahl wird übernommen.
 */
export function StartFlow(props: SiteData & { inApp?: boolean }) {
  return (
    <Suspense fallback={<Skeleton className="m-6 h-96" />}>
      <Steps {...props} />
    </Suspense>
  );
}

function Steps({ schools, subjects, inApp }: SiteData & { inApp?: boolean }) {
  const params = useSearchParams();
  const school = schools.find((s) => s.id === params.get("school"));
  const semester = school?.semesters.find((s) => s.id === params.get("semester"));

  if (school && semester) {
    if (inApp) return <Apply school={school.id} semester={semester.id} />;
    return (
      <AuthScreen
        initialMode="register"
        context={
          <div className="rounded-lg border border-line p-4">
            <p className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">
                {school.name} · {semester.name}
              </span>
              <Link href={startHref(school.id)} className="text-sm font-medium text-accent hover:underline">
                Change
              </Link>
            </p>
            <p className="mt-1 text-sm text-muted">
              The first chapter of every subject is free. Unlock the whole semester for €{PAYWALL.price} whenever you’re ready.
            </p>
          </div>
        }
      />
    );
  }

  const body = (
    <div className="mx-auto w-full max-w-4xl">
      {school ? (
        <>
          <Link href={startHref()} className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
            <ArrowLeft className="size-4" /> All schools
          </Link>
          <p className="eyebrow mt-6">Step 2 of 3 · {schoolLabel(school)}</p>
          {school.semesters.length === 0 ? (
            <div className="mt-2 max-w-xl">
              <h1 className="display text-3xl sm:text-5xl">Coming soon</h1>
              <p className="mt-3 text-ink-2">We’re preparing the courses for {schoolLabel(school)}. Until then you can try the courses of the other schools for free.</p>
            </div>
          ) : (
            <>
              <h1 className="display mt-2 text-3xl sm:text-5xl">
                Which <span className="marker">semester</span> are you in?
              </h1>
              <p className="mt-3 max-w-xl text-ink-2">You’ll see the subjects of that semester. You can switch at any time.</p>
              <ul className="mt-8 grid gap-4 sm:grid-cols-2">
                {school.semesters.map((sem) => {
                  const f = semesterFigures(sem, subjects);
                  return (
                    <li key={sem.id}>
                      <Link href={startHref(school.id, sem.id)} className="card group flex h-full flex-col p-5 sm:p-6">
                        <span className="flex items-center justify-between gap-3 border-b border-line pb-4">
                          <span>
                            <span className="display block text-2xl">{sem.name}</span>
                            <span className="text-sm text-muted tabular-nums">
                              {f.chapters} chapters · {f.exams} exams
                            </span>
                          </span>
                          <ArrowRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink" />
                        </span>
                        <span className="mt-4 grid gap-3">
                          {sem.subjects.map((id) => {
                            const s = subjects.find((x) => x.id === id);
                            if (!s) return null;
                            return (
                              <span key={id} className="flex items-center gap-3">
                                <Icon name={s.icon} className="size-5 shrink-0" strokeWidth={1.75} style={{ color: tint(s.color) }} />
                                {s.name}
                              </span>
                            );
                          })}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </>
      ) : (
        <>
          <p className="eyebrow">Step 1 of 3</p>
          <h1 className="display mt-2 text-3xl sm:text-5xl">
            Where do you <span className="marker">study</span>?
          </h1>
          <p className="mt-3 max-w-xl text-ink-2">Choose your school, then your semester. The first chapter of every subject is free.</p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {schools.map((s) => {
              const soon = s.semesters.length === 0;
              return (
                <li key={s.id}>
                  <Link
                    href={startHref(s.id)}
                    className={cn("card group flex h-full items-center justify-between gap-4 p-5 sm:p-6", soon && "opacity-70")}
                  >
                    <span>
                      <span className="display block text-xl">{schoolLabel(s)}</span>
                      <span className="mt-1 block text-sm text-muted">
                        {soon ? "Coming soon" : [s.programme, s.semesters.map((x) => x.name).join(", ")].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <ArrowRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-ink" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );

  if (inApp) return body;
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="safe-x flex-1 py-10 sm:py-16">{body}</main>
    </div>
  );
}

/** Angemeldet: gewähltes Semester übernehmen und zur Übersicht. */
function Apply({ school, semester }: { school: string; semester: string }) {
  const hydrated = useHydrated();
  const setCourse = useApp((s) => s.setCourse);
  const router = useRouter();
  useEffect(() => {
    if (!hydrated) return;
    setCourse(school, semester);
    router.replace("/");
  }, [hydrated, school, semester, setCourse, router]);
  return <Skeleton className="h-96" />;
}
