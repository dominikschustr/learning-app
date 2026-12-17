"use client";

import { create } from "zustand";
import { APP_NAME } from "@/config";
import { getIdToken, useAuth } from "./auth";
import {
  cloudConfigured,
  inviteAccept,
  inviteDelete,
  inviteList,
  invitePut,
  leagueCreate,
  leagueDelete,
  leagueList,
  leagueRemoveMember,
  leagueRename,
  type InviteDoc,
  type LeagueDoc,
} from "./cloud";
import { randomId } from "./utils";

/**
 * Ligen: In der Uni-Liga sind alle Konten (users/{uid}). Private Ligen (leagues/{id}) sieht nur, wer Mitglied ist.
 * Hinein kommt man nur über eine Einladung an die eigene E-Mail-Adresse (invites/{liga}_{adresse}).
 * Die Einladung steht in der App, sobald sich die Person mit dieser Adresse anmeldet – E-Mails verschickt die App nicht.
 */

export const LEAGUE_NAME_MAX = 30;
export const LEAGUE_MEMBERS_MAX = 50;

type State = {
  leagues: LeagueDoc[];
  /** Einladungen an mich */
  invites: InviteDoc[];
  /** offene Einladungen, die ich verschickt habe */
  sent: InviteDoc[];
  status: "idle" | "loading" | "error";
  error: string | null;
  loadedAt: number | null;
};

const EMPTY: State = { leagues: [], invites: [], sent: [], status: "idle", error: null, loadedAt: null };

export const useLeagues = create<State>(() => EMPTY);

export function clearLeagues() {
  useLeagues.setState(EMPTY);
}

/** E-Mail-Adresse so, wie Firebase sie im Konto führt (ohne Leerzeichen, klein); null = keine gültige Adresse. */
export function normalizeEmail(input: string): string | null {
  const email = input.trim().toLowerCase();
  return email.length <= 120 && /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email) ? email : null;
}

/** Adressen aus einem Eingabefeld: getrennt durch Komma, Semikolon, Leerzeichen oder Zeilenumbruch. */
export function parseEmails(input: string): { emails: string[]; invalid: string[] } {
  const emails = new Set<string>();
  const invalid: string[] = [];
  for (const part of input.split(/[\s,;]+/).filter(Boolean)) {
    const email = normalizeEmail(part);
    if (email) emails.add(email);
    else invalid.push(part);
  }
  return { emails: [...emails], invalid };
}

export function cleanLeagueName(name: string): string {
  return name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, LEAGUE_NAME_MAX);
}

/** Vorbereitete E-Mail mit dem Link zur App – verschickt wird sie aus dem eigenen Mailprogramm. */
export function inviteMailto(emails: string[], league: string, appUrl: string): string {
  const subject = `Einladung in die Liga „${league}“ bei ${APP_NAME}`;
  const body = `Hi,\n\nich habe dich in meine private Liga „${league}“ bei ${APP_NAME} eingeladen.\n\nMelde dich mit genau dieser E-Mail-Adresse an, dann findest du die Einladung unter „Rangliste“:\n${appUrl}\n`;
  return `mailto:${emails.map(encodeURIComponent).join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function me() {
  const session = useAuth.getState().session;
  if (!session) throw new Error("Bitte melde dich an.");
  return { uid: session.uid, name: session.name, email: normalizeEmail(session.email) ?? session.email };
}

export async function loadLeagues(): Promise<void> {
  if (!useAuth.getState().session || !cloudConfigured()) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  useLeagues.setState({ status: "loading" });
  try {
    const { uid, email } = me();
    const token = await getIdToken();
    const [leagues, invites, sent] = await Promise.all([
      leagueList(token, uid),
      inviteList(token, "email", email),
      inviteList(token, "owner", uid),
    ]);
    if (useAuth.getState().session?.uid !== uid) return; // inzwischen abgemeldet
    useLeagues.setState({
      leagues: leagues.sort((a, b) => a.name.localeCompare(b.name, "de")),
      invites,
      sent,
      status: "idle",
      error: null,
      loadedAt: Date.now(),
    });
  } catch (e) {
    useLeagues.setState({ status: "error", error: (e as Error).message });
  }
}

/** Neue private Liga; gibt ihre id zurück. */
export async function createLeague(name: string): Promise<string> {
  const n = cleanLeagueName(name);
  if (!n) throw new Error("Gib der Liga einen Namen.");
  const id = randomId(16);
  await leagueCreate(await getIdToken(), id, n, me().uid);
  await loadLeagues();
  return id;
}

/** Lädt Adressen ein; schon eingeladene und die eigene werden übersprungen. Gibt die neu eingeladenen zurück. */
export async function inviteToLeague(league: LeagueDoc, emails: string[]): Promise<string[]> {
  const { uid, name, email: own } = me();
  const open = new Set(useLeagues.getState().sent.filter((i) => i.league === league.id).map((i) => i.email));
  const fresh = emails.filter((e) => e !== own && !open.has(e));
  if (league.members.length + open.size + fresh.length > LEAGUE_MEMBERS_MAX) {
    throw new Error(`Eine Liga hat höchstens ${LEAGUE_MEMBERS_MAX} Mitglieder.`);
  }
  const token = await getIdToken();
  try {
    for (const email of fresh) {
      await invitePut(token, { league: league.id, leagueName: league.name, owner: uid, from: name, email });
    }
  } finally {
    if (fresh.length) await loadLeagues();
  }
  return fresh;
}

export async function acceptInvite(invite: InviteDoc): Promise<void> {
  await inviteAccept(await getIdToken(), invite, me().uid);
  await loadLeagues();
}

/** Einladung ablehnen (eingeladene Person) oder zurückziehen (Gründer:in). */
export async function dropInvite(invite: InviteDoc): Promise<void> {
  await inviteDelete(await getIdToken(), invite.league, invite.email);
  await loadLeagues();
}

export async function renameLeague(id: string, name: string): Promise<void> {
  const n = cleanLeagueName(name);
  if (!n) throw new Error("Gib der Liga einen Namen.");
  await leagueRename(await getIdToken(), id, n);
  await loadLeagues();
}

/** Mitglied entfernen (Gründer:in) oder selbst austreten. */
export async function removeFromLeague(id: string, uid: string): Promise<void> {
  await leagueRemoveMember(await getIdToken(), id, uid);
  await loadLeagues();
}

export async function deleteLeague(id: string): Promise<void> {
  const token = await getIdToken();
  // erst die offenen Einladungen: ohne Liga ließen sie sich nicht mehr annehmen
  for (const i of await inviteList(token, "owner", me().uid)) if (i.league === id) await inviteDelete(token, id, i.email);
  await leagueDelete(token, id);
  await loadLeagues();
}

/** Vor dem Löschen des Kontos: eigene Ligen auflösen, aus anderen austreten, Einladungen entfernen. */
export async function leaveAllLeagues(token: string, uid: string, email: string): Promise<void> {
  const mail = normalizeEmail(email) ?? email;
  const invites = [...(await inviteList(token, "owner", uid)), ...(await inviteList(token, "email", mail))];
  for (const i of invites) await inviteDelete(token, i.league, i.email);
  for (const l of await leagueList(token, uid)) {
    if (l.owner === uid) await leagueDelete(token, l.id);
    else await leagueRemoveMember(token, l.id, uid);
  }
}
