import { z } from "zod";

const id = z.string().min(1).regex(/^[a-z0-9-]+$/, "nur a-z, 0-9 und -");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum als JJJJ-MM-TT");

export const LectureSchema = z.object({ id, title: z.string().min(1) });

const QuestionTypeSchema = z.enum(["short", "mc", "tf"]);

export const ExamFormatSchema = z.object({
  name: z.string().min(1),
  minutes: z.number().int().positive(),
  short: z.number().int().min(0),
  mc: z.number().int().min(0),
  tf: z.number().int().min(0),
  /** Reihenfolge der Fragetypen im Test (wie die Teile der echten Prüfung) */
  order: z.array(QuestionTypeSchema).length(3).default(["short", "mc", "tf"]),
});

export const SubjectSchema = z.object({
  id,
  name: z.string().min(1),
  short: z.string().min(1).max(4),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  /** Symbol auf Fachkachel und Fachseite (Name aus components/Icon.tsx) */
  icon: z.string().default("book-open"),
  /** Ein kurzer Satz mit den Themen – ohne Namen, Kurskürzel oder Hochschule */
  description: z.string().default(""),
  demo: z.boolean().default(false),
  /** Entwurf: wird geprüft, erscheint aber noch nicht in der App (z. B. solange Fragen fehlen). */
  draft: z.boolean().default(false),
  /** „slides“: Framework-Übersicht und Zusammenfassungen im Look der Vorlesungsfolien (Rahmen, Titelbox in `accent`) */
  look: z.enum(["default", "slides"]).default("default"),
  /** Zweitfarbe für den Folien-Look, z. B. das ESCP-Gold der Titelboxen */
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  /** Zusatzzeile auf der Quiz-Kachel (Fach- und Kapitelseite), z. B. woher die Quizfragen stammen */
  quizNote: z.string().optional(),
  /** Titel des Quiz-Modus (Kacheln und Übung), z. B. „Online-Tests“ */
  quizLabel: z.string().min(1).default("Quiz"),
  /** „subject“: das Quiz nur als eine gemeinsame Übung des Fachs, keine Quiz-Kacheln auf den Kapitelseiten */
  quizScope: z.enum(["chapter", "subject"]).default("chapter"),
  /** true: die Quiz-Kachel öffnet eine Aufgaben-Tabelle (wie bei den Klausuraufgaben), aus der man einzelne Aufgaben wählt */
  quizTable: z.boolean().default(false),
  /** Titel des Multiple-Choice-Sets (Fragen mit `mcSet: true`) auf Kacheln und in der Übung, z. B. „MCQ im Klausurstil“ */
  mcLabel: z.string().min(1).default("Multiple Choice"),
  /** Zusatzzeile auf der Kachel des Multiple-Choice-Sets, z. B. woran die Fragen orientiert sind */
  mcNote: z.string().optional(),
  /** Titel des Bereichs mit Übungsblatt-Aufgaben (Fragen mit `tutorial: true`), z. B. „Übungsblätter“ */
  tutorialLabel: z.string().min(1).default("Problem sets"),
  /** Zusatzzeile auf der Kachel der Übungsblätter, z. B. woher die Aufgaben stammen */
  tutorialNote: z.string().optional(),
  lectures: z.array(LectureSchema).min(1),
  examFormat: ExamFormatSchema,
});

/** Weitere Prüfung ohne eigenes Fach in der App (content/calendar.json) – erscheint nur im Lernplan. */
export const CalendarEntrySchema = z.object({ name: z.string().min(1), date: isoDate });

/**
 * Hochschulen mit ihren Semestern und deren Fächern (content/catalog.json). Eine Hochschule ohne Semester steht auf der
 * Website als „Coming soon“, in der App erscheint sie nicht.
 */
export const CatalogSchema = z
  .array(
    z.object({
      id,
      /** Kurzname, z. B. „ESCP“ */
      name: z.string().min(1),
      /** Voller Name für die Website, z. B. „ESCP Business School“ */
      fullName: z.string().min(1).optional(),
      programme: z.string().default(""),
      semesters: z.array(z.object({ id, name: z.string().min(1), subjects: z.array(id).min(1) })).default([]),
    }),
  )
  .min(1);

