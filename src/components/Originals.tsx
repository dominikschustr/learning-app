"use client";

import { Download, FileDown, Loader2, Upload } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatSize, loadOriginal, missingOriginals, originalFilename, originalsFor, ORIGINALS, uploadOriginals, type Original } from "@/lib/originals";
import type { Paper, SubjectContent } from "@/lib/schema";
import { Button } from "./ui";

/** Knöpfe zum Herunterladen der Original-Klausur (nur bei Klausuren, zu denen das Original vorliegt). */
export function OriginalDownloads({ subject, paper }: { subject: SubjectContent["subject"]; paper: Paper }) {
  const files = originalsFor(subject.id, paper.id);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!files.length) return null;

  const download = async (o: Original) => {
    setBusy(o.label);
    setError(null);
    try {
      const url = URL.createObjectURL(await loadOriginal(o));
      const a = document.createElement("a");
      a.href = url;
      a.download = originalFilename(subject.name, paper.title, o.label);
      a.click();
      // Safari liest die Datei erst nach dem Klick
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(e instanceof TypeError ? "Keine Verbindung. Bitte versuch es noch einmal." : (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-5 border-t border-line pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 inline-flex items-center gap-1.5 text-sm font-semibold">
          <FileDown className="size-4 text-muted" /> Original
        </span>
        {files.map((o) => (
          <button
            key={o.label}
            type="button"
            disabled={busy !== null}
            onClick={() => void download(o)}
            aria-label={`Original herunterladen: ${paper.title}, ${o.label} (PDF, ${formatSize(o.size)})`}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line px-3 text-sm font-medium text-ink-2 transition hover:bg-surface-2 disabled:opacity-60"
          >
            {busy === o.label ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            {o.label} <span className="text-xs text-muted">PDF · {formatSize(o.size)}</span>
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-bad">
          {error}
        </p>
      )}
    </div>
  );
}

const noSubscribe = () => () => undefined;

/** Originale hochladen – nur sichtbar unter /settings/?originale=1 (siehe README). */
export function OriginalsUpload() {
  const show = useSyncExternalStore(noSubscribe, () => new URLSearchParams(window.location.search).has("originale"), () => false);
  return show ? <UploadCard /> : null;
}

function UploadCard() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [missing, setMissing] = useState<Original[] | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    missingOriginals()
      .then(setMissing)
      .catch((e: Error) => setMsg(e.message));
  }, []);

  const upload = async (files: File[]) => {
    setMsg(null);
    setProgress(`0 von ${files.length}`);
    try {
      const r = await uploadOriginals(files, (n) => setProgress(`${n} von ${files.length}`));
      setMsg(
        `${r.uploaded} ${r.uploaded === 1 ? "Datei" : "Dateien"} hochgeladen.${r.unknown.length ? ` Nicht in der Liste, übersprungen: ${r.unknown.join(", ")}` : ""}`,
      );
    } catch (e) {
      setMsg(`Hochladen abgebrochen: ${(e as Error).message}`);
    } finally {
      setProgress(null);
      await missingOriginals().then(setMissing).catch(() => undefined);
    }
  };

  return (
    <section className="card p-6">
      <h2 className="text-lg font-semibold">Original-Klausuren hochladen</h2>
      <p className="text-sm text-muted">
        Wähle alle PDFs aus dem Ordner „Originale“ aus. Herunterladen können sie danach alle, die angemeldet sind.
      </p>
      <p className="mt-3 text-sm text-ink-2">
        {missing === null
          ? "Stand wird geprüft …"
          : missing.length === 0
            ? `Alle ${ORIGINALS.length} Dateien sind hochgeladen.`
            : `${ORIGINALS.length - missing.length} von ${ORIGINALS.length} Dateien sind hochgeladen.`}
      </p>
      <Button className="mt-4" disabled={progress !== null} onClick={() => fileRef.current?.click()}>
        {progress ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
        {progress ? `Lädt hoch: ${progress}` : "PDFs auswählen"}
      </Button>
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          if (files.length) void upload(files);
          e.target.value = "";
        }}
      />
      {msg && (
        <p role="status" className="mt-3 text-sm text-ink-2">
          {msg}
        </p>
      )}
    </section>
  );
}
