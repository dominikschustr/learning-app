# Inhalte und neue Fächer

Jedes Fach ist ein Ordner unter `content/subjects/<id>/`. Code muss für ein neues Fach nicht geändert werden.

```
content/subjects/<id>/
  subject.json        Name, Kürzel, Farbe, Kapitel, Prüfungsformat
  sources/            Vorlesungsdokumente (.docx) – Grundlage für Fragen, Karten und Lesetexte
  questions/<kap>.json  Übungs- und Prüfungsfragen je Kapitel
  cards/<kap>.json      Karteikarten je Kapitel
  texts/<kap>.json      Lesetext je Kapitel (optional, aus sources/ erzeugt)
```

## Neues Fach in 5 Schritten

1. **Anlegen:** `npm run new-subject -- corporate-finance "Corporate Finance" CF` und die ID in
   `content/catalog.json` beim passenden Semester eintragen (sonst schlägt der Build fehl)
   (id nur `a-z`, `0-9`, `-`; Kürzel höchstens 4 Zeichen). Das Fach startet als **Entwurf**
   (`"draft": true`): Es wird geprüft, erscheint aber noch nicht in der App.
2. **Dokumente ablegen:** Vorlesungsdokumente nach `sources/`. Am einfachsten beginnt der Dateiname mit
   der Kapitel-id, z. B. `l01 Einführung.docx`, `l02 Kapitalkosten.docx`.
3. **`subject.json` ausfüllen:** Kapitel (`lectures`), Beschreibung, Prüfungsformat (`examFormat`:
   Dauer in Minuten und Anzahl Kurzantwort-, Multiple-Choice- und Wahr/Falsch-Fragen der echten Prüfung).
4. **Fragen und Karten erstellen lassen**, z. B. mit diesem Auftrag an Claude:
   > Erstelle für das Fach `corporate-finance` aus den Dokumenten in `sources/` je Kapitel Fragen und
   > Karteikarten nach content/README.md und dem Beispiel management-control. Erzeuge die Lesetexte mit
   > `python3 scripts/import_texts.py corporate-finance`, prüfe mit `npm test` und setze danach `"draft": false`.
5. **Veröffentlichen:** `"draft": false`, `npm test`, committen und auf `main` pushen. GitHub baut die Seite
   neu, nach ca. 2 Minuten ist das Fach online.

Tipp: Pro Kapitel etwa 6–10 Multiple Choice, 5–8 Wahr/Falsch, 1–3 Kurzantworten und 8–15 Karteikarten.
Für die Prüfungssimulation braucht ein sichtbares Fach mindestens so viele Fragen jeder Art, wie
`examFormat` verlangt – sonst bricht `npm test` mit einer genauen Meldung ab.

## Formate

`subject.json`

```json
{
  "id": "corporate-finance",
  "name": "Corporate Finance",
  "short": "CF",
  "color": "#16865B",
  "icon": "trending-up",
  "description": "Klausur: Kapitalkosten, Bewertung, Kapitalstruktur.",
  "draft": false,
  "lectures": [
    { "id": "l01", "title": "L01 · Einführung" },
    { "id": "l02", "title": "L02 · Kapitalkosten" }
  ],
  "examFormat": { "name": "Klausur", "minutes": 60, "short": 1, "mc": 10, "tf": 5 }
}
```

`icon` – Symbol des Fachs, ein Name aus `src/components/Icon.tsx`. `description` ist ein neutraler Satz zum Inhalt,
ohne Termine, Kurscodes oder Namen: Die App nutzen auch andere.

Klausurtermine stehen nicht im Fach; jede Person trägt ihren auf der Fachseite ein. Daraus entstehen der Countdown und der
**Prüfungsplan**: alle Klausuren nach Datum, mit Priorität und Anteil der Lernzeit heute (was bis 85 % Readiness fehlt,
geteilt durch die verbleibenden Tage). Prüfungen ohne eigenes Fach in der App stehen in `content/calendar.json`
(`[{ "name": "Human Resource", "date": "2026-11-26" }]`) und erscheinen nur im Plan.

`questions/l01.json` – drei Fragetypen, ids im ganzen Fach eindeutig, `lecture` = Kapitel-id:

```json
[
  {
    "type": "mc", "id": "mc-l01-01", "lecture": "l01", "difficulty": 2,
    "prompt": "Welche Aussagen sind richtig?",
    "options": [{ "id": "a", "text": "…" }, { "id": "b", "text": "…" }, { "id": "c", "text": "…" }],
    "correct": ["a", "c"],
    "explanation": "Why a and c are correct."
  },
  { "type": "tf", "id": "tf-l01-01", "lecture": "l01", "statement": "…", "answer": false, "explanation": "…" },
  {
    "type": "short", "id": "sa-l01-01", "lecture": "l01", "verb": "define",
    "prompt": "Define …", "modelAnswer": "…", "keyPoints": ["Kernpunkt 1", "Kernpunkt 2"]
  }
]
```

