"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { PAYWALL } from "@/config";
import { getIdToken, useAuth } from "./auth";
import { accessGet, cloudConfigured } from "./cloud";

/**
 * Zugang hinter der Paywall. Ohne freigeschalteten Zugang ist je Fach nur das erste Kapitel offen.
 * Ob ein Konto Zugang hat, steht in access/{uid}; der letzte bekannte Stand bleibt auf dem Gerät (offline nutzbar).
 */

type AccessState = {
  /** Konto, für das der Stand gilt */
  uid: string | null;
  grant: { until: number | null } | null;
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

export function grantValid(grant: { until: number | null } | null, now: number): boolean {
  return !!grant && (grant.until === null || grant.until > now);
}

export type Access = "full" | "free" | "loading" | "error";

/** Was das angemeldete Konto gerade darf. Bei ausgeschalteter Paywall immer alles. */
export function accessOf(s: AccessState, myUid: string | undefined, now: number): Access {
  if (!PAYWALL.enabled && !s.preview) return "full";
  if (s.uid && s.uid === myUid) return grantValid(s.grant, now) ? "full" : "free";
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

/** Übungsmodi, die sich an das Kapitel im Link halten („smart“, „due“ usw. ebenso; „pick“ wählt Fragen frei aus). */
const FREE_MODES = new Set(["lecture", "new", "wrong", "marked", "others", "checkup", "mc", "quiz", "tutorial", "papers"]);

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
