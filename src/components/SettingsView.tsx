"use client";

import { Check, Clock, Download, KeyRound, Minus, Plus, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { APP_NAME } from "@/config";
import { setGeminiKey, useGeminiKey } from "@/lib/grade";
import { exportData, useApp, useHydrated } from "@/lib/store";
import { resetProgress } from "@/lib/account";
import { formatDuration, usageStats } from "@/lib/usage";
import { useNow } from "@/lib/useNow";
import { dayKey } from "@/lib/utils";
import { AccountSettings } from "./AccountSettings";
import { FunSettings } from "./FunSettings";
import { ThemeChoice } from "./Header";
import { OriginalsUpload } from "./Originals";
import { ReminderSettings } from "./ReminderSettings";
import { Button, Skeleton } from "./ui";

export function SettingsView() {
  const hydrated = useHydrated();
  const dailyGoal = useApp((s) => s.dailyGoal);
  const setDailyGoal = useApp((s) => s.setDailyGoal);
  const importData = useApp((s) => s.importData);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);

  if (!hydrated) return <Skeleton className="h-96" />;

  const download = () => {
    const blob = new Blob([exportData()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mockbird-backup-${dayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg("Backup heruntergeladen.");
  };

  const upload = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (!window.confirm("Aktuellen Fortschritt durch das Backup ersetzen?")) return;
      setMsg(importData(data) ? "Backup importiert." : `Die Datei ist kein ${APP_NAME}-Backup.`);
    } catch {
      setMsg("Die Datei konnte nicht gelesen werden.");
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="display text-4xl sm:text-5xl">Einstellungen</h1>

      <AccountSettings />

      <UsageCard />

      <section className="card p-6">
        <h2 className="text-lg font-semibold">Tagesziel</h2>
        <p className="text-sm text-muted">Fragen und Karten pro Tag</p>
        <div className="mt-4 flex items-center gap-3">
          <Button variant="secondary" className="size-11 px-0" onClick={() => setDailyGoal(dailyGoal - 5)} aria-label="weniger">
            <Minus className="size-4" />
          </Button>
          <span className="display w-20 text-center text-4xl tabular-nums">{dailyGoal}</span>
          <Button variant="secondary" className="size-11 px-0" onClick={() => setDailyGoal(dailyGoal + 5)} aria-label="mehr">
            <Plus className="size-4" />
          </Button>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="text-lg font-semibold">Darstellung</h2>
        <p className="mb-4 text-sm text-muted">Gilt nur auf diesem Gerät</p>
        <ThemeChoice />
      </section>

      <ReminderSettings />

      <FunSettings />

      <AiSettings />

      <OriginalsUpload />

      <section className="card divide-y divide-line">
        <div className="p-6">
          <h2 className="text-lg font-semibold">Backup</h2>
          <p className="text-sm text-muted">Fortschritt als Datei sichern oder wiederherstellen</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={download}>
              <Download className="size-4" /> Exportieren
            </Button>
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload className="size-4" /> Importieren
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void upload(f);
                e.target.value = "";
              }}
            />
          </div>
          {msg && <p className="mt-3 text-sm text-ink-2">{msg}</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-6">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">Zurücksetzen</h2>
            <p className="text-sm text-muted">XP, Streak und Lernstand auf allen Geräten löschen</p>
          </div>
          <Button
            variant="secondary"
            className="text-bad"
            onClick={() => {
              if (!window.confirm("Wirklich den gesamten Fortschritt löschen – auf allen Geräten? Das lässt sich nicht rückgängig machen.")) return;
              resetProgress()
                .then(() => setMsg("Fortschritt zurückgesetzt."))
                .catch((e: Error) => setMsg(`Zurücksetzen fehlgeschlagen: ${e.message}`));
            }}
          >
            <Trash2 className="size-4" /> Löschen
          </Button>
        </div>
      </section>
    </div>
  );
}

function AiSettings() {
  const saved = useGeminiKey();
  const [input, setInput] = useState("");

  return (
    <section className="card p-6">
      <h2 className="text-lg font-semibold">KI-Bewertung <span className="text-sm font-normal text-muted">· optional</span></h2>
      <p className="text-sm text-muted">
        Kurzantworten von Google Gemini bewerten lassen – mit kostenlosem Key aus{" "}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="font-medium text-accent underline">
          Google AI Studio
        </a>
        . Bleibt nur in diesem Browser.
      </p>
      {saved ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-good">
            <Check className="size-4" /> Aktiv (Key …{saved.slice(-4)})
          </span>
          <Button variant="ghost" onClick={() => setGeminiKey("")}>
            Entfernen
          </Button>
        </div>
      ) : (
        <form
          className="mt-4 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setGeminiKey(input);
            setInput("");
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            type="password"
            autoComplete="off"
            placeholder="API-Key einfügen"
            className="h-11 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-4 text-sm outline-none focus:border-accent"
          />
          <Button type="submit" variant="secondary" disabled={!input.trim()}>
            <KeyRound className="size-4" /> Speichern
          </Button>
        </form>
      )}
    </section>
  );
}

/** Lernzeit: aktiv in der App verbrachte Zeit, über alle Geräte (siehe usage.ts). */
function UsageCard() {
  const counters = useApp((s) => s.counters);
  const now = useNow();
  const u = usageStats(counters, now);
  const since = u.since ? new Date(`${u.since}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }) : null;

  return (
    <section className="card p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Clock className="size-5 text-muted" /> Lernzeit
      </h2>
      <p className="text-sm text-muted">
        Aktiv in der App verbrachte Zeit, über alle Geräte{since ? ` · gemessen seit ${since}` : ""}
      </p>
      <p className="display mt-4 text-4xl tabular-nums sm:text-5xl">{formatDuration(u.total)}</p>
      <p className="text-sm text-muted">insgesamt</p>
      <div className="mt-5 grid grid-cols-3 gap-3">
        {(
          [
            ["Heute", u.today],
            ["Diese Woche", u.week],
            ["Ø pro Lerntag", u.days ? u.total / u.days : 0],
          ] as const
        ).map(([label, sec]) => (
          <div key={label} className="rounded-2xl bg-surface-2 p-3">
            <p className="text-lg font-semibold tabular-nums">{formatDuration(sec)}</p>
            <p className="text-xs text-muted">{label}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">Gezählt wird, solange die App offen ist und du etwas tust – nach 5 Minuten ohne Eingabe pausiert die Messung (außer während einer laufenden Klausur oder des Fokus-Timers).</p>
    </section>
  );
}