/** Fallbeschreibung mit Tabellen, auf die sich mehrere Fragen beziehen (wie in der Prüfung). */
/** Tabelle wie in der Prüfung (Fallbeschreibung, Lösungsschritt). */
export const TableSchema = z.object({
  caption: z.string().optional(),
  head: z.array(z.string()).min(1),
  rows: z.array(z.array(z.string())).min(1),
});

export const CaseSchema = z.object({
  id,
  title: z.string().min(1),
  text: z.array(z.string().min(1)).default([]),
  tables: z.array(TableSchema).default([]),
});

/** Feste Probeklausur im Aufbau der echten Prüfung: Teile → Aufgaben → Fragen mit Punkten. */
export const PaperSchema = z.object({
  id,
  title: z.string().min(1),
  subtitle: z.string().default(""),
  /** Herkunft: Nachbau einer echten Altklausur (mit Vorlage) oder neue Konzeptklausur */
  origin: z
    .object({
      kind: z.enum(["altklausur", "neu"]),
      /** Vorlage, z. B. „Abschlussklausur IFRS, 20.11.2023“ (nur bei Altklausuren) */
      exam: z.string().default(""),
      /** true: gleiche Aufgaben wie im Original; false: Aufgaben ersetzt, gekürzt oder zusammengelegt */
      faithful: z.boolean().default(true),
    })
    .default({ kind: "neu", exam: "", faithful: true }),
  minutes: z.number().int().positive(),
  parts: z
    .array(
      z.object({
        title: z.string().min(1),
        instructions: z.string().default(""),
        sections: z
          .array(
            z.object({
              title: z.string().default(""),
              items: z.array(z.object({ q: id, points: z.number().positive() })).min(1),
            }),
          )
          .min(1),
      }),
    )
    .min(1),
});

/** Grundlage einer Aufgabe, z. B. { kind: "exam", source: "Altklausur 2024", ref: "Part 2 – CGU impairment" } */
export const BasisSchema = z.object({
  /** exam = Altklausur, slides = Folien, case = Übung aus der Vorlesung, quiz = Quiz der Vorlesung, video = Theorievideo, own = selbst erstellte Aufgabe (z. B. im Klausurstil) */
  kind: z.enum(["exam", "slides", "case", "quiz", "video", "own"]),
  source: z.string().min(1),
  ref: z.string().default(""),
});

const base = {
  id,
  lecture: id,
  /** konkretes Thema der Aufgabe, z. B. „IAS 38 – research vs. development costs“ (Aufgabentabelle der Probeklausuren) */
  topic: z.string().default(""),
  /** Arbeitsanweisung wie im Klausurbogen, fett vor der Frage, z. B. „Q3: Calculate the sales sub-variances and select …“ */
  instruction: z.string().optional(),
  case: id.optional(),
  /** nur in Probeklausuren, nicht beim Üben, in Kapiteltests oder der Readiness */
  paperOnly: z.boolean().default(false),
  /**
   * Zusätzlich hinzugefügte Klausuraufgabe, die in keiner Probeklausur steht: zählt zu den „Klausuraufgaben“ des
   * Kapitels und steht in der Aufgaben-Tabelle, wird aber überall als „Zusatzaufgabe“ hervorgehoben
   */
  extra: z.boolean().default(false),
  /**
   * nur mit extra: die Aufgabe ist eine unveränderte Originalaufgabe aus einer echten Klausur (z. B. Mock-Klausur), die nur
   * in keiner Probeklausur der App steht – Label „Weitere Klausuraufgabe“ statt „Zusatzaufgabe“
   */
  original: z.boolean().default(false),
  /** Check-up-Frage vom Quiz am Ende der Vorlesung – eigener Übungsmodus „Check-up-Fragen“ */
  checkup: z.boolean().default(false),
  /** Multiple-Choice-Set des Kapitels – eigener Übungsmodus „Multiple Choice“, nicht in „Üben“, Kapiteltest und Prüfungssimulation */
  mcSet: z.boolean().default(false),
  /** Quizfrage der Vorlesung (Online-Quiz je Kapitel) – eigener Übungsmodus „Quiz“ in Originalreihenfolge, nicht in „Üben“, Kapiteltest und Prüfungssimulation */
  quiz: z.boolean().default(false),
  /**
   * Aufgabe von einem Übungsblatt der Vorlesung (z. B. Reader-Dokumente) – eigener Bereich mit Aufgaben-Tabelle, gruppiert nach
   * `basis[0].source`; nicht in „Üben“, Kapiteltest und Prüfungssimulation
   */
  tutorial: z.boolean().default(false),
  /** Woran die Aufgabe orientiert ist: Altklausur, Vorlesungsfolien oder Übungsfall der Vorlesung */
  basis: z.array(BasisSchema).default([]),
};

