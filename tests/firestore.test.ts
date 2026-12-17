import { beforeAll, describe, expect, it } from "vitest";

/**
 * Prüft Konten (Auth-Emulator), firestore.rules und den Client-Code (src/lib/auth.ts, src/lib/cloud.ts)
 * gegen die lokalen Firebase-Emulatoren. Läuft nur über `npm run test:rules` (braucht Java);
 * bei `npm test` übersprungen.
 */
const EMULATOR = process.env.NEXT_PUBLIC_FIRESTORE_EMULATOR;
const AUTH = process.env.NEXT_PUBLIC_AUTH_EMULATOR;
const PROJECT = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "demo-lernwerk";
const ROOT = `http://${EMULATOR}/v1/projects/${PROJECT}/databases/(default)/documents`;

const auth = await import("@/lib/auth");
const cloud = await import("@/lib/cloud");
const originals = await import("@/lib/originals");

const stats = (patch = {}) => ({
  name: "Anna",
  xp: 420,
  today: 12,
  day: "2026-10-28",
  goal: 30,
  streak: 3,
  streakDay: "2026-10-28",
  weekXp: 180,
  week: "2026-10-26",
  lastWeekXp: 240,
  wins: 2,
  focusUntil: 1_790_000_000_000,
  ...patch,
});

type Account = { uid: string; token: string };
let anna: Account;
let ben: Account;

async function register(name: string, email: string): Promise<Account> {
  const s = await auth.signUp(name, email, "geheim123");
  return { uid: s.uid, token: s.idToken };
}

