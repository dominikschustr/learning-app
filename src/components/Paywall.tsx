"use client";

import { ArrowLeft, ArrowRight, Check, LockKeyhole, RefreshCw } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useSyncExternalStore } from "react";
import { accessOf, isFreePage, loadAccess, useAccess, type Access } from "@/lib/access";
import { useAuth } from "@/lib/auth";
import { useApp, useHydrated } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { Button, ButtonLink, Skeleton } from "./ui";

const subscribeHydration = (cb: () => void) => useAccess.persist.onFinishHydration(cb);

/** Was das angemeldete Konto darf; "loading", solange der gemerkte Stand noch nicht geladen ist. */
export function useAccessState(): Access {
  const hydrated = useSyncExternalStore(subscribeHydration, () => useAccess.persist.hasHydrated(), () => false);
  const uid = useAuth((s) => s.session?.uid);
  const access = useAccess();
  const now = useNow();
  return hydrated ? accessOf(access, uid, now) : "loading";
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
  const access = useAccessState();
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
        <p className="font-semibold">Dein Zugang ließ sich gerade nicht prüfen</p>
        <p className="mt-1 text-sm text-muted">Prüfe deine Internetverbindung und versuche es noch einmal.</p>
        <Button className="mt-5" onClick={() => void loadAccess()}>
          <RefreshCw className="size-4" /> Erneut versuchen
        </Button>
      </div>
    );
  }
  return <PaywallScreen subject={{ name: subjectName, href: `/s/${subjectId}`, free: `/s/${subjectId}/c/${firstLecture}` }} />;
}

const INCLUDED = [
  "Alle Kapitel in allen Fächern",
  "Probeklausuren mit ausführlichen Lösungen",
  "Alle Übungsaufgaben und Karteikarten",
  "Fehleranalyse und Wiederholung nach Plan",
];

export function PaywallScreen({ subject }: { subject?: { name: string; href: string; free: string } }) {
  return (
    <div className="mx-auto max-w-lg">
      <Link href={subject?.href ?? "/"} className="inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> {subject?.name ?? "Übersicht"}
      </Link>
      <section className="card mt-5 p-6 sm:p-8">
        <span className="grid size-12 place-items-center rounded-2xl bg-accent/10 text-accent">
          <LockKeyhole className="size-6" />
        </span>
        <h1 className="display mt-5 text-3xl sm:text-4xl">Voller Zugang</h1>
        <p className="mt-2 text-ink-2">Das erste Kapitel jedes Fachs ist kostenlos. Für alles andere brauchst du den vollen Zugang.</p>
        <ul className="mt-6 grid gap-3">
          {INCLUDED.map((t) => (
            <li key={t} className="flex items-start gap-2.5">
              <Check className="mt-1 size-4 shrink-0 text-good" strokeWidth={3} /> {t}
            </li>
          ))}
        </ul>
        {/* Hier kommt der Kauf hin, sobald ein Bezahlsystem angebunden ist */}
        <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button disabled>Zugang kaufen</Button>
          {subject && (
            <ButtonLink variant="secondary" href={subject.free}>
              Kostenloses Kapitel öffnen <ArrowRight className="size-4" />
            </ButtonLink>
          )}
        </div>
        <p className="mt-3 text-sm text-muted">Der Kauf ist noch nicht möglich.</p>
      </section>
    </div>
  );
}

/** Lädt den Zugang des Kontos und schaltet über /settings/?paywall=an|aus die Vorschau auf diesem Gerät. */
export function useAccessSync(ready: boolean) {
  const uid = useAuth((s) => s.session?.uid);
  useEffect(() => {
    if (!ready || !uid) return;
    const wish = window.location.pathname.includes("/settings") ? new URLSearchParams(window.location.search).get("paywall") : null;
    if (wish === "an" || wish === "aus") useAccess.setState({ preview: wish === "an" });
    void loadAccess();
  }, [ready, uid]);
}
