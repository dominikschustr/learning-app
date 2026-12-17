import type { Catalog, Semester } from "./schema";

/**
 * Welche Fächer eine Person sieht: Hochschule → Semester → Fächer (content/catalog.json).
 * Bisher gibt es eine Hochschule, deshalb fragt die App nur nach dem Semester. Die Auswahl merkt sich trotzdem beides,
 * damit weitere Hochschulen dazukommen können, ohne dass gespeicherte Stände umgebaut werden müssen.
 */

/** Auswahl einer Person; at = Zeitpunkt, damit beim Zusammenführen zweier Geräte die neuere gewinnt. */
export type Course = { school: string; semester: string; at: number };

/** Semester zur Auswahl; undefined, wenn nichts gewählt ist oder es das Semester nicht mehr gibt. */
export function findSemester(catalog: Catalog, course: Pick<Course, "school" | "semester"> | null | undefined): Semester | undefined {
  if (!course) return undefined;
  return catalog.find((s) => s.id === course.school)?.semesters.find((s) => s.id === course.semester);
}

/** Alle wählbaren Semester mit ihrer Hochschule, in der Reihenfolge des Katalogs. */
export function allSemesters(catalog: Catalog): { school: string; semester: Semester }[] {
  return catalog.flatMap((s) => s.semesters.map((semester) => ({ school: s.id, semester })));
}

/** Prüft den Katalog gegen die vorhandenen Fächer. Gibt Fehlermeldungen zurück. */
export function checkCatalog(catalog: Catalog, subjects: { id: string; draft: boolean }[]): string[] {
  const errors: string[] = [];
  const known = new Set(subjects.map((s) => s.id));
  const listed = new Set<string>();
  if (new Set(catalog.map((s) => s.id)).size !== catalog.length) errors.push("doppelte Hochschul-ids");
  for (const school of catalog) {
    if (new Set(school.semesters.map((s) => s.id)).size !== school.semesters.length) errors.push(`${school.id}: doppelte Semester-ids`);
    for (const semester of school.semesters) {
      for (const id of semester.subjects) {
        if (!known.has(id)) errors.push(`${school.id}/${semester.id}: unbekanntes Fach "${id}"`);
        listed.add(id);
      }
    }
  }
  for (const s of subjects) if (!s.draft && !listed.has(s.id)) errors.push(`Fach "${s.id}" steht in keinem Semester`);
  return errors;
}
