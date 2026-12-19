"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { PAYWALL } from "@/config";
import { getIdToken, useAuth } from "./auth";
import catalog from "../../content/catalog.json";
import { accessGet, cloudConfigured, type Grant } from "./cloud";

/**
 * Zugang hinter der Paywall. Ohne freigeschalteten Zugang ist je Fach nur das erste Kapitel offen.
 * Ob ein Konto Zugang hat, steht in access/{uid}; der letzte bekannte Stand bleibt auf dem Gerät (offline nutzbar).
 * Gekauft wird je Semester (PAYWALL.price): Der Eintrag nennt dann die Semester („escp/s1“). Einträge ohne Semester
 * (Konten von vor der Paywall) gelten für alles.
 */

/** Schlüssel eines Semesters in access/{uid}.semesters, z. B. „escp/s1“. */
export function semesterKey(school: string, semester: string): string {
  return `${school}/${semester}`;
}

export type SemesterOffer = { key: string; school: string; semester: string; label: string };

function offers(): SemesterOffer[] {
  return catalog.flatMap((school) =>
    school.semesters.map((s) => ({ key: semesterKey(school.id, s.id), school: school.id, semester: s.id, label: `${school.name} · ${s.name}` })),
  );
}

/** Alle Semester, in denen ein Fach vorkommt (meist eins), mit Namen für die Paywall. */
export function semestersOf(subjectId: string): SemesterOffer[] {
  const of = new Set(catalog.flatMap((school) => school.semesters.filter((s) => s.subjects.includes(subjectId)).map((s) => semesterKey(school.id, s.id))));
  return offers().filter((o) => of.has(o.key));
}

/** Ein Semester zum Kaufen, z. B. das gewählte; undefined, wenn es das nicht (mehr) gibt. */
export function semesterOffer(school: string, semester: string): SemesterOffer | undefined {
  return offers().find((o) => o.key === semesterKey(school, semester));
}

type AccessState = {
  /** Konto, für das der Stand gilt */
  uid: string | null;
  grant: Grant | null;
  status: "idle" | "loading" | "error";
  /** Vorschau der Paywall nur auf diesem Gerät */
  preview: boolean;
};

const EMPTY = { uid: null, grant: null, status: "idle" as const };

export const useAccess = create<AccessState>()(
  persist((): AccessState => ({ ...EMPTY, preview: false }), {
    name: "lernwerk-access",
    storage: createJSONStorage(() => localStorage),
    partialize: (s) => ({ uid: s.uid, grant: s.grant, preview: s.preview }) as AccessState,
    skipHydration: true,
  }),
);

export function clearAccess() {
  useAccess.setState(EMPTY);
}

export function grantValid(grant: Grant | null, now: number): boolean {
  return !!grant && (grant.until === null || grant.until > now);
}

/** Deckt der Zugang eines der Semester ab? Einträge ohne Semesterliste gelten für alles. */
export function grantCovers(grant: Grant, keys: string[] | undefined): boolean {
  if (!grant.semesters) return true;
  return !!keys && keys.some((k) => grant.semesters!.includes(k));
}

export type Access = "full" | "free" | "loading" | "error";

/**
 * Was das angemeldete Konto gerade darf. Bei ausgeschalteter Paywall immer alles.
 * keys: Semester, um die es geht (das des Fachs oder das gewählte); ohne Angabe zählt nur ein Zugang für alles.
 */
export function accessOf(s: AccessState, myUid: string | undefined, now: number, keys?: string[]): Access {
  if (!PAYWALL.enabled && !s.preview) return "full";
  if (s.uid && s.uid === myUid) return grantValid(s.grant, now) && grantCovers(s.grant!, keys) ? "full" : "free";
  return s.status === "error" ? "error" : "loading";
}

export async function loadAccess(): Promise<void> {
  const uid = useAuth.getState().session?.uid;
  const { preview } = useAccess.getState();
  if (!uid || !cloudConfigured() || (!PAYWALL.enabled && !preview)) return;
  useAccess.setState({ status: "loading" });
  try {
    const grant = await accessGet(uid, await getIdToken());
    if (useAuth.getState().session?.uid === uid) useAccess.setState({ uid, grant, status: "idle" });
  } catch {
    useAccess.setState({ status: "error" });
  }
}

/**
 * Übungsmodi, die sich an das Kapitel im Link halten („smart“, „due“ usw. ebenso; „pick“ wählt Fragen frei aus).
 * Klausuraufgaben („papers“) gehören zum vollen Zugang, auch im ersten Kapitel.
 */
const FREE_MODES = new Set(["lecture", "new", "wrong", "marked", "others", "checkup", "mc", "quiz", "tutorial"]);

/** Führt dieser Link innerhalb eines Fachs ohne Zugang zur Paywall? href wie in der App, ohne Basispfad. */
export function isLockedHref(href: string, firstLecture: string): boolean {
  const url = new URL(href, "https://app.invalid");
  const path = url.pathname.split("/").filter(Boolean).slice(2);
  return !isFreePage(path, url.searchParams, firstLecture, (id) => id !== "");
}

/**
 * Ist eine Seite eines Fachs ohne Zugang offen? Frei sind die Fachübersicht und alles, was sich nur auf das erste
 * Kapitel bezieht. path = Teile hinter /s/<fach>, z. B. ["c", "l1"]. hasRecord: gibt es diese geschriebene Klausur schon?
 */
export function isFreePage(
  path: string[],
  params: { get(k: string): string | null },
  firstLecture: string,
  hasRecord: (examId: string) => boolean,
): boolean {
  const [page, chapter] = path;
  switch (page) {
    case undefined:
      return true;
    case "c":
      return chapter === firstLecture;
    case "practice":
      return params.get("lecture") === firstLecture && FREE_MODES.has(params.get("mode") ?? "") && !params.get("q");
    case "cards":
      return params.get("lecture") === firstLecture;
    case "exam":
      return params.get("chapter") === firstLecture || hasRecord(params.get("review") ?? "");
    default:
      return false;
  }
}
