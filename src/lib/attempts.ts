import { decodeCalc } from "./calc";
import type { ShortQuestion } from "./schema";
import type { ShortGrade } from "./store";

/**
 * Versuchs-Log: eine kompakte Zeile pro beantworteter Frage, Grundlage der Fehleranalyse.
 * Kurze Schlüssel, weil der ganze Lernstand in ein Firestore-Dokument (< 1 MB) passen muss.
 */

export type AttemptMode = "practice" | "retry" | "exam" | "blitz";

export type Attempt = {
  /** eindeutig; bei Klausuren fest „x:<Klausur>:<Frage>“, damit eine spätere Bewertung den Eintrag ersetzt */
  id: string;
  /** Fach */
  s: string;
  /** Frage */
  q: string;
  /** Zeitpunkt (ms) */
  at: number;
  ok: boolean;
  m: AttemptMode;
  /** Antwortdauer in ms (nur beim Üben gemessen) */
  ms?: number;
  /** Multiple Choice: gewählte Options-ids */
  sel?: string[];
  /** Wahr/Falsch: gegebene Antwort */
  tf?: boolean;
  /** Rechenaufgabe: eingetippte Ergebnisse, je Ergebnis ein Eintrag */
  v?: string[];
  /** Kurzantwort: Indizes der verfehlten Kernpunkte */
  miss?: number[];
  /** Kurzantwort/Rechenaufgabe: erreichter Anteil 0–100 */
  sc?: number;
  /** Klausur: Zeitpunkt der Antwort als Anteil der Bearbeitungszeit (0–1) */
  pos?: number;
};

/** Obergrenze des Logs; ältere Einträge fallen zuerst weg. */
export const MAX_ATTEMPTS = 2500;

const byTime = (a: Attempt, b: Attempt) => a.at - b.at || a.id.localeCompare(b.id);

/** Hängt einen Versuch an (gleiche id ersetzt den alten Eintrag) und kürzt auf MAX_ATTEMPTS. */
export function addAttempt(log: Attempt[] | undefined, a: Attempt): Attempt[] {
  const rest = (log ?? []).filter((x) => x.id !== a.id);
  const out = [...rest, a].sort(byTime);
  return out.length > MAX_ATTEMPTS ? out.slice(out.length - MAX_ATTEMPTS) : out;
}

/** Vereinigt die Logs zweier Geräte; bei gleicher id gewinnt der Eintrag mit mehr Information (spätere Bewertung). */
export function mergeAttempts(a: Attempt[] | undefined, b: Attempt[] | undefined): Attempt[] {
  const map = new Map<string, Attempt>();
  for (const x of [...(a ?? []), ...(b ?? [])]) {
    const prev = map.get(x.id);
    if (!prev || x.at > prev.at || (x.at === prev.at && JSON.stringify(x).length > JSON.stringify(prev).length)) {
      map.set(x.id, x);
    }
  }
  const out = [...map.values()].sort(byTime);
  return out.length > MAX_ATTEMPTS ? out.slice(out.length - MAX_ATTEMPTS) : out;
}

/**
 * Kürzt das Log so, dass der Lernstand insgesamt unter `budget` Zeichen bleibt (neueste Versuche bleiben).
 * `restSize`: Länge des Lernstands ohne Log.
 */
export function fitAttempts(log: Attempt[], restSize: number, budget: number): Attempt[] {
  let free = budget - restSize;
  if (free <= 0) return [];
  let i = log.length;
  while (i > 0) {
    const len = JSON.stringify(log[i - 1]).length + 1;
    if (len > free) break;
    free -= len;
    i--;
  }
  return i === 0 ? log : log.slice(i);
}

/** Log-Felder einer bewerteten Kurzantwort: Rechenaufgabe → eingetippte Werte, sonst verfehlte Kernpunkte. */
export function shortAttempt(
  q: Pick<ShortQuestion, "results" | "keyPoints">,
  grade: Pick<ShortGrade, "score" | "missed">,
  text: string,
): Pick<Attempt, "sc" | "v" | "miss"> {
  if (q.results.length) {
    return { sc: grade.score, v: decodeCalc(text, q.results.length).values.map((v) => v.trim().slice(0, 24)) };
  }
  const miss = grade.missed.map((k) => q.keyPoints.indexOf(k)).filter((i) => i >= 0);
  return { sc: grade.score, miss };
}