`difficulty` 1–3 (3 gibt Bonus-XP), `verb` ist `define`, `state`, `explain` oder `calculate`.
MC-Fragen mit `"single": true` sind Single Choice (genau eine richtige Option, Radio-Buttons).
Fragen mit `"checkup": true` stammen aus dem Check-up-Quiz am Ende einer Vorlesung. Hat ein Fach solche Fragen,
bekommen Fach- und Kapitelseite die Kachel „Check-up-Fragen“, die nur diese Fragen übt (`practice?mode=checkup`).
Fragen mit `"quiz": true` sind das Quiz eines Kapitels (z. B. `questions/quiz-t2.json`): Kachel „Quiz“ auf Fach- und
Kapitelseite (`practice?mode=quiz`), immer alle Fragen in der Reihenfolge der Datei. Wie Fragen mit `"mcSet": true`
kommen sie nicht in „Üben“, Kapiteltest und Prüfungssimulation.

MC-Optionen werden überall gemischt, auch in Quiz und Probeklausuren. Sammeloptionen wie „None of the above“ oder
„All statements are false“ behalten ihren Platz. Erklärungen nennen deshalb den Inhalt einer Option, nie „(b)“ oder
„statement 2“. `"shuffle": false` nur, wenn die Reihenfolge wirklich fest sein muss.

Mit `"quizNote"` in `subject.json` bekommt die Quiz-Kachel eine Zusatzzeile (Accounting: „Aufgaben der Graded Quizzes“).
Mit `"quizTable": true` öffnet die Quiz-Kachel stattdessen eine **Aufgaben-Tabelle** (`/s/<fach>/tasks?set=quiz`) wie bei den
Klausuraufgaben: nach Kapitel, Fragetyp und Stand filtern, einzelne Aufgaben auswählen und üben, oder alle der Reihe nach.
Gruppiert wird nach Kapitel, die Position ist `basis[0].source · basis[0].ref` (Corporate Finance: „MyLab Test 3 · Question 1a“).

**Übungsblätter:** Fragen mit `"tutorial": true` (z. B. `questions/doc1.json`) bilden einen eigenen Bereich „Übungsblätter“
(Titel `tutorialLabel`, Zusatzzeile `tutorialNote` in `subject.json`) mit derselben Aufgaben-Tabelle (`?set=tutorial`). Sie kommen
nicht in „Üben“, Kapiteltest und Prüfungssimulation. Gruppiert wird nach `basis[0].source` – „Document 1 · Part 1 – Risk and Return“
wird zur Überschrift „Document 1“ mit dem Titel „Part 1 – Risk and Return“; `basis[0].ref` („Exercise 4 · Question 2“) ist die Position.

**Stand eines Fachs** (Prozent auf Startseite und Fachseite): Prognose aus den Übungsfragen (Sicherheit je Fragetyp,
gewichtet wie das Prüfungsformat). Hat das Fach Probeklausuren, zählen sie zu 30 % mit – je Klausur der Anteil
bearbeiteter Aufgaben, egal ob als ganze Klausur geschrieben oder einzeln unter „Klausuraufgaben“ geübt.

`cases/l01.json` – optional: Fallbeschreibungen mit Tabellen wie in der Prüfung. Fragen verweisen mit
`"case": "<id>"` darauf; der Fall steht dann über der Frage, im Test folgen Fragen desselben Falls direkt
aufeinander, und die KI-Bewertung bekommt den Fall mitgeliefert.

```json
[{
  "id": "viu-chips", "title": "Value-in-use: chips",
  "text": ["Absatz 1 …", "Absatz 2 …"],
  "tables": [{ "caption": "optional", "head": ["", "Version A", "Version B"], "rows": [["Visitors", "20,000", "20,000"]] }]
}]
```

`exams/*.json` – optional: feste **Probeklausuren** im Aufbau der echten Prüfung. Hat ein Fach Probeklausuren,
ersetzen sie den zufällig gezogenen Abschlusstest (Kapiteltests bleiben). Jede Klausur besteht aus Teilen, die
Teile aus Aufgaben, die Aufgaben aus Fragen (ids aus `questions/`) mit Punkten. Bewertet wird nach Punkten:
True/False und Multiple Choice ganz oder gar nicht, Kurzantworten anteilig nach der Bewertung.

