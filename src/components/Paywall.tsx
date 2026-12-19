"use client";

import { ArrowLeft, ArrowRight, Check, RefreshCw } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useSyncExternalStore } from "react";
import { PAYWALL } from "@/config";
import { accessOf, isFreePage, loadAccess, semesterKey, semesterOffer, semestersOf, useAccess, type Access, type SemesterOffer } from "@/lib/access";
import { useAuth } from "@/lib/auth";
import { useApp, useHydrated } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { Button, ButtonLink, Skeleton } from "./ui";

const subscribeHydration = (cb: () => void) => useAccess.persist.onFinishHydration(cb);

/**
 * Was das angemeldete Konto darf; "loading", solange der gemerkte Stand noch nicht geladen ist.
 * Mit subjectId zählt das Semester dieses Fachs, sonst das gewählte Semester.
 */
export function useAccessState(subjectId?: string): Access {
  const hydrated = useSyncExternalStore(subscribeHydration, () => useAccess.persist.hasHydrated(), () => false);
  const uid = useAuth((s) => s.session?.uid);
  const access = useAccess();
  const course = useApp((s) => s.course);
  const now = useNow();
  const keys = subjectId ? semestersOf(subjectId).map((o) => o.key) : course ? [semesterKey(course.school, course.semester)] : undefined;
  return hydrated ? accessOf(access, uid, now, keys) : "loading";
}

/** Zeigt gesperrte Seiten eines Fachs nur mit Zugang; sonst kommt der Hinweis auf den vollen Zugang. */
export function AccessGate({
  subjectId,
  subjectName,
  firstLecture,
  children,
}: {
  subjectId: string;
  subjectName: string;
  firstLecture: string;
  children: React.ReactNode;
}) {
  const access = useAccessState(subjectId);
  if (access === "full") return children;
  if (access === "loading") return <Skeleton className="h-96" />;
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <FreePages subjectId={subjectId} subjectName={subjectName} firstLecture={firstLecture} access={access}>
        {children}
      </FreePages>
    </Suspense>
  );
}

function FreePages({
  subjectId,
  subjectName,
  firstLecture,
  access,
  children,
}: {
  subjectId: string;
  subjectName: string;
  firstLecture: string;
  access: Access;
  children: React.ReactNode;
}) {
  const path = usePathname().split("/").filter(Boolean).slice(2);
  const params = useSearchParams();
  const hydrated = useHydrated();
  const exams = useApp((s) => s.exams);
  if (!hydrated) return <Skeleton className="h-96" />;
  if (isFreePage(path, params, firstLecture, (id) => exams.some((e) => e.id === id))) return children;
  if (access === "error") {
    return (
      <div className="card mx-auto max-w-md p-8 text-center">
        <p className="font-semibold">We couldn’t check your access just now</p>
        <p className="mt-1 text-sm text-muted">Check your internet connection and try again.</p>
        <Button className="mt-5" onClick={() => void loadAccess()}>
          <RefreshCw className="size-4" /> Try again
        </Button>
      </div>
    );
  }
  return <PaywallScreen subject={{ id: subjectId, name: subjectName, href: `/s/${subjectId}`, free: `/s/${subjectId}/c/${firstLecture}` }} />;
}

function included(label: string) {
  return [
    `Every chapter of every subject in ${label}`,
    "Past exams and mock exams with worked solutions",
    "The original exam papers as PDF downloads",
    "All practice questions and flashcards, with mistake analysis and reviews",
  ];
}

/** Link zur Bezahlseite; der Zahlungsanbieter meldet Konto und Semester über client_reference_id zurück. */
export function checkoutHref(uid: string, offer: SemesterOffer): string | null {
  if (!PAYWALL.checkoutUrl) return null;
  const url = new URL(PAYWALL.checkoutUrl);
  url.searchParams.set("client_reference_id", `${uid}__${offer.school}-${offer.semester}`);
  return url.toString();
}

export function PaywallScreen({ subject }: { subject?: { id: string; name: string; href: string; free: string } }) {
  const uid = useAuth((s) => s.session?.uid);
  const course = useApp((s) => s.course);
  const mine = course ? semesterOffer(course.school, course.semester) : undefined;
  const choices = subject ? semestersOf(subject.id) : [];
  // Das gewählte Semester zuerst, wenn das Fach dazugehört
  const offer = choices.find((o) => o.key === mine?.key) ?? choices[0] ?? mine;
  const label = offer?.label ?? "your semester";
  const href = uid && offer ? checkoutHref(uid, offer) : null;
  return (
    <div className="mx-auto max-w-lg">
      <Link href={subject?.href ?? "/"} className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> {subject?.name ?? "Overview"}
      </Link>
      <section className="card mt-5 p-6 sm:p-8">
        <p className="eyebrow">{label}</p>
        <h1 className="display mt-1 text-3xl sm:text-4xl">Unlock the whole semester</h1>
        <p className="mt-2 text-ink-2">The first chapter of every subject is free. Past exams and everything else come with the semester.</p>
        <p className="mt-6 flex items-baseline gap-2">
          <span className="display text-4xl tabular-nums">€{PAYWALL.price}</span>
          <span className="text-sm text-muted">one-off payment, no subscription</span>
        </p>
        <ul className="mt-6 grid gap-3">
          {included(label).map((t) => (
            <li key={t} className="flex items-start gap-2.5">
              <Check className="mt-1 size-4 shrink-0 text-good" strokeWidth={3} /> {t}
            </li>
          ))}
        </ul>
        <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {href ? (
            <a href={href} className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-ink px-5 text-sm font-semibold text-bg transition hover:opacity-90">
              Unlock for €{PAYWALL.price} <ArrowRight className="size-4" />
            </a>
          ) : (
            <Button disabled>Unlock for €{PAYWALL.price}</Button>
          )}
          {subject && (
            <ButtonLink variant="secondary" href={subject.free}>
              Open the free chapter <ArrowRight className="size-4" />
            </ButtonLink>
          )}
        </div>
        {!href && <p className="mt-3 text-sm text-muted">Buying isn’t possible yet.</p>}
      </section>
    </div>
  );
}

/** Lädt den Zugang des Kontos und schaltet über /settings/?paywall=on|off die Vorschau auf diesem Gerät. */
export function useAccessSync(ready: boolean) {
  const uid = useAuth((s) => s.session?.uid);
  useEffect(() => {
    if (!ready || !uid) return;
    const wish = window.location.pathname.includes("/settings") ? new URLSearchParams(window.location.search).get("paywall") : null;
    if (wish === "on" || wish === "off") useAccess.setState({ preview: wish === "on" });
    void loadAccess();
  }, [ready, uid]);
}
