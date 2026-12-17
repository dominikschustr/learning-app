/**
 * Original-Klausuren zum Herunterladen: liest den Ordner Originale/ (nicht im Git) und schreibt
 * - content/originals.json: welche Datei zu welcher Klausur gehört und aus welchen Stücken sie besteht
 * - firestore.rules: die Liste der erlaubten Stücke (zwischen den Markierungen)
 *
 * Dateiname: <fach>__<klausur-id>__<Bezeichnung>.pdf, z. B. accounting__exam-2024__Klausur.pdf
 * Die PDFs selbst kommen nicht ins Repo (öffentlich!), sondern über Einstellungen → ?originale=1 nach Firestore.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

/** Stückgröße: ein Firestore-Dokument fasst höchstens 1 MiB. Muss zu CHUNK in src/lib/originals.ts passen. */
const CHUNK = 900_000;
const root = new URL("../", import.meta.url);
const dir = new URL("Originale/", root);

/** Bezeichnungen aus den (deutschen) Dateinamen → Anzeige in der App */
const LABELS = { Klausur: "Exam", "Klausur mit Lösungen": "Exam with solutions", Lösungen: "Solutions", "Folien mit Lösungen": "Slides with solutions" };
const order = (label) => (label.startsWith("Exam") ? 0 : 1);
const files = readdirSync(dir)
  .filter((f) => f.toLowerCase().endsWith(".pdf"))
  .map((f) => {
    const m = f.normalize("NFC").match(/^([a-z0-9-]+)__([a-z0-9-]+)__(.+)\.pdf$/i);
    if (!m) throw new Error(`Dateiname passt nicht zu <fach>__<klausur-id>__<Bezeichnung>.pdf: ${f}`);
    const data = readFileSync(new URL(encodeURIComponent(f), dir));
    const chunks = [];
    for (let i = 0; i < data.length; i += CHUNK) chunks.push(createHash("sha256").update(data.subarray(i, i + CHUNK)).digest("hex"));
    return { subject: m[1], paper: m[2], label: LABELS[m[3]] ?? m[3], size: data.length, chunks };
  })
  .sort(
    (a, b) =>
      a.subject.localeCompare(b.subject) || a.paper.localeCompare(b.paper) || order(a.label) - order(b.label) || a.label.localeCompare(b.label),
  );

writeFileSync(new URL("content/originals.json", root), `${JSON.stringify(files, null, 2)}\n`);

const rulesFile = new URL("firestore.rules", root);
const rules = readFileSync(rulesFile, "utf8");
// dazu ein künstliches Stück in voller Größe, mit dem tests/firestore.test.ts das Hochladen prüft (die PDFs fehlen in GitHub Actions)
const testChunk = createHash("sha256").update(Uint8Array.from({ length: CHUNK }, (_, i) => i % 251)).digest("hex");
const ids = [...new Set([...files.flatMap((f) => f.chunks), testChunk])].sort();
const next = rules.replace(
  /(\/\/ originals:start\n)[\s\S]*?( *\/\/ originals:end)/,
  (_, start, end) => `${start}${ids.map((id) => `        '${id}'`).join(",\n")}\n${end}`,
);
if (!next.includes(ids[0])) throw new Error("Markierungen originals:start/originals:end fehlen in firestore.rules");
writeFileSync(rulesFile, next);

const mb = files.reduce((s, f) => s + f.size, 0) / 1e6;
console.log(`${files.length} Dateien, ${ids.length - 1} Stücke, ${mb.toFixed(1)} MB`);
