import type { Catalog, Semester, SiteSubject } from "@/lib/schema";

/** Was die öffentliche Website aus den Inhalten braucht (kommt vom Server-Layout mit). */
export type SiteData = { schools: Catalog; subjects: SiteSubject[] };

/** Voller Name einer Hochschule, z. B. „ESCP Business School“. */
export function schoolLabel(school: Catalog[number]): string {
  return school.fullName ?? school.name;
}

/** Umfang eines Semesters: Summe über seine Fächer. */
export function semesterFigures(semester: Semester, subjects: SiteSubject[]) {
  const mine = subjects.filter((s) => semester.subjects.includes(s.id));
  const sum = (k: "chapters" | "questions" | "cards" | "exams") => mine.reduce((a, s) => a + s[k], 0);
  return { chapters: sum("chapters"), questions: sum("questions"), cards: sum("cards"), exams: sum("exams") };
}

/** Link in die Auswahl von Hochschule und Semester. */
export function startHref(school?: string, semester?: string): string {
  const q = new URLSearchParams();
  if (school) q.set("school", school);
  if (school && semester) q.set("semester", semester);
  const s = q.toString();
  return s ? `/start/?${s}` : "/start/";
}