/** Ein Schritt des Lösungswegs: was man tut, warum (Regel), Rechnung/Buchung, Zwischenergebnis. */
export const StepSchema = z.object({
  title: z.string().min(1),
  /** Begründung: Standard, Regel, Überlegung */
  why: z.string().default(""),
  /** Rechen- oder Buchungszeilen, je Zeile ein Eintrag */
  lines: z.array(z.string()).default([]),
  table: TableSchema.optional(),
  /** Ergebnis dieses Schritts */
  result: z.string().default(""),
});

const solution = {
  /** ausführlicher Lösungsweg in Schritten (ersetzt in der Anzeige die Musterlösung) */
  steps: z.array(StepSchema).default([]),
  /** typische Fehler bei dieser Aufgabe */
  pitfalls: z.array(z.string().min(1)).default([]),
};

/** Ergebnis einer Rechenaufgabe, das automatisch geprüft wird (Prozent als Prozentzahl: 13.8 mit unit "%"). */
export const CalcResultSchema = z.object({
  label: z.string().min(1),
  value: z.number(),
  unit: z.string().default(""),
  /** erlaubte absolute Abweichung; Standard: 0,5 % des Werts, mindestens 0,01 */
  tol: z.number().positive().optional(),
});

export const MCQuestionSchema = z.object({
  ...base,
  type: z.literal("mc"),
  difficulty: z.number().int().min(1).max(3).default(2),
  prompt: z.string().min(1),
  options: z
    .array(
      z.object({
        id: z.string().min(1),
        text: z.string().min(1),
        /** Begründung, warum diese Option richtig oder falsch ist – nach dem Beantworten unter der Option */
        why: z.string().optional(),
      }),
    )
    .min(2),
  correct: z.array(z.string()).min(1),
  /** genau eine Antwort richtig (Single Choice) statt „select all that apply“ */
  single: z.boolean().default(false),
  explanation: z.string().default(""),
  shuffle: z.boolean().default(true),
  ...solution,
});

export const TFQuestionSchema = z.object({
  ...base,
  type: z.literal("tf"),
  difficulty: z.number().int().min(1).max(3).default(1),
  statement: z.string().min(1),
  answer: z.boolean(),
  explanation: z.string().default(""),
  ...solution,
});

/** Ein Baustein einer gegliederten Musterlösung. Texte dürfen **fett** enthalten. */
export const OutlineItemSchema = z.object({
  label: z.string().min(1),
  /** kurze Einordnung neben dem Titel, z. B. „high“, „temporary advantage“ */
  tag: z.string().default(""),
  /** Farbe: good = grün, bad = rot, warn = gelb */
  tone: z.enum(["none", "good", "bad", "warn"]).default("none"),
  /** forces: Stärke 1–3; lifecycle: Phase 1–5 (Introduction, Growth, Shakeout, Maturity, Decline) */
  level: z.number().int().min(1).max(5).optional(),
  /** vrio: je Frage y (ja), p (teilweise), n (nein) oder - (nicht geprüft), z. B. „yyn-“ */
  vrio: z.string().regex(/^[ypn-]{4}$/).optional(),
  /** map: Position in Prozent [x, y], y von unten */
  at: z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]).optional(),
  points: z.array(z.string().min(1)).default([]),
  /** Vor- und Nachteile (grün mit +, rot mit −) */
  pros: z.array(z.string().min(1)).default([]),
  cons: z.array(z.string().min(1)).default([]),
});

