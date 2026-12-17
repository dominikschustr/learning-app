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
    setMsg("Backup downloaded.");
  };

  const upload = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      if (!window.confirm("Replace your current progress with this backup?")) return;
      setMsg(importData(data) ? "Backup imported." : `This file is not a ${APP_NAME} backup.`);
    } catch {
      setMsg("The file couldn’t be read.");
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="display text-4xl sm:text-5xl">Settings</h1>

      <AccountSettings />

      <UsageCard />

      <section className="card p-6">
        <h2 className="text-lg font-semibold">Daily goal</h2>
        <p className="text-sm text-muted">Questions and cards per day</p>
        <div className="mt-4 flex items-center gap-3">
          <Button variant="secondary" className="size-11 px-0" onClick={() => setDailyGoal(dailyGoal - 5)} aria-label="less">
            <Minus className="size-4" />
          </Button>
          <span className="display w-20 text-center text-4xl tabular-nums">{dailyGoal}</span>
          <Button variant="secondary" className="size-11 px-0" onClick={() => setDailyGoal(dailyGoal + 5)} aria-label="more">
            <Plus className="size-4" />
          </Button>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="text-lg font-semibold">Appearance</h2>
        <p className="mb-4 text-sm text-muted">Applies to this device only</p>
        <ThemeChoice />
      </section>

      <ReminderSettings />

      <FunSettings />

      <AiSettings />

      <OriginalsUpload />

      <section className="card divide-y divide-line">
        <div className="p-6">
          <h2 className="text-lg font-semibold">Backup</h2>
          <p className="text-sm text-muted">Save your progress to a file or restore it</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={download}>
              <Download className="size-4" /> Export
            </Button>
            <Button variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload className="size-4" /> Import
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
            <h2 className="text-lg font-semibold">Reset</h2>
            <p className="text-sm text-muted">Delete XP, streak and progress on all devices</p>
          </div>
          <Button
            variant="secondary"
            className="text-bad"
            onClick={() => {
              if (!window.confirm("Really delete all your progress on all devices? This can’t be undone.")) return;
              resetProgress()
                .then(() => setMsg("Progress reset."))
                .catch((e: Error) => setMsg(`Reset failed: ${e.message}`));
            }}
          >
            <Trash2 className="size-4" /> Delete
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
      <h2 className="text-lg font-semibold">AI grading <span className="text-sm font-normal text-muted">· optional</span></h2>
      <p className="text-sm text-muted">
        Have short answers graded by Google Gemini, with a free key from{" "}
        <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="font-medium text-accent underline">
          Google AI Studio
        </a>
        . It stays in this browser only.
      </p>
      {saved ? (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 text-sm font-medium text-good">
            <Check className="size-4" /> Active (key …{saved.slice(-4)})
          </span>
          <Button variant="ghost" onClick={() => setGeminiKey("")}>
            Remove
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
            placeholder="Paste API key"
            className="h-11 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-4 text-sm outline-none focus:border-accent"
          />
          <Button type="submit" variant="secondary" disabled={!input.trim()}>
            <KeyRound className="size-4" /> Save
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
  const since = u.since ? new Date(`${u.since}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null;

  return (
    <section className="card p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Clock className="size-5 text-muted" /> Study time
      </h2>
      <p className="text-sm text-muted">
        Time you were active in the app, across all devices{since ? ` · measured since ${since}` : ""}
      </p>
      <p className="display mt-4 text-4xl tabular-nums sm:text-5xl">{formatDuration(u.total)}</p>
      <p className="text-sm text-muted">in total</p>
      <div className="mt-5 grid grid-cols-3 gap-3">
        {(
          [
            ["Today", u.today],
            ["This week", u.week],
            ["Avg. per study day", u.days ? u.total / u.days : 0],
          ] as const
        ).map(([label, sec]) => (
          <div key={label} className="rounded-2xl bg-surface-2 p-3">
            <p className="text-lg font-semibold tabular-nums">{formatDuration(sec)}</p>
            <p className="text-xs text-muted">{label}</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">Time counts while the app is open and you’re doing something. After 5 minutes without input the clock pauses (except during a running exam or the focus timer).</p>
    </section>
  );
}