```json
[{
  "id": "mock-2526", "title": "2025/26 mock exam", "subtitle": "…", "minutes": 90,
  "parts": [
    { "title": "Part A – True/false questions", "instructions": "[2 points in total]",
      "sections": [{ "items": [{ "q": "tf-s01-03", "points": 0.25 }] }] },
    { "title": "Part B – Short exercises", "instructions": "[10 points in total]",
      "sections": [{ "title": "Exercise 1 – Regression", "items": [{ "q": "mc-s09-01", "points": 0.5 }, { "q": "mc-s09-02", "points": 1 }] }] }
  ]
}]
```

**Titel** (für alle Fächer gleich, ein Test prüft es): Echte Klausuren heißen nach dem Jahr, `2024 exam` oder
`2024/25 exam`, Varianten mit Zusatz: `2025 exam (midterm)`, `… (resit)`. Offizielle Probeklausuren des Kurses (Mock,
Practice oder Sample Exam der Lehrenden) heißen `2025/26 mock exam`, ebenfalls mit Zusatz, wo nötig. Selbst erstellte
heißen fortlaufend `Concept mock exam 1`, `2`, `3`. Die Reihenfolge in der App ergibt sich aus dem Titel (neueste zuerst, dann die eigenen).

Aufgaben mit mehreren Fragen werden a), b), … nummeriert, Aussagen ohne Aufgabentitel 1), 2), ….

**Kreuz-Matrizen** (z. B. ein O/CPV-Framework): Enthält eine Falltabelle nur kurze Zellen (höchstens 3 Zeichen, etwa „×“)
neben langen Zeilentiteln, brechen die Zeilentitel um und die Kreuze stehen mittig. Spaltenköpfe dann kurz halten
(„O1“, „O2“ …) und die ausgeschriebenen Ziele in den Falltext schreiben. Beispiel: Management Control, `cases/p2.json`.

Die Reihenfolge der Teile im zufälligen Abschlusstest legt `examFormat.order` fest (Standard `["short", "mc", "tf"]`,
Marketing z. B. `["tf", "mc", "short"]` wie die echte Klausur).

`frameworks/l01.json` – optional: **Framework-Steckbriefe** zum Auswendiglernen. Hat ein Fach welche, bekommt es die Seite
„Framework-Übersicht“ (mit Abfrage-Modus, der die Bausteine verdeckt) und jedes betroffene Kapitel eine Kachel dorthin.

```json
[{
  "id": "five-forces", "lecture": "l01", "name": "Five Forces", "origin": "Porter",
  "purpose": "How attractive is the industry?",
  "parts": [{ "label": "Rivalry", "points": ["Low growth", "High fixed costs"] }],
  "apply": ["Rate each force with case facts"], "pitfalls": ["Growth ≠ attractiveness"],
  "example": "Vacuum cleaners (Dyson case) …"
}]
```

Diagrammtypen für `visual.type`: `forces`, `quad`, `flow`, `pillars`, `layers`, `letters`, `curve`, `valuechain`, `vrio`,
`versus`, `spectrum`, `hump`, `vertical` sowie (seit HR) `venn` (drei Kreise), `triangle` (Spannungsdreieck), `harvard`
(Harvard-Modell, 5 Bausteine), `branch` (Quelle → Stapel → Ziel, `marks[0]` = Kasten über der Quelle), `diamond`
(oben → zwei Seiten → unten), `expectancy` (Effort → Performance → Outcome) und `sliders` (Label „A vs B“ wird zu zwei Polen).
Die Bedeutung steht in `src/lib/schema.ts`.

**Folien-Look:** `"look": "slides"` und `"accent": "#FEC33F"` in `subject.json` lassen Framework-Übersicht und Lesetexte wie
die Vorlesungsfolien aussehen: Titelfolie je Kapitel, Folienblatt mit Rahmen in Lila und Titelbox in `accent`, Diagramme in
den Folienfarben. Die Folien bleiben auch im Dark Mode hell. Beispiel: HR.

Ein Fach kann auch ganz ohne Multiple Choice und True/False auskommen (`"mc": 0, "tf": 0` in `examFormat`, z. B. Strategy):
dann wird nur mit offenen Fragen geübt, Kapiteltests ziehen bis zu drei Kurzantworten, und die Blitzrunde entfällt.

**Rechenaufgaben:** Eine Kurzantwort mit `results` wird zur Rechenaufgabe. Je Ergebnis gibt es ein Eingabefeld; die App
prüft die Zahlen sofort und ohne KI (Toleranz: 0,5 % des Werts, mindestens 0,01, oder `tol` absolut) und zeigt danach
`modelAnswer` als Lösungsweg. Prozent werden als Prozentzahl hinterlegt (`13.8` mit `"unit": "%"`); `0.138` wird dann
ebenfalls als richtig erkannt. Beispiel: Corporate Finance.