export const OutlineBlockSchema = z
  .object({
    layout: z.enum([
      "cards", // Kacheln nebeneinander
      "rows", // Zeilen: Begriff links, Erklärung rechts
      "letters", // Zeilen mit großem Anfangsbuchstaben (PESTEL, VRIO, CAGE)
      "flow", // nummerierte Schritte mit Pfeilen
      "quad", // 2×2 (ERRC, Ansoff); x = Spaltenköpfe, y = Zeilenköpfe
      "forces", // Five-Forces-Kreuz mit Stärke, darunter die Begründungen
      "vrio", // Matrix V/R/I/O mit Ergebnis, darunter die Begründungen
      "lifecycle", // Lebenszyklus-Kurve mit Markierung, darunter die Begründungen
      "map", // Positionierungskarte; x/y = [Achse, Anfang, Ende]
    ]),
    title: z.string().default(""),
    intro: z.string().default(""),
    x: z.array(z.string().min(1)).optional(),
    y: z.array(z.string().min(1)).optional(),
    items: z.array(OutlineItemSchema).min(1),
  })
  .superRefine((b, ctx) => {
    const need = (ok: boolean, message: string) => ok || ctx.addIssue({ code: "custom", message: `${b.title || b.layout}: ${message}` });
    if (b.layout === "quad") need(b.items.length === 4, "quad braucht genau 4 Bausteine");
    if (b.layout === "forces") {
      need(b.items.every((i) => forceOf(i.label) && i.level && i.level <= 3), "forces braucht je Baustein eine der fünf Kräfte und level 1–3");
    }
    if (b.layout === "vrio") need(b.items.every((i) => i.vrio && i.tag), "vrio braucht je Baustein vrio und tag (Ergebnis)");
    if (b.layout === "lifecycle") need(b.items.some((i) => i.level), "lifecycle braucht mindestens eine Phase (level)");
    if (b.layout === "map") need(b.items.every((i) => i.at) && b.x?.length === 3 && b.y?.length === 3, "map braucht at sowie x und y mit je 3 Angaben");
  });

/** Welche der fünf Kräfte meint dieser Titel? */
export function forceOf(label: string): "rivalry" | "entry" | "substitutes" | "buyers" | "suppliers" | undefined {
  const l = label.toLowerCase();
  if (l.includes("rival")) return "rivalry";
  if (l.includes("entr")) return "entry";
  if (l.includes("substitut")) return "substitutes";
  if (l.includes("buyer")) return "buyers";
  if (l.includes("supplier")) return "suppliers";
}

/** Gegliederte Musterlösung mit Grafiken; ersetzt in der Anzeige den Fließtext `modelAnswer` (der bleibt ausklappbar). */
export const OutlineSchema = z.object({
  blocks: z.array(OutlineBlockSchema).min(1),
  conclusion: z.string().default(""),
  /** Hinweis zur Bewertung, z. B. andere zulässige Antworten */
  note: z.string().default(""),
});

export const ShortQuestionSchema = z.object({
  ...base,
  type: z.literal("short"),
  difficulty: z.number().int().min(1).max(3).default(2),
  verb: z.enum(["define", "state", "explain", "calculate"]),
  prompt: z.string().min(1),
  modelAnswer: z.string().min(1),
  keyPoints: z.array(z.string().min(1)).min(1),
  /** Rechenaufgabe: Ergebnisse werden automatisch geprüft statt per KI/Selbstbewertung */
  results: z.array(CalcResultSchema).default([]),
  /** gegliederte Musterlösung mit Grafiken (z. B. Strategy) */
  outline: OutlineSchema.optional(),
  ...solution,
});

export const QuestionSchema = z.discriminatedUnion("type", [
  MCQuestionSchema,
  TFQuestionSchema,
  ShortQuestionSchema,
]);

export const CardSchema = z.object({
  id,
  lecture: id,
  front: z.string().min(1),
  back: z.string().min(1),
  /** Eigenes Deck im Training (z. B. „Key Frameworks“): dort getrennt von den übrigen Karten, im Kapitel mit ihnen zusammen */
  deck: z.string().min(1).optional(),
});

/** Originaltext eines Key-Messages-Dokuments (erzeugt von scripts/import_texts.py). */
export const TextSchema = z.object({
  lecture: id,
  title: z.string(),
  source: z.string(),
  sections: z.array(
    z.object({
      heading: z.string(),
      blocks: z.array(
        z.object({
          kind: z.enum(["item", "para"]),
          text: z.string(),
          term: z.string().optional(),
          children: z.array(z.string()).optional(),
        }),
      ),
    }),
  ),
});

