import type { ExamDate } from "./merge";

/**
 * Bis zum 17.12.2026 gab die App Klausurtermine fest vor (subject.json). Seitdem trägt jede Person ihre eigenen ein.
 * Damit in bestehenden Konten kein Termin verschwindet, werden die früheren Vorgaben dort einmalig zu eigenen Terminen.
 */
const FORMER_EXAM_DATES: Record<string, string> = {
  om: "2026-11-23",
  accounting: "2026-11-24",
  hr: "2026-11-26",
  strategy: "2026-12-14",
  marketing: "2026-12-15",
  "corporate-finance": "2026-12-16",
  "management-control": "2026-12-17",
};

/** Wer vor diesem Tag gelernt hat, hat die Vorgaben noch gesehen. */
const CUTOFF_DAY = "2026-12-17";
/** "" vor diesem Zeitpunkt hieß „zurück zur Vorgabe“, danach heißt es „kein Termin“. */
const CUTOFF = Date.UTC(2026, 11, 17, 15);

export function keepFormerExamDates(
  dates: Record<string, ExamDate> | undefined,
  activity: Record<string, number>,
): Record<string, ExamDate> {
  const own = dates ?? {};
  if (!Object.keys(activity ?? {}).some((day) => day < CUTOFF_DAY)) return own;
  const out = { ...own };
  for (const [id, date] of Object.entries(FORMER_EXAM_DATES)) {
    const have = own[id];
    // at knapp über dem alten Wert: jeder später selbst eingetragene Termin gewinnt beim Zusammenführen
    if (!have || (!have.date && have.at < CUTOFF)) out[id] = { date, at: (have?.at ?? 0) + 1 };
  }
  return out;
}
