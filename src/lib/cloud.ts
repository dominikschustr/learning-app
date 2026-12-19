import { FIREBASE } from "@/config";
import type { Entry, Stats } from "./ranking";

/**
 * Zugriff auf Firestore über die REST-API direkt aus dem Browser (kein eigener Server nötig).
 * Jede Anfrage trägt das ID-Token des angemeldeten Kontos; was erlaubt ist, regelt firestore.rules:
 * - progress/{uid}: Lernstand als JSON mit Versionsnummer – nur das eigene Konto darf lesen und schreiben.
 * - users/{uid}: Name und Stand für die Rangliste – alle Angemeldeten dürfen lesen, nur das eigene Konto schreiben.
 * - highlights/{uid}: Fragen, die ein Konto für seine Lerngruppe markiert hat – alle Angemeldeten lesen, nur das eigene Konto schreibt.
 * - leagues/{id}: private Ligen (Name, Gründer:in, Mitglieder) – nur Mitglieder lesen.
 * - invites/{liga}_{adresse}: Einladung in eine private Liga – lesen nur Gründer:in und eingeladenes Konto.
 * - access/{uid}: freigeschalteter Zugang (Paywall) – nur das eigene Konto liest, schreiben kann kein Konto.
 * - originals/{sha256}: Stücke der Original-Klausuren (PDF) – alle Angemeldeten lesen, hochladen lassen sich nur die bekannten Dateien.
 */

const env = (k: string) => (typeof process !== "undefined" ? process.env[k] : undefined);

export function firebaseSettings() {
  const projectId = env("NEXT_PUBLIC_FIREBASE_PROJECT_ID") || FIREBASE.projectId;
  const apiKey = env("NEXT_PUBLIC_FIREBASE_API_KEY") || FIREBASE.apiKey;
  // für Tests gegen die lokalen Emulatoren, z. B. "127.0.0.1:8080" und "127.0.0.1:9099"
  const emulator = env("NEXT_PUBLIC_FIRESTORE_EMULATOR");
  const authEmulator = env("NEXT_PUBLIC_AUTH_EMULATOR");
  const host = emulator ? `http://${emulator}` : "https://firestore.googleapis.com";
  return { projectId, apiKey, emulator, authEmulator, root: `projects/${projectId}/databases/(default)/documents`, host };
}

export function cloudConfigured(): boolean {
  const s = firebaseSettings();
  return !!s.projectId && (!!s.apiKey || !!s.emulator);
}

export class CloudError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function call(token: string, method: string, path: string, query: Record<string, string> = {}, body?: unknown) {
  if (!cloudConfigured()) throw new CloudError("The app isn’t connected to Firebase yet.", 503);
  const s = firebaseSettings();
  const params = new URLSearchParams(query);
  if (s.apiKey && !s.emulator) params.set("key", s.apiKey);
  const qs = params.toString();
  return fetch(`${s.host}/v1/${path}${qs ? `?${qs}` : ""}`, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    keepalive: method !== "GET" && JSON.stringify(body ?? "").length < 60_000,
  });
}

async function fail(res: Response, what: string): Promise<never> {
  const msg =
    res.status === 401
      ? "Your session has expired. Please sign in again."
      : res.status === 403
        ? "Access denied. Have the Firestore rules been published?"
        : `${what} failed (${res.status})`;
  throw new CloudError(msg, res.status);
}

const doc = (path: string) => `${firebaseSettings().root}/${path}`;

// ---------- Lernstand ----------

export type Remote<T> = { data: T | null; etag: string | null };

type ProgressFields = { d?: { stringValue?: string }; v?: { integerValue?: string } };

export async function progressGet<T>(uid: string, token: string): Promise<Remote<T>> {
  const res = await call(token, "GET", doc(`progress/${uid}`));
  if (res.status === 404) return { data: null, etag: null };
  if (!res.ok) return fail(res, "Loading");
  const json = (await res.json()) as { fields?: ProgressFields };
  const d = json.fields?.d?.stringValue;
  return { data: d ? (JSON.parse(d) as T) : null, etag: json.fields?.v?.integerValue ?? null };
}

/**
 * Schreibt die nächste Version (etag = gelesene Versionsnummer, null = es gibt noch keinen Stand).
 * Die Regeln lassen nur Version + 1 zu; hat ein anderes Gerät inzwischen geschrieben, wird abgelehnt.
 * null = Konflikt (neu laden und zusammenführen).
 */