/** Steckbrief eines Frameworks zum Auswendiglernen (frameworks/<kapitel>.json, optional). */
export const FrameworkSchema = z.object({
  id,
  lecture: id,
  name: z.string().min(1),
  /** Autor/Quelle, z. B. „Porter (1979)“ */
  origin: z.string().default(""),
  /** Welche Frage beantwortet das Framework? */
  purpose: z.string().min(1),
  /** Die Bausteine, die man auswendig können muss */
  parts: z.array(z.object({ label: z.string().min(1), points: z.array(z.string().min(1)).default([]) })).min(1),
  /** Vorgehen im Case */
  apply: z.array(z.string().min(1)).default([]),
  pitfalls: z.array(z.string().min(1)).default([]),
  /** Beispiel aus den Slides */
  example: z.string().default(""),
  /** Grafische Darstellung der ersten `count` Bausteine (Rest als Kacheln darunter) */
  visual: z
    .object({
      type: z.enum([
        "forces", // parts: Mitte, oben, unten, rechts, links
        "quad", // 2×2; x = Spaltenköpfe, y = Zeilenköpfe
        "flow", // Schritte mit Pfeilen
        "pillars", // nebeneinander, ohne Pfeile
        "layers", // geschichtet, von breit nach schmal
        "letters", // Kacheln mit Anfangsbuchstaben (PESTEL, CAGE)
        "curve", // Lebenszyklus-Kurve, je Baustein eine Phase
        "valuechain", // parts: primäre, unterstützende Aktivitäten (points), Marge
        "vrio", // parts: V, R, I, O, Ergebnisse (points je Stufe + Endergebnis)
        "versus", // pro (grün) vs contra (rot)
        "spectrum", // Bausteine auf einer Skala von x[0] nach x[1]
        "hump", // umgekehrtes U: x/y = Achsen, marks = links, Gipfel, rechts
        "vertical", // Wertsystem mit Rückwärts-/Vorwärtsintegration; marks = Lieferant, Firma, Kunde
        "venn", // drei überlappende Kreise (Triple Bottom Line), Punkte darunter
        "triangle", // drei Ecken eines Dreiecks (Spannungsfeld, z. B. Direction – Fairness – Workability)
        "harvard", // Harvard-Modell: Stakeholder, Situation → Policy choices → HR outcomes → Long-term consequences
        "branch", // Quelle links → Stapel in der Mitte → Ziel rechts; marks[0] = Kasten über der Quelle
        "diamond", // oben → zwei Seiten → unten (z. B. Job analysis → IC & EC → Salary structure)
        "expectancy", // Effort → Performance → Outcome mit den drei Verbindungen (E, I, V)
        "sliders", // Entscheidungsachsen: label „A vs B“ wird zu zwei Polen
      ]),
      count: z.number().int().min(0).optional(),
      x: z.array(z.string()).optional(),
      y: z.array(z.string()).optional(),
      marks: z.array(z.string()).optional(),
    })
    .optional(),
});

/**
 * Case-Study-Sammlung eines Fachs (casebook.json, optional): alle Fälle aus der Vorlesung und den Altklausuren,
 * gruppiert nach Vorlesung, je Fall mit Situation, Fragen, Musterantwort und den passenden Frameworks.
 */
export const CasebookSchema = z.array(
  z.object({
    id,
    title: z.string().min(1),
    subtitle: z.string().default(""),
    cases: z
      .array(
        z.object({
          id,
          title: z.string().min(1),
          /** class = Übung/Fall im Unterricht, prep = Vorbereitungslektüre, exam = Fall aus einer Altklausur */
          kind: z.enum(["class", "prep", "exam"]),
          /** kurze Marke, z. B. „Ex. 2.1“ oder „Exam 2020“ */
          tag: z.string().default(""),
          situation: z.array(z.string().min(1)).default([]),
          questions: z
            .array(z.object({ q: z.string().min(1), points: z.number().positive().optional(), answer: z.array(z.string().min(1)).min(1) }))
            .min(1),
          /** Framework-ids (werden verlinkt) oder freie Namen */
          frameworks: z.array(z.string().min(1)).default([]),
          /** der eine Satz, den man sich merken muss */
          takeaway: z.string().default(""),
        }),
      )
      .min(1),
  }),
);

/** Formel mit Einsatzzweck für die Formelübersicht (formulas/<kapitel>.json, optional). */
export const FormulaSchema = z.object({
  id,
  lecture: id,
  name: z.string().min(1),
  /** Formel in LaTeX (KaTeX); mehrzeilig mit \begin{aligned} … \end{aligned} */
  formula: z.string().min(1),
  /** Wann verwende ich sie? */
  use: z.string().default(""),
  /** Bedeutung jedes Symbols der Formel: symbol in LaTeX, meaning als Text (r_f → tiefgestellt) */
  vars: z.array(z.object({ symbol: z.string().min(1), meaning: z.string().min(1) })).min(1),
  /** typische Falle */
  pitfall: z.string().default(""),
  /** durchgerechnetes Beispiel: welche Aufgabe dahintersteckt und wie man sie löst (mehrzeilig mit \n) */
  example: z.string().default(""),
  /** steht auf dem Formelblatt der Klausur */
  sheet: z.boolean().default(false),
});