```json
{
  "type": "short", "id": "cf-l4-01", "lecture": "l4", "verb": "calculate",
  "prompt": "rf = 3 %, market risk premium 6 %, beta 1.4. Required return?",
  "modelAnswer": "3% + 1.4 × 6% = 11.40%", "keyPoints": ["Required return 11.4 %"],
  "results": [{ "label": "Required return", "value": 11.4, "unit": "%" }]
}
```

`"paperOnly": true` – eine Frage erscheint nur in Probeklausuren, nicht beim Üben, in Kapiteltests, der Blitzrunde oder der
Readiness (z. B. der Multiple-Choice-Teil der Corporate-Finance-Klausur, während die Kapitel nur Rechenaufgaben haben).

`formulas/l01.json` – optional: **Formelübersicht**. Hat ein Fach welche, bekommt es die Seite „Formelübersicht“ (mit
Abfrage-Modus und Filter „Nur auswendig“) und jedes betroffene Kapitel eine Kachel „Formeln“. In `formula` werden `r_{E}`
bzw. `σ^{2}` tief- und hochgestellt; `sheet: true` heißt „steht auf dem Formelblatt der Klausur“.

```json
[{
  "id": "f-capm", "lecture": "l4", "name": "CAPM", "formula": "E(R_i) = r_f + β_i (E(R_M) − r_f)",
  "use": "Required return of any stock", "vars": ["E(R_M) − r_f = market risk premium"],
  "pitfall": "The premium, not E(R_M), multiplies beta.", "sheet": true
}]
```

**Grundlage und Lösungsweg** (alle Fragetypen, optional): `basis` nennt, woran sich eine Aufgabe orientiert – `kind` ist
`exam` (Altklausur, Midterm, Mock-Fragen), `slides` (Vorlesungsfolien), `case` (Übungsfall der Vorlesung), `quiz`
(Quiz der Vorlesung) oder `own` (selbst erstellte Aufgabe, z. B. „im Stil von Mock exam 2025/26, Exercise 1“; `source` dann
`"Custom question"`, die Anzeige zeigt nur `ref`). Die App zeigt
darüber „Orientiert an …“ und das Niveau (`difficulty` 1 = wie das Folien-Quiz, 2 = wie eine Einzelfrage der Klausur,
3 = wie ein ganzer Klausurteil). Kurzantworten und Multiple Choice können zusätzlich `steps` (Lösungsweg in Schritten:
`title`, Begründung `why`, Rechenzeilen `lines`, optional `table`, Ergebnis `result`) und `pitfalls` (typische Fehler)
haben; dann ersetzt der Lösungsweg die Musterlösung in der Anzeige. `modelAnswer` bleibt Pflicht (Grundlage der KI-Bewertung).

```json
{
  "basis": [{ "kind": "exam", "source": "Past exam 2024", "ref": "Part 2 – Impairment" }, { "kind": "case", "source": "Exercise T3", "ref": "Case 5 – Porto" }],
  "steps": [{ "title": "Goodwill first", "why": "IAS 36: …", "lines": ["Goodwill 200,000 → 0"], "result": "Remaining loss 70,000" }],
  "pitfalls": ["Taking the LOWER of value in use and fair value less costs to sell"]
}
```

**Gegliederte Musterlösung** (Kurzantworten, optional): `outline` ersetzt in der Anzeige den Fließtext `modelAnswer` durch
Abschnitte mit passender Grafik; der Fließtext bleibt Pflicht (KI-Bewertung) und ist darunter ausklappbar. Beide müssen
inhaltlich übereinstimmen. Je Abschnitt ein `layout`: `cards`, `rows`, `letters` (PESTEL), `flow`, `quad` (ERRC, Ansoff),
`forces` (`level` 1–3), `vrio` (`vrio` je Frage y/p/n/-, Ergebnis in `tag`), `lifecycle` (`level` = Phase 1–5) und `map`
(`at` = [x, y] in Prozent). `tone` färbt einen Baustein (`good`, `bad`, `warn`), `pros`/`cons` sind Vor- und Nachteile,
`**fett**` hebt Schlüsselbegriffe hervor. Beispiel: Strategy (alle offenen Fragen).

```json
"outline": {
  "blocks": [{ "layout": "letters", "title": "Fostering factors", "items": [
    { "label": "Social", "tone": "good", "points": ["Growing awareness of mental health, accelerated by **Covid-19**."] }
  ] }],
  "conclusion": "What matters is which incumbent is prepared for the factor."
}
```

`cards/l01.json`

```json
[{ "id": "c-l01-01", "lecture": "l01", "front": "Begriff", "back": "Erklärung" }]
```

Die genauen Regeln stehen in `src/lib/schema.ts`; `npm test` meldet Fehler mit Datei und Grund.