export async function progressPut(uid: string, token: string, data: unknown, etag: string | null): Promise<string | null> {
  const json = JSON.stringify(data);
  if (json.length > 900_000) throw new CloudError("Your progress is too large to sync.", 413);
  const v = (etag ? Number(etag) : 0) + 1;
  const res = await call(token, "PATCH", doc(`progress/${uid}`), {}, {
    fields: { d: { stringValue: json }, v: { integerValue: String(v) } },
  });
  if (res.ok) return String(v);
  if (res.status === 403) {
    // abgelehnt: entweder war ein anderes Gerät schneller (Version passt nicht mehr) oder die Regeln fehlen
    const now = await progressGet(uid, token).catch(() => null);
    if (now && now.etag !== etag) return null;
  }
  return fail(res, "Saving");
}

export async function progressDelete(uid: string, token: string): Promise<void> {
  const res = await call(token, "DELETE", doc(`progress/${uid}`));
  if (!res.ok && res.status !== 404) await fail(res, "Deleting");
}

// ---------- Rangliste ----------

type Value = { stringValue?: string; integerValue?: string; nullValue?: null; timestampValue?: string };

function fromFields(id: string, f: Record<string, Value>): Entry | null {
  const str = (k: string) => f[k]?.stringValue;
  const int = (k: string) => Number(f[k]?.integerValue ?? NaN);
  const e: Entry = {
    id,
    name: str("name") ?? "",
    xp: int("xp"),
    today: int("today"),
    day: str("day") ?? "",
    goal: int("goal"),
    streak: int("streak"),
    streakDay: str("streakDay") ?? null,
    weekXp: f.weekXp ? int("weekXp") : 0,
    week: str("week") ?? null,
    lastWeekXp: f.lastWeekXp ? int("lastWeekXp") : 0,
    wins: f.wins ? int("wins") || 0 : 0,
    focusUntil: f.focusUntil ? int("focusUntil") || 0 : 0,
    at: Date.parse(f.at?.timestampValue ?? "") || 0,
  };
  return e.name && [e.xp, e.today, e.goal, e.streak].every(Number.isFinite) ? e : null;
}