export type Lecture = z.infer<typeof LectureSchema>;
export type ExamFormat = z.infer<typeof ExamFormatSchema>;
export type Subject = z.infer<typeof SubjectSchema>;
export type MCQuestion = z.infer<typeof MCQuestionSchema>;
export type TFQuestion = z.infer<typeof TFQuestionSchema>;
export type ShortQuestion = z.infer<typeof ShortQuestionSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type QuestionType = Question["type"];
export type Card = z.infer<typeof CardSchema>;
export type Case = z.infer<typeof CaseSchema>;
export type Paper = z.infer<typeof PaperSchema>;
export type LectureText = z.infer<typeof TextSchema>;
export type Framework = z.infer<typeof FrameworkSchema>;
export type Formula = z.infer<typeof FormulaSchema>;
export type Casebook = z.infer<typeof CasebookSchema>;
export type CalendarEntry = z.infer<typeof CalendarEntrySchema>;
export type Catalog = z.infer<typeof CatalogSchema>;
export type Semester = Catalog[number]["semesters"][number];
export type CalcResult = z.infer<typeof CalcResultSchema>;
export type Basis = z.infer<typeof BasisSchema>;
export type Step = z.infer<typeof StepSchema>;
export type Table = z.infer<typeof TableSchema>;
export type Outline = z.infer<typeof OutlineSchema>;
export type OutlineBlock = z.infer<typeof OutlineBlockSchema>;
export type OutlineItem = z.infer<typeof OutlineItemSchema>;

export type SubjectContent = {
  subject: Subject;
  questions: Question[];
  cards: Card[];
  cases: Case[];
  papers: Paper[];
};

/** Leichte Übersicht für Dashboard/Readiness, ohne Fragetexte. */
/** Ein Fach, wie es die öffentliche Website zeigt (Name und Umfang). */
export type SiteSubject = { id: string; name: string; icon: string; color: string; chapters: number; questions: number; cards: number; exams: number };

export type SubjectSummary = {
  subject: Subject;
  /** ohne paperOnly-Fragen; calc = Rechenaufgabe mit automatisch geprüften Ergebnissen; checkup = Check-up-Fragen vom Ende der Vorlesung; mcSet = Multiple-Choice-Set des Kapitels; quiz = Quiz des Kapitels; tutorial = Übungsblatt-Aufgabe */
  items: { id: string; type: QuestionType; lecture: string; calc: boolean; checkup: boolean; mcSet: boolean; quiz: boolean; tutorial: boolean }[];
  cards: { id: string; lecture: string; deck?: string }[];
  /** Kapitel, für die ein Lesetext hinterlegt ist */
  texts: string[];
  /** Kapitel, für die Framework-Steckbriefe hinterlegt sind */
  frameworks: string[];
  /** Kapitel, für die eine Formelübersicht hinterlegt ist */
  formulas: string[];
  /** Anzahl der Fälle in der Case-Study-Sammlung (casebook.json) */
  casebook: number;
  /** Probeklausuren (nur Kopfdaten) */
  papers: { id: string; title: string; points: number; kind: Paper["origin"]["kind"]; minutes: number; questions: string[] }[];
  /** Fragen aus den Probeklausuren (auch paperOnly), je einmal – für „Klausuraufgaben“ je Kapitel */
  paperItems: { id: string; lecture: string }[];
};

