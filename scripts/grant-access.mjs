/**
 * Gibt allen Konten, die es vor dem Start der Paywall schon gab (src/config.ts → PAYWALL.since), dauerhaft vollen Zugang:
 * legt access/{uid} ohne Ablauf an. Läuft bei jedem Push auf main (.github/workflows/deploy.yml); vorhandene Einträge
 * bleiben unverändert. Ein Konto zählt ab dem Tag, an dem sein Lernstand oder Ranglisten-Eintrag angelegt wurde.
 *
 * Die Protokolle der Workflows sind öffentlich, deshalb stehen dort nur Anzahlen, keine Konten.
 * Secret: FIREBASE_SERVICE_ACCOUNT (dasselbe Dienstkonto wie für die Mitteilungen).
 */
import { pathToFileURL } from "node:url";
import { accessToken, appConfig, firestore, serviceAccount } from "./firebase-admin.mjs";

/** uids, die vor `since` schon da waren und noch keinen Eintrag in access haben. */
export function accountsToGrant(createdMaps, granted, since) {
  const first = new Map();
  for (const m of createdMaps) for (const [uid, at] of m) first.set(uid, Math.min(first.get(uid) ?? Infinity, at));
  return [...first].filter(([uid, at]) => at < since && !granted.has(uid)).map(([uid]) => uid);
}

async function main() {
  const sa = serviceAccount();
  if (!sa) throw new Error("Secret FIREBASE_SERVICE_ACCOUNT fehlt – bestehende Konten haben keinen Zugang bekommen.");
  const { projectId, paywallSince } = appConfig();
  const since = Date.parse(paywallSince);
  if (!since) throw new Error("PAYWALL.since fehlt in src/config.ts.");
  const db = firestore(sa.project_id || projectId, await accessToken(sa));
  const [progress, users, access] = await Promise.all([db.created("progress"), db.created("users"), db.created("access")]);
  const todo = accountsToGrant([progress, users], access, since);
  for (const uid of todo) await db.createEmpty("access", uid);
  console.log(`Voller Zugang: ${todo.length} Konten neu eingetragen, ${access.size} hatten ihn schon.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(`::error::${e.message}`);
    process.exit(1);
  });
}