/** Alle Konten mit ihrem Stand. */
export async function userList(token: string): Promise<Entry[]> {
  const out: Entry[] = [];
  let pageToken = "";
  do {
    const res = await call(token, "GET", doc("users"), { pageSize: "300", ...(pageToken ? { pageToken } : {}) });
    if (!res.ok) return fail(res, "Loading");
    const json = (await res.json()) as { documents?: { name: string; fields: Record<string, Value> }[]; nextPageToken?: string };
    for (const d of json.documents ?? []) {
      const e = fromFields(d.name.split("/").pop()!, d.fields ?? {});
      if (e) out.push(e);
    }
    pageToken = json.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

/** Eigenen Eintrag (Name + Stand) schreiben. */
/**
 * legacy: ohne Wochenfelder melden – für Firestore-Regeln, die sie noch nicht kennen; "lastWeek": nur ohne
 * `lastWeekXp` (Regeln mit Wochenliga, aber noch ohne Vorwoche); "extras": ohne `wins`/`focusUntil`.
 */
export async function userPut(uid: string, token: string, stats: Stats, legacy: boolean | "lastWeek" | "extras" = false): Promise<void> {
  const res = await call(token, "POST", `${firebaseSettings().root}:commit`, {}, {
    writes: [
      {
        update: {
          name: doc(`users/${uid}`),
          fields: {
            name: { stringValue: stats.name },
            xp: { integerValue: String(stats.xp) },
            today: { integerValue: String(stats.today) },
            day: { stringValue: stats.day },
            goal: { integerValue: String(stats.goal) },
            streak: { integerValue: String(stats.streak) },
            streakDay: stats.streakDay ? { stringValue: stats.streakDay } : { nullValue: null },
            ...(legacy === true
              ? {}
              : {
                  weekXp: { integerValue: String(stats.weekXp) },
                  week: stats.week ? { stringValue: stats.week } : { nullValue: null },
                }),
            ...(legacy && legacy !== "extras" ? {} : { lastWeekXp: { integerValue: String(stats.lastWeekXp) } }),
            ...(legacy
              ? {}
              : { wins: { integerValue: String(stats.wins) }, focusUntil: { integerValue: String(stats.focusUntil) } }),
          },
        },
        updateTransforms: [{ fieldPath: "at", setToServerValue: "REQUEST_TIME" }],
      },
    ],
  });
  if (!res.ok) await fail(res, "Reporting");
}

export async function userDelete(uid: string, token: string): Promise<void> {
  const res = await call(token, "DELETE", doc(`users/${uid}`));
  if (!res.ok && res.status !== 404) await fail(res, "Deleting");
}

// ---------- Erinnerungen (Web Push) ----------

/**
 * Push-Abo eines Geräts speichern (push/{id}, id = Hash des Endpoints). Gelesen wird es nur vom
 * Versand-Workflow; hour = Uhrzeit der Erinnerung in der Zeitzone tz. sent (letzter Versandtag) bleibt erhalten.
 * daily = Erinnerung ans Tagesziel, social = Mitteilung, wenn jemand aus der Rangliste lernt.
 */
export async function pushPut(
  id: string,
  token: string,
  p: { uid: string; sub: string; hour: number; tz: string; daily: boolean; social: boolean },
): Promise<void> {
  const res = await call(token, "POST", `${firebaseSettings().root}:commit`, {}, {
    writes: [
      {
        update: {
          name: doc(`push/${id}`),
          fields: {
            uid: { stringValue: p.uid },
            sub: { stringValue: p.sub },
            hour: { integerValue: String(p.hour) },
            tz: { stringValue: p.tz },
            daily: { booleanValue: p.daily },
            social: { booleanValue: p.social },
          },
        },
        updateMask: { fieldPaths: ["uid", "sub", "hour", "tz", "daily", "social"] },
        updateTransforms: [{ fieldPath: "at", setToServerValue: "REQUEST_TIME" }],
      },
    ],
  });
  if (!res.ok) await fail(res, "Saving the reminder");
}

/** Push-Abo entfernen; fehlt es schon (oder gehört einem anderen Konto), ist das kein Fehler. */
export async function pushDelete(id: string, token: string): Promise<void> {
  const res = await call(token, "DELETE", doc(`push/${id}`));
  if (!res.ok && res.status !== 404 && res.status !== 403) await fail(res, "Removing the reminder");
}

// ---------- Markierte Fragen der Lerngruppe ----------

/** Fragen, die ein Konto für seine Lerngruppe markiert hat (items = markKey, z. B. „q:accounting:t3-12“). */
export type HighlightDoc = { uid: string; name: string; items: string[]; at: number };

/** Alle Markierungen aller Konten. */
export async function highlightList(token: string): Promise<HighlightDoc[]> {
  const out: HighlightDoc[] = [];
  let pageToken = "";
  do {
    const res = await call(token, "GET", doc("highlights"), { pageSize: "300", ...(pageToken ? { pageToken } : {}) });
    if (!res.ok) return fail(res, "Loading");
    const json = (await res.json()) as {
      documents?: {
        name: string;
        fields?: { name?: Value; items?: { arrayValue?: { values?: Value[] } }; at?: Value };
      }[];
      nextPageToken?: string;
    };
    for (const d of json.documents ?? []) {
      const f = d.fields ?? {};
      const items = (f.items?.arrayValue?.values ?? []).flatMap((v) => (v.stringValue ? [v.stringValue] : []));
      out.push({
        uid: d.name.split("/").pop()!,
        name: f.name?.stringValue ?? "",
        items,
        at: Date.parse(f.at?.timestampValue ?? "") || 0,
      });
    }
    pageToken = json.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

/**
 * Fragen für die Lerngruppe markieren (on) oder die Markierung zurücknehmen. Das Hinzufügen bzw. Entfernen
 * passiert in Firestore selbst (appendMissingElements/removeAllFromArray) – so überschreiben sich zwei Geräte
 * desselben Kontos nicht gegenseitig.
 */
export async function highlightSet(uid: string, token: string, name: string, keys: string[], on: boolean): Promise<void> {
  const values = { values: keys.map((k) => ({ stringValue: k })) };
  const res = await call(token, "POST", `${firebaseSettings().root}:commit`, {}, {
    writes: [
      {
        update: { name: doc(`highlights/${uid}`), fields: { name: { stringValue: name } } },
        updateMask: { fieldPaths: ["name"] },
        updateTransforms: [
          on ? { fieldPath: "items", appendMissingElements: values } : { fieldPath: "items", removeAllFromArray: values },
          { fieldPath: "at", setToServerValue: "REQUEST_TIME" },
        ],
      },
    ],
  });
  if (!res.ok) await fail(res, "Marking");
}

/** Namen in den eigenen Markierungen nachziehen (nach dem Umbenennen). Gibt es noch keine, passiert nichts. */
export async function highlightRename(uid: string, token: string, name: string): Promise<void> {
  const res = await call(token, "POST", `${firebaseSettings().root}:commit`, {}, {
    writes: [
      {
        update: { name: doc(`highlights/${uid}`), fields: { name: { stringValue: name } } },
        updateMask: { fieldPaths: ["name"] },
        updateTransforms: [{ fieldPath: "at", setToServerValue: "REQUEST_TIME" }],
        currentDocument: { exists: true },
      },
    ],
  });
  if (!res.ok && res.status !== 404 && res.status !== 400) await fail(res, "Renaming");
}

export async function highlightDelete(uid: string, token: string): Promise<void> {
  const res = await call(token, "DELETE", doc(`highlights/${uid}`));
  if (!res.ok && res.status !== 404) await fail(res, "Deleting");
}

// ---------- Private Ligen ----------

export type LeagueDoc = { id: string; name: string; owner: string; members: string[] };
/** Einladung an eine E-Mail-Adresse; from = Name der Person, die eingeladen hat */
export type InviteDoc = { league: string; leagueName: string; owner: string; from: string; email: string };

type Fields = Record<string, Value & { arrayValue?: { values?: Value[] } }>;

/** Alle Dokumente einer Sammlung, deren Feld einen Wert hat (op EQUAL) bzw. enthält (op ARRAY_CONTAINS). */
async function queryBy(token: string, collection: string, field: string, op: "EQUAL" | "ARRAY_CONTAINS", value: string) {
  const res = await call(token, "POST", `${firebaseSettings().root}:runQuery`, {}, {
    structuredQuery: {
      from: [{ collectionId: collection }],
      where: { fieldFilter: { field: { fieldPath: field }, op, value: { stringValue: value } } },
      limit: 200,
    },
  });
  if (!res.ok) return fail(res, "Loading");
  const rows = (await res.json()) as { document?: { name: string; fields?: Fields } }[];
  return rows.flatMap((r) => (r.document ? [{ id: r.document.name.split("/").pop()!, f: r.document.fields ?? {} }] : []));
}

async function commit(token: string, what: string, writes: unknown[]): Promise<void> {
  const res = await call(token, "POST", `${firebaseSettings().root}:commit`, {}, { writes });
  if (!res.ok) await fail(res, what);
}

const strings = (xs: string[]) => ({ values: xs.map((stringValue) => ({ stringValue })) });
const inviteId = (league: string, email: string) => `${league}_${email}`;

/** Private Ligen, in denen das Konto Mitglied ist. */
export async function leagueList(token: string, uid: string): Promise<LeagueDoc[]> {
  return (await queryBy(token, "leagues", "members", "ARRAY_CONTAINS", uid)).map(({ id, f }) => ({
    id,
    name: f.name?.stringValue ?? "",
    owner: f.owner?.stringValue ?? "",
    members: (f.members?.arrayValue?.values ?? []).flatMap((v) => (v.stringValue ? [v.stringValue] : [])),
  }));
}

export function leagueCreate(token: string, id: string, name: string, uid: string): Promise<void> {
  return commit(token, "Creating the league", [
    {
      update: {
        name: doc(`leagues/${id}`),
        fields: { name: { stringValue: name }, owner: { stringValue: uid }, members: { arrayValue: strings([uid]) } },
      },
      currentDocument: { exists: false },
    },
  ]);
}

export function leagueRename(token: string, id: string, name: string): Promise<void> {
  return commit(token, "Renaming", [
    {
      update: { name: doc(`leagues/${id}`), fields: { name: { stringValue: name } } },
      updateMask: { fieldPaths: ["name"] },
      currentDocument: { exists: true },
    },
  ]);
}

export function leagueRemoveMember(token: string, id: string, uid: string): Promise<void> {
  return commit(token, "Removing", [
    {
      transform: { document: doc(`leagues/${id}`), fieldTransforms: [{ fieldPath: "members", removeAllFromArray: strings([uid]) }] },
      currentDocument: { exists: true },
    },
  ]);
}

export async function leagueDelete(token: string, id: string): Promise<void> {
  const res = await call(token, "DELETE", doc(`leagues/${id}`));
  if (!res.ok && res.status !== 404) await fail(res, "Deleting");
}

/** Einladungen an eine Adresse (by "email") oder die von einem Konto verschickten (by "owner"). */
export async function inviteList(token: string, by: "email" | "owner", value: string): Promise<InviteDoc[]> {
  return (await queryBy(token, "invites", by, "EQUAL", value)).map(({ f }) => ({
    league: f.league?.stringValue ?? "",
    leagueName: f.leagueName?.stringValue ?? "",
    owner: f.owner?.stringValue ?? "",
    from: f.from?.stringValue ?? "",
    email: f.email?.stringValue ?? "",
  }));
}

export function invitePut(token: string, i: InviteDoc): Promise<void> {
  const fields = Object.fromEntries(Object.entries(i).map(([k, v]) => [k, { stringValue: v }]));
  return commit(token, "Inviting", [{ update: { name: doc(`invites/${inviteId(i.league, i.email)}`), fields } }]);
}

export async function inviteDelete(token: string, league: string, email: string): Promise<void> {
  const res = await call(token, "DELETE", doc(`invites/${encodeURIComponent(inviteId(league, email))}`));
  if (!res.ok && res.status !== 404) await fail(res, "Removing the invitation");
}

/** Einladung annehmen: beitreten und die Einladung in einem Schritt verbrauchen. */
export function inviteAccept(token: string, i: InviteDoc, uid: string): Promise<void> {
  return commit(token, "Joining", [
    {
      transform: { document: doc(`leagues/${i.league}`), fieldTransforms: [{ fieldPath: "members", appendMissingElements: strings([uid]) }] },
      currentDocument: { exists: true },
    },
    { delete: doc(`invites/${inviteId(i.league, i.email)}`) },
  ]);
}

// ---------- Zugang (Paywall) ----------

/**
 * Zugang des Kontos: until = Ablauf in ms, null = unbefristet. semesters = gekaufte Semester („escp/s1“); fehlt das Feld,
 * gilt der Zugang für alles (so sind die Einträge der Konten von vor der Paywall). null = nichts freigeschaltet.
 */
export async function accessGet(uid: string, token: string): Promise<Grant | null> {
  const res = await call(token, "GET", doc(`access/${uid}`));
  if (res.status === 404) return null;
  if (!res.ok) return fail(res, "Loading");
  const f = ((await res.json()) as { fields?: Fields }).fields ?? {};
  const until = f.until?.timestampValue ? Date.parse(f.until.timestampValue) : null;
  if (!f.semesters) return { until };
  const semesters = (f.semesters.arrayValue?.values ?? []).flatMap((v) => (v.stringValue ? [v.stringValue] : []));
  return { until, semesters };
}

export type Grant = { until: number | null; semesters?: string[] };

// ---------- Original-Klausuren ----------

/** Ein Stück einer Original-Klausur laden; null = noch nicht hochgeladen. */
export async function originalGet(token: string, id: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const res = await call(token, "GET", doc(`originals/${id}`));
  if (res.status === 404) return null;
  if (!res.ok) return fail(res, "Downloading");
  const json = (await res.json()) as { fields?: { b?: { bytesValue?: string } } };
  const bin = atob(json.fields?.b?.bytesValue ?? "");
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Liegt das Stück schon in Firestore? (ohne den Inhalt zu laden) */
export async function originalExists(token: string, id: string): Promise<boolean> {
  const res = await call(token, "GET", doc(`originals/${id}`), { "mask.fieldPaths": "x" });
  if (res.status === 404) return false;
  if (!res.ok) return fail(res, "Checking");
  return true;
}

/** Ein Stück hochladen (id = SHA-256 des Inhalts, von den Regeln geprüft). */
export async function originalPut(token: string, id: string, data: Uint8Array): Promise<void> {
  let bin = "";
  for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode(...data.subarray(i, i + 0x8000));
  const res = await call(token, "PATCH", doc(`originals/${id}`), { "currentDocument.exists": "false" }, {
    fields: { b: { bytesValue: btoa(bin) } },
  });
  if (!res.ok && res.status !== 409) await fail(res, "Uploading");
}
