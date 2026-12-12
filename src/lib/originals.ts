import manifest from "../../content/originals.json";
import { getIdToken } from "./auth";
import { originalExists, originalGet, originalPut } from "./cloud";

/**
 * Original-Klausuren (PDF) zum Herunterladen. Welche es gibt, steht in content/originals.json (erzeugt von
 * `npm run originals`); die Dateien selbst liegen in Stücken in Firestore und sind nur nach Anmeldung abrufbar –
 * Repo und Website sind öffentlich, dort gehören sie nicht hin.
 */
export type Original = {
  subject: string;
  /** id der Klausur in content/subjects/<fach>/exams */
  paper: string;
  /** z. B. „Klausur“, „Lösungen“ */
  label: string;
  /** Bytes */
  size: number;
  /** SHA-256 der Stücke in Reihenfolge = Dokument-ids in Firestore */
  chunks: string[];
};

/** Stückgröße in Bytes, muss zu scripts/originals.mjs passen. */
export const CHUNK = 900_000;

export const ORIGINALS: Original[] = manifest;

export function originalsFor(subject: string, paper: string): Original[] {
  return ORIGINALS.filter((o) => o.subject === subject && o.paper === paper);
}

export function formatSize(bytes: number): string {
  return bytes < 1e6
    ? `${Math.max(1, Math.round(bytes / 1000))} KB`
    : `${(bytes / 1e6).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`;
}

/** Dateiname beim Speichern, ohne Zeichen, die Windows oder macOS nicht erlauben. */
export function originalFilename(subject: string, paper: string, label: string): string {
  return `${[subject, paper, label].join(" - ").replace(/[\\/:*?"<>|]/g, "-").replace(/\s+/g, " ")}.pdf`;
}

/** PDF aus Firestore zusammensetzen. */
export async function loadOriginal(o: Original): Promise<Blob> {
  const token = await getIdToken();
  const parts = await Promise.all(o.chunks.map((id) => originalGet(token, id)));
  const found = parts.filter((p) => p !== null);
  if (found.length < parts.length) throw new Error("Das Original ist noch nicht hochgeladen.");
  if (found.reduce((s, p) => s + p.length, 0) !== o.size) throw new Error("Das Original ist unvollständig angekommen. Bitte versuch es noch einmal.");
  return new Blob(found, { type: "application/pdf" });
}

async function sha256(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return [...hash].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Datei in Stücke mit ihren Hashes zerlegen. */
export async function splitFile(data: Uint8Array<ArrayBuffer>): Promise<{ id: string; data: Uint8Array<ArrayBuffer> }[]> {
  const out = [];
  for (let i = 0; i < data.length; i += CHUNK) {
    const part = data.slice(i, i + CHUNK);
    out.push({ id: await sha256(part), data: part });
  }
  return out;
}

/** Originale, die noch nicht (vollständig) in Firestore liegen. */
export async function missingOriginals(): Promise<Original[]> {
  const token = await getIdToken();
  const has = new Map<string, boolean>();
  const ids = [...new Set(ORIGINALS.flatMap((o) => o.chunks))];
  for (let i = 0; i < ids.length; i += 8)
    await Promise.all(ids.slice(i, i + 8).map(async (id) => has.set(id, await originalExists(token, id))));
  return ORIGINALS.filter((o) => o.chunks.some((id) => !has.get(id)));
}

/** Ausgewählte Dateien hochladen. Erkannt werden sie am Inhalt; was nicht in der Liste steht, wird übersprungen. */
export async function uploadOriginals(files: File[], onProgress: (done: number) => void): Promise<{ uploaded: number; unknown: string[] }> {
  const known = new Set(ORIGINALS.flatMap((o) => o.chunks));
  const unknown: string[] = [];
  let uploaded = 0;
  for (const [i, file] of files.entries()) {
    const parts = await splitFile(new Uint8Array(await file.arrayBuffer()));
    if (!parts.length || parts.some((p) => !known.has(p.id))) unknown.push(file.name);
    else {
      for (const p of parts) {
        const token = await getIdToken();
        if (!(await originalExists(token, p.id))) await originalPut(token, p.id, p.data);
      }
      uploaded++;
    }
    onProgress(i + 1);
  }
  return { uploaded, unknown };
}