/** Prüft Querverweise, die zod allein nicht sieht. Gibt Fehlermeldungen zurück. */
export function checkContent({ subject, questions, cards, cases, papers }: SubjectContent): string[] {
  const errors: string[] = [];
  const lectures = new Set(subject.lectures.map((l) => l.id));
  const caseIds = new Set(cases.map((c) => c.id));
  if (caseIds.size !== cases.length) errors.push("doppelte Fall-ids");
  const seen = new Set<string>();

  for (const item of [...questions, ...cards]) {
    if (seen.has(item.id)) errors.push(`doppelte id "${item.id}"`);
    seen.add(item.id);
    if (!lectures.has(item.lecture)) errors.push(`${item.id}: unbekannte Vorlesung "${item.lecture}"`);
  }

  const questionIds = new Set(questions.map((q) => q.id));
  if (new Set(papers.map((p) => p.id)).size !== papers.length) errors.push("doppelte Klausur-ids");
  for (const p of papers) {
    if (p.origin.kind === "altklausur" && !p.origin.exam) errors.push(`${p.id}: Nachbau ohne Vorlage (origin.exam)`);
    const ids = paperItems(p).map((i) => i.q);
    if (new Set(ids).size !== ids.length) errors.push(`Klausur ${p.id}: Frage doppelt`);
    for (const q of ids) if (!questionIds.has(q)) errors.push(`Klausur ${p.id}: unbekannte Frage "${q}"`);
  }

  const inPapers = new Set(papers.flatMap((p) => paperItems(p).map((i) => i.q)));
  for (const q of questions) {
    if (q.paperOnly && !inPapers.has(q.id) && !q.extra) errors.push(`${q.id}: paperOnly, aber in keiner Probeklausur`);
    if (q.extra && !q.paperOnly) errors.push(`${q.id}: Zusatzaufgabe muss paperOnly sein`);
    if (q.original && !q.extra) errors.push(`${q.id}: original nur für Aufgaben außerhalb der Probeklausuren (extra)`);
    if (q.original && q.basis[0]?.kind !== "exam") errors.push(`${q.id}: Originalaufgabe braucht als erste Grundlage die Klausur`);
    if (q.extra && inPapers.has(q.id)) errors.push(`${q.id}: Zusatzaufgabe steht schon in einer Probeklausur`);
    if (q.tutorial && (q.quiz || q.mcSet || q.paperOnly)) errors.push(`${q.id}: tutorial nicht zusammen mit quiz, mcSet oder paperOnly`);
    if (q.tutorial && !q.basis[0]?.source) errors.push(`${q.id}: Übungsblatt-Aufgabe braucht basis (Quelle für die Aufgaben-Tabelle)`);
    if (q.quiz && subject.quizTable && !q.basis[0]?.source) errors.push(`${q.id}: quizTable braucht basis bei jeder Quizfrage`);
    if (q.case && !caseIds.has(q.case)) errors.push(`${q.id}: unbekannter Fall "${q.case}"`);
    if (q.type !== "mc") continue;
    if (q.single && q.correct.length !== 1) errors.push(`${q.id}: single braucht genau eine richtige Option`);
    const optionIds = new Set(q.options.map((o) => o.id));
    if (optionIds.size !== q.options.length) errors.push(`${q.id}: doppelte Options-ids`);
    for (const c of q.correct) {
      if (!optionIds.has(c)) errors.push(`${q.id}: correct enthält unbekannte Option "${c}"`);
    }
  }

  if (subject.draft) return errors;
  const count = (t: QuestionType) => questions.filter((q) => q.type === t && !q.paperOnly).length;
  const f = subject.examFormat;
  if (count("short") < f.short || count("mc") < f.mc || count("tf") < f.tf) {
    errors.push(
      `zu wenige Fragen für die Simulation (braucht ${f.short} short / ${f.mc} mc / ${f.tf} tf, ` +
        `hat ${count("short")} / ${count("mc")} / ${count("tf")})`,
    );
  }
  return errors;
}

/** Eigenes Set mit eigenem Übungsmodus (Multiple-Choice-Set, Quiz, Übungsblätter) – nicht in „Üben“, Kapiteltest und Prüfungssimulation. */
export function inOwnSet(q: { mcSet: boolean; quiz: boolean; tutorial?: boolean }): boolean {
  return q.mcSet || q.quiz || !!q.tutorial;
}

/** Alle Fragen einer Probeklausur in Reihenfolge, mit Teil, Aufgabe und Teilfrage-Buchstabe. */
export function paperItems(p: Paper) {
  return p.parts.flatMap((part, pi) =>
    part.sections.flatMap((section, si) =>
      section.items.map((item, ii) => ({
        ...item,
        part: pi,
        section: si,
        /** a), b), … bei Aufgaben mit mehreren Teilfragen; 1), 2), … bei Aussagen ohne Aufgabentitel */
        letter: section.items.length < 2 ? "" : section.title ? String.fromCharCode(97 + ii) : String(ii + 1),
      })),
    ),
  );
}
