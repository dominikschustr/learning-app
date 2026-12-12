import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { loadAllContent } from "@/lib/content";
import type { Paper } from "@/lib/schema";
import { CHUNK, formatSize, originalFilename, ORIGINALS, originalsFor, splitFile } from "@/lib/originals";

describe("Original-Klausuren", () => {
  it("gehören zu einer Altklausur der App und sind eindeutig bezeichnet", () => {
    const papers = new Map<string, Paper>(loadAllContent().flatMap((c) => c.papers.map((p) => [`${c.subject.id}/${p.id}`, p] as const)));
    const seen = new Set<string>();
    for (const o of ORIGINALS) {
      const key = `${o.subject}/${o.paper}`;
      expect(papers.get(key)?.origin.kind, key).toBe("altklausur");
      expect(seen.has(`${key}/${o.label}`), key).toBe(false);
      seen.add(`${key}/${o.label}`);
      expect(o.chunks, key).toHaveLength(Math.ceil(o.size / CHUNK));
    }
  });

  it("stehen vollständig in firestore.rules (sonst `npm run originals` ausführen)", () => {
    const rules = fs.readFileSync("firestore.rules", "utf8");
    for (const id of ORIGINALS.flatMap((o) => o.chunks)) expect(rules).toContain(`'${id}'`);
  });

  it("PDFs selbst liegen nicht im öffentlichen Teil des Projekts", () => {
    const pdfs = ["public", "content", "src"].flatMap((d) =>
      (fs.readdirSync(d, { recursive: true }) as string[]).filter((f) => f.toLowerCase().endsWith(".pdf")),
    );
    expect(pdfs).toEqual([]);
    expect(fs.readFileSync(".gitignore", "utf8")).toContain("\nOriginale/\n");
  });

  it("Klausur steht vor den Lösungen", () => {
    expect(originalsFor("accounting", "exam-2024").map((o) => o.label)).toEqual(["Klausur", "Lösungen"]);
    expect(originalsFor("accounting", "concept-a")).toEqual([]);
  });

  it("zerlegt Dateien in Stücke mit Prüfsumme", async () => {
    const parts = await splitFile(new Uint8Array(CHUNK + 3));
    expect(parts.map((p) => p.data.length)).toEqual([CHUNK, 3]);
    expect(parts[1].id).toBe("709e80c88487a2411e1ee4dfb9f22a861492d20c4765150c0c794abd70f8147c");
  });

  it("Dateiname und Größe", () => {
    expect(originalFilename("Accounting", "Final exam 2023/24 · Group A", "Klausur")).toBe("Accounting - Final exam 2023-24 · Group A - Klausur.pdf");
    expect(formatSize(142_300)).toBe("142 KB");
    expect(formatSize(5_153_481)).toBe("5,2 MB");
  });
});