/** Rohe Anfrage am Client-Code vorbei, wie sie ein Angreifer schicken könnte. */
async function raw(method: string, path: string, token?: string, body?: unknown) {
  const res = await fetch(`${ROOT}/${path}`, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.status;
}

describe.skipIf(!EMULATOR || !AUTH)("Konten und Firestore-Regeln", () => {
  beforeAll(async () => {
    await fetch(`http://${EMULATOR}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: "DELETE" });
    await fetch(`http://${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: "DELETE" });
    anna = await register("Anna", "anna@example.com");
    ben = await register("Ben", "ben@example.com");
  });

  it("Konto: registrieren, anmelden, Fehler verständlich melden", async () => {
    expect(anna.uid).toBeTruthy();
    const s = await auth.signIn("anna@example.com", "geheim123");
    expect(s).toMatchObject({ uid: anna.uid, name: "Anna", email: "anna@example.com" });
    await expect(auth.signIn("anna@example.com", "falsch")).rejects.toThrow(/E-Mail-Adresse oder Passwort/);
    await expect(auth.signUp("Anna 2", "anna@example.com", "geheim123")).rejects.toThrow(/schon ein Konto/);
    await expect(auth.signUp("Kurz", "kurz@example.com", "123")).rejects.toThrow(/mindestens 6 Zeichen/);
    await expect(auth.signUp("   ", "leer@example.com", "geheim123")).rejects.toThrow(/Namen/);
  });

  it("Lernstand: anlegen, laden, Konflikte erkennen, löschen", async () => {
    const { uid, token } = anna;
    expect(await cloud.progressGet(uid, token)).toEqual({ data: null, etag: null });
    expect(await cloud.progressPut(uid, token, { xp: 1 }, null)).toBe("1");
    const r1 = await cloud.progressGet<{ xp: number }>(uid, token);
    expect(r1).toEqual({ data: { xp: 1 }, etag: "1" });

    // zweites Gerät mit veraltetem Stand → Konflikt statt Überschreiben
    expect(await cloud.progressPut(uid, token, { xp: 2 }, null)).toBeNull();
    expect(await cloud.progressPut(uid, token, { xp: 3 }, "1")).toBe("2");
    expect(await cloud.progressPut(uid, token, { xp: 4 }, "1")).toBeNull();
    expect((await cloud.progressGet(uid, token)).data).toEqual({ xp: 3 });

    await cloud.progressDelete(uid, token);
    expect((await cloud.progressGet(uid, token)).data).toBeNull();
  });

  it("Lernstand: nur das eigene Konto kommt heran", async () => {
    await cloud.progressPut(anna.uid, anna.token, { geheim: true }, null);
    expect(await raw("GET", `progress/${anna.uid}`, ben.token)).toBe(403);
    expect(await raw("GET", `progress/${anna.uid}`)).toBe(403);
    expect(await raw("GET", "progress", anna.token)).toBe(403);
    expect(
      await raw("PATCH", `progress/${anna.uid}`, ben.token, { fields: { d: { stringValue: "{}" }, v: { integerValue: "2" } } }),
    ).toBe(403);
    expect(await raw("DELETE", `progress/${anna.uid}`, ben.token)).toBe(403);
  });

  it("Rangliste: alle Konten sehen alle, ändern nur den eigenen Eintrag", async () => {
    await cloud.userPut(anna.uid, anna.token, stats());
    await cloud.userPut(ben.uid, ben.token, stats({ name: "Ben", xp: 90 }));
    const list = await cloud.userList(ben.token);
    expect(list.find((e) => e.id === anna.uid)).toMatchObject({ ...stats(), id: anna.uid });
    expect(list.find((e) => e.id === ben.uid)?.xp).toBe(90);
    expect(Math.abs(list[0].at - Date.now())).toBeLessThan(60_000);

    // ohne Anmeldung nichts sichtbar
    expect(await raw("GET", "users")).toBe(403);
    // Ben kann Annas Eintrag weder überschreiben noch löschen
    await expect(cloud.userPut(anna.uid, ben.token, stats({ name: "Hacker", xp: 9999999 }))).rejects.toThrow();
    expect(await raw("DELETE", `users/${anna.uid}`, ben.token)).toBe(403);
    expect((await cloud.userList(anna.token)).find((e) => e.id === anna.uid)?.name).toBe("Anna");
  });

  it("Rangliste: ungültige Einträge werden abgelehnt", async () => {
    const { uid, token } = ben;
    await expect(cloud.userPut(uid, token, stats({ name: "x".repeat(25) }))).rejects.toThrow();
    await expect(cloud.userPut(uid, token, stats({ xp: -1 }))).rejects.toThrow();
    await expect(cloud.userPut(uid, token, stats({ day: "heute" }))).rejects.toThrow();
    await expect(cloud.userPut(uid, token, stats({ weekXp: -5 }))).rejects.toThrow();
    await expect(cloud.userPut(uid, token, stats({ week: "KW44" }))).rejects.toThrow();
    await expect(cloud.userPut(uid, token, stats({ lastWeekXp: -1 }))).rejects.toThrow();
    await expect(cloud.userPut(uid, token, stats({ wins: -1 }))).rejects.toThrow();
    await expect(cloud.userPut(uid, token, stats({ focusUntil: 1e14 }))).rejects.toThrow();
  });

  it("Rangliste: Einträge ohne Wochenliga (ältere App-Versionen) bleiben erlaubt", async () => {
    await cloud.userPut(ben.uid, ben.token, stats({ name: "Ben" }), true);
    const e = (await cloud.userList(anna.token)).find((x) => x.id === ben.uid);
    expect(e).toMatchObject({ name: "Ben", weekXp: 0, week: null, lastWeekXp: 0, wins: 0, focusUntil: 0 });
    await cloud.userPut(ben.uid, ben.token, stats({ name: "Ben" }), "extras");
    expect((await cloud.userList(anna.token)).find((x) => x.id === ben.uid)).toMatchObject({ lastWeekXp: 240, wins: 0 });
  });

  it("Rangliste: XP der Vorwoche werden gespeichert und gelesen", async () => {
    await cloud.userPut(anna.uid, anna.token, stats());
    expect((await cloud.userList(ben.token)).find((x) => x.id === anna.uid)).toMatchObject({ weekXp: 180, lastWeekXp: 240, wins: 2, focusUntil: 1_790_000_000_000 });
  });

  it("Markierte Fragen: alle sehen alle, jedes Konto ändert nur die eigenen", async () => {
    // mehrere auf einmal (Übernahme lokaler Markierungen nach dem Anmelden)
    await cloud.highlightSet(anna.uid, anna.token, "Anna", ["q:acc:1", "q:acc:2"], true);
    // doppelt markieren ändert nichts, zurücknehmen entfernt genau diese Frage
    await cloud.highlightSet(anna.uid, anna.token, "Anna", ["q:acc:1"], true);
    await cloud.highlightSet(anna.uid, anna.token, "Anna", ["q:acc:2"], false);
    await cloud.highlightSet(ben.uid, ben.token, "Ben", ["q:acc:1"], true);
    const list = await cloud.highlightList(ben.token);
    expect(list.find((h) => h.uid === anna.uid)).toMatchObject({ name: "Anna", items: ["q:acc:1"] });
    expect(list.find((h) => h.uid === ben.uid)?.items).toEqual(["q:acc:1"]);

    // Umbenennen zieht den Namen nach; ohne Markierungen entsteht kein leerer Eintrag
    await cloud.highlightRename(anna.uid, anna.token, "Anna M.");
    expect((await cloud.highlightList(anna.token)).find((h) => h.uid === anna.uid)?.name).toBe("Anna M.");

    // ohne Anmeldung nichts sichtbar; fremde Einträge weder ändern noch löschen
    expect(await raw("GET", "highlights")).toBe(403);
    await expect(cloud.highlightSet(anna.uid, ben.token, "Hacker", ["q:acc:9"], true)).rejects.toThrow();
    expect(await raw("DELETE", `highlights/${anna.uid}`, ben.token)).toBe(403);
    // ungültige Felder werden abgelehnt
    expect(await raw("PATCH", `highlights/${ben.uid}`, ben.token, { fields: { name: { stringValue: "Ben" }, items: { stringValue: "x" } } })).toBe(403);
    await expect(cloud.highlightSet(ben.uid, ben.token, "x".repeat(25), ["q:acc:3"], true)).rejects.toThrow();

    await cloud.highlightDelete(ben.uid, ben.token);
    expect((await cloud.highlightList(anna.token)).map((h) => h.uid)).toEqual([anna.uid]);
  });

  it("Erinnerung: Abo speichern, nicht lesbar, nur eigenes löschen", async () => {
    const sub = { uid: anna.uid, sub: JSON.stringify({ endpoint: "https://push.example/abc", keys: {} }), hour: 20, tz: "Europe/Berlin", daily: true, social: true };
    await cloud.pushPut("dev1", anna.token, sub);
    // nur Rangliste, ohne Erinnerung
    await cloud.pushPut("dev1", anna.token, { ...sub, daily: false });
    await cloud.pushPut("dev1", anna.token, { ...sub, hour: 21 });
    // niemand kann Abos lesen
    expect(await raw("GET", "push/dev1", anna.token)).toBe(403);
    expect(await raw("GET", "push", ben.token)).toBe(403);
    // fremdes Konto eintragen geht nicht
    await expect(cloud.pushPut("dev2", ben.token, sub)).rejects.toThrow();
    // ungültige Uhrzeit
    await expect(cloud.pushPut("dev3", anna.token, { ...sub, hour: 30 })).rejects.toThrow();
    // Schalter müssen Wahrheitswerte sein
    const commit = (social: unknown) =>
      fetch(`${ROOT}:commit`, {
        method: "POST",
        headers: { authorization: `Bearer ${anna.token}`, "content-type": "application/json" },
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: `projects/${PROJECT}/databases/(default)/documents/push/dev4`,
                fields: { uid: { stringValue: anna.uid }, sub: { stringValue: sub.sub }, hour: { integerValue: "20" }, tz: { stringValue: "Europe/Berlin" }, social },
              },
              updateTransforms: [{ fieldPath: "at", setToServerValue: "REQUEST_TIME" }],
            },
          ],
        }),
      }).then((r) => r.status);
    expect(await commit({ booleanValue: true })).toBe(200);
    expect(await commit({ stringValue: "ja" })).toBe(403);
    // den Zustand des Versand-Workflows kann kein Konto lesen oder schreiben
    expect(await raw("GET", "notify/activity", anna.token)).toBe(403);
    expect(await raw("PATCH", "notify/activity", anna.token, { fields: { state: { stringValue: "{}" } } })).toBe(403);
    // Ben darf Annas Abo nicht löschen (403 gilt als „nicht da“), es bleibt bestehen …
    await cloud.pushDelete("dev1", ben.token);
    expect(await raw("DELETE", "push/dev1", ben.token)).toBe(403);
    // … Anna schon
    await cloud.pushDelete("dev1", anna.token);
    await cloud.pushPut("dev1", anna.token, sub);
    expect(await raw("DELETE", "push/dev1", anna.token)).toBe(200);
  });

  it("Original-Klausuren: nur Angemeldete laden, hochladen lassen sich nur die bekannten Dateien", async () => {
    // künstliches Stück in voller Größe, das scripts/originals.mjs mit in die Regeln schreibt
    const [chunk] = await originals.splitFile(Uint8Array.from({ length: originals.CHUNK }, (_, i) => i % 251));
    const body = (text: string) => ({ fields: { b: { bytesValue: btoa(text) } } });

    expect(await cloud.originalExists(anna.token, chunk.id)).toBe(false);
    expect(await cloud.originalGet(anna.token, chunk.id)).toBeNull();
    // richtige id, falscher Inhalt – und ohne Anmeldung gar nichts
    expect(await raw("PATCH", `originals/${chunk.id}`, anna.token, body("etwas anderes"))).toBe(403);
    expect(await raw("PATCH", `originals/${chunk.id}`, undefined, body("etwas anderes"))).toBe(403);

    await cloud.originalPut(anna.token, chunk.id, chunk.data);
    // noch einmal hochladen ist kein Fehler
    await cloud.originalPut(ben.token, chunk.id, chunk.data);
    expect(await cloud.originalExists(ben.token, chunk.id)).toBe(true);
    const back = await cloud.originalGet(ben.token, chunk.id);
    expect(Buffer.compare(Buffer.from(back!), Buffer.from(chunk.data))).toBe(0);

    expect(await raw("GET", `originals/${chunk.id}`)).toBe(403);
    expect(await raw("GET", "originals", anna.token)).toBe(403);
    expect(await raw("PATCH", `originals/${chunk.id}`, anna.token, body("überschrieben".replace("ü", "ue")))).toBe(403);
    expect(await raw("DELETE", `originals/${chunk.id}`, anna.token)).toBe(403);
    // Dateien, die nicht in der Liste stehen
    const [foreign] = await originals.splitFile(new Uint8Array([1, 2, 3]));
    await expect(cloud.originalPut(anna.token, foreign.id, foreign.data)).rejects.toThrow();
    expect(await raw("GET", `originals/${foreign.id}`, anna.token)).toBe(403);
  });

  it("Private Ligen: beitreten geht nur mit Einladung an die eigene Adresse", async () => {
    const dora = await register("Dora", "Dora@Example.com");
    const league = { league: "liga1", leagueName: "Lerngruppe", owner: anna.uid, from: "Anna" };
    const forBen = { ...league, email: "ben@example.com" };
    await cloud.leagueCreate(anna.token, "liga1", "Lerngruppe", anna.uid);
    expect(await cloud.leagueList(anna.token, anna.uid)).toEqual([{ id: "liga1", name: "Lerngruppe", owner: anna.uid, members: [anna.uid] }]);

    // Außenstehende sehen die Liga nicht, kommen nicht hinein und können niemanden einladen
    expect(await raw("GET", "leagues/liga1", ben.token)).toBe(403);
    expect(await raw("GET", "leagues", ben.token)).toBe(403);
    await expect(cloud.leagueList(ben.token, anna.uid)).rejects.toThrow();
    await expect(cloud.inviteAccept(ben.token, forBen, ben.uid)).rejects.toThrow();
    await expect(cloud.invitePut(ben.token, { ...forBen, owner: ben.uid })).rejects.toThrow();
    await expect(cloud.invitePut(ben.token, forBen)).rejects.toThrow();
    // niemand legt eine Liga für andere an oder nimmt jemanden ohne Einladung auf
    await expect(cloud.leagueCreate(ben.token, "liga2", "Fremd", anna.uid)).rejects.toThrow();
    const members = (...uids: string[]) => ({ fields: { members: { arrayValue: { values: uids.map((stringValue) => ({ stringValue })) } } } });
    expect(await raw("PATCH", "leagues/liga1?updateMask.fieldPaths=members", anna.token, members(anna.uid, ben.uid))).toBe(403);

    await cloud.invitePut(anna.token, forBen);
    await cloud.invitePut(anna.token, { ...league, email: "dora@example.com" });
    await expect(cloud.invitePut(anna.token, { ...league, email: "keine-adresse" })).rejects.toThrow();
    // jede eingeladene Person sieht nur die eigene Einladung
    expect(await cloud.inviteList(ben.token, "email", "ben@example.com")).toEqual([forBen]);
    await expect(cloud.inviteList(ben.token, "email", "dora@example.com")).rejects.toThrow();
    await expect(cloud.inviteList(ben.token, "owner", anna.uid)).rejects.toThrow();
    expect((await cloud.inviteList(anna.token, "owner", anna.uid)).map((i) => i.email).sort()).toEqual(["ben@example.com", "dora@example.com"]);
    // mit Einladung nur sich selbst eintragen
    expect(await raw("PATCH", "leagues/liga1?updateMask.fieldPaths=members", ben.token, members(anna.uid, dora.uid))).toBe(403);

    await cloud.inviteAccept(ben.token, forBen, ben.uid);
    expect((await cloud.leagueList(ben.token, ben.uid))[0].members).toEqual([anna.uid, ben.uid]);
    expect(await cloud.inviteList(ben.token, "email", "ben@example.com")).toEqual([]);
    // die Adresse wird unabhängig von Groß- und Kleinschreibung erkannt
    await cloud.inviteAccept(dora.token, { ...league, email: "dora@example.com" }, dora.uid);

    // Mitglieder: weder umbenennen, andere entfernen noch auflösen – nur selbst austreten
    await expect(cloud.leagueRename(ben.token, "liga1", "Gekapert")).rejects.toThrow();
    await expect(cloud.leagueRemoveMember(ben.token, "liga1", dora.uid)).rejects.toThrow();
    await expect(cloud.leagueDelete(ben.token, "liga1")).rejects.toThrow();
    await cloud.leagueRemoveMember(ben.token, "liga1", ben.uid);
    expect(await cloud.leagueList(ben.token, ben.uid)).toEqual([]);
    await expect(cloud.inviteAccept(ben.token, forBen, ben.uid)).rejects.toThrow();

    // Gründer:in: umbenennen, entfernen, auflösen – aber nicht selbst austreten
    await cloud.leagueRename(anna.token, "liga1", "Neu");
    await cloud.leagueRemoveMember(anna.token, "liga1", dora.uid);
    expect(await cloud.leagueList(anna.token, anna.uid)).toEqual([{ id: "liga1", name: "Neu", owner: anna.uid, members: [anna.uid] }]);
    await expect(cloud.leagueRemoveMember(anna.token, "liga1", anna.uid)).rejects.toThrow();
    await cloud.leagueDelete(anna.token, "liga1");
    expect(await cloud.leagueList(anna.token, anna.uid)).toEqual([]);
  });

  it("Private Ligen: Einladung ablehnen und zurückziehen", async () => {
    const i = { league: "liga3", leagueName: "Zwei", owner: anna.uid, from: "Anna", email: "ben@example.com" };
    await cloud.leagueCreate(anna.token, "liga3", "Zwei", anna.uid);
    await cloud.invitePut(anna.token, i);
    await cloud.inviteDelete(ben.token, "liga3", i.email);
    expect(await cloud.inviteList(anna.token, "owner", anna.uid)).toEqual([]);
    await cloud.invitePut(anna.token, i);
    await cloud.inviteDelete(anna.token, "liga3", i.email);
    expect(await cloud.inviteList(ben.token, "email", i.email)).toEqual([]);
    await cloud.leagueDelete(anna.token, "liga3");
  });

  it("Zugang: jedes Konto liest nur den eigenen, schreiben kann ihn keines", async () => {
    expect(await cloud.accessGet(anna.uid, anna.token)).toBeNull();
    expect(await raw("PATCH", `access/${anna.uid}`, anna.token, { fields: {} })).toBe(403);
    // „owner“ umgeht im Emulator die Regeln wie später das Dienstkonto des Bezahlsystems
    const until = "2027-06-30T00:00:00Z";
    expect(await raw("PATCH", `access/${anna.uid}`, "owner", { fields: { until: { timestampValue: until } } })).toBe(200);
    expect(await cloud.accessGet(anna.uid, anna.token)).toEqual({ until: Date.parse(until) });
    expect(await raw("GET", `access/${anna.uid}`, ben.token)).toBe(403);
    expect(await raw("DELETE", `access/${anna.uid}`, anna.token)).toBe(403);
  });

  it("Konto löschen: Lernstand, Eintrag und Konto sind weg", async () => {
    const c = await register("Clara", "clara@example.com");
    await cloud.progressPut(c.uid, c.token, { xp: 5 }, null);
    await cloud.userPut(c.uid, c.token, stats({ name: "Clara" }));
    const token = await auth.reauthenticate("geheim123");
    await cloud.progressDelete(c.uid, token);
    await cloud.userDelete(c.uid, token);
    await cloud.highlightDelete(c.uid, token);
    await auth.deleteAuthAccount(token);
    expect((await cloud.userList(anna.token)).map((e) => e.id)).not.toContain(c.uid);
    await expect(auth.signIn("clara@example.com", "geheim123")).rejects.toThrow(/E-Mail-Adresse oder Passwort/);
  });
});
