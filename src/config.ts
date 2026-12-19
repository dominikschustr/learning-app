/**
 * Name der App, überall wo er angezeigt wird. Speicherschlüssel im Browser („lernwerk-…“), das Firebase-Projekt und das
 * Format der Backups heißen weiter wie früher: Würde man sie umbenennen, wären Lernstände und Anmeldungen weg.
 */
export const APP_NAME = "Mockbird";

/**
 * Firebase-Projekt für Geräte-Synchronisation und Rangliste (Firestore, kostenloser Spark-Plan).
 * Die Werte sind öffentlich (stehen ohnehin im ausgelieferten JavaScript) – geschützt wird über firestore.rules.
 * Leer = Synchronisation und Rangliste sind ausgeblendet, der Rest der App funktioniert.
 * Einrichtung: siehe README → „Synchronisation und Rangliste einrichten“.
 */
export const FIREBASE = {
  projectId: "lernwerk-92c20",
  apiKey: "AIzaSyDLTfZ6vEGrm0_X7H0mZJ-63uNXXLGYWFc",
};

/**
 * Web Push für die Erinnerung ans Tagesziel. Der öffentliche VAPID-Schlüssel steht hier (nicht geheim),
 * der private liegt nur als GitHub-Secret VAPID_PRIVATE_KEY beim Versand-Workflow (.github/workflows/remind.yml).
 * Leer = Erinnerungen sind ausgeblendet.
 */
export const PUSH = {
  vapidPublicKey: "BAkK5B9g5X_F9B-tpYWx_HJ90wWKvqn2MjR_jXFw_GTXemPlhhb-4l4lfAoAbcTHdk_giy5b98gs1ckZW-1FZMY",
};

/**
 * Paywall: Ohne Zugang (access/{uid} in Firestore) ist je Fach nur das erste Kapitel offen, siehe src/lib/access.ts.
 * Konten, die es vor `since` schon gab, behalten vollen Zugang: scripts/grant-access.mjs trägt ihn beim Deploy ein.
 * Gekauft wird je Semester zum Preis `price` (Euro). `checkoutUrl`: Bezahlseite des Zahlungsanbieters (z. B. ein Stripe
 * Payment Link); die App hängt `client_reference_id=<uid>__<hochschule>-<semester>` an. Leer = Kaufen geht noch nicht.
 * Solange Repo und statische Seite öffentlich sind, sperrt das nur die Oberfläche, nicht die Inhalte selbst
 * (README → „Zugang (Paywall)“).
 */
export const PAYWALL: { enabled: boolean; since: string; price: number; checkoutUrl: string } = {
  enabled: true,
  since: "2026-12-19T13:10:00Z",
  price: 25,
  checkoutUrl: "",
};
