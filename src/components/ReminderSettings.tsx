"use client";

import { Bell, Loader2, Share, X } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import {
  REMINDER_HOURS,
  enableReminder,
  notificationPermission,
  reminderSupport,
  setDailyReminder,
  setReminderHour,
  setSocialPush,
  useReminder,
  type ReminderSupport,
} from "@/lib/push";
import { APP_NAME } from "@/config";
import { cn } from "@/lib/utils";
import { Button, Switch } from "./ui";

/** Unterstützung erst im Browser ermitteln (auf dem Server gibt es kein navigator). */
function useSupport(): ReminderSupport | null {
  const [support, setSupport] = useState<ReminderSupport | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- einmalig nach dem Mounten, Browser-API
  useEffect(() => setSupport(reminderSupport()), []);
  return support;
}

function IosHint() {
  return (
    <p className="mt-4 flex gap-2 rounded-2xl bg-surface-2 p-3 text-sm leading-relaxed text-ink-2">
      <Share className="mt-0.5 size-4 shrink-0" />
      <span>
        On iPhone, notifications only reach the Home Screen app: in Safari tap <b>Share</b> →{" "}
        <b>Add to Home Screen</b>, open {APP_NAME} from there and turn on the reminder here.
      </span>
    </p>
  );
}

function Row({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="font-semibold">{title}</p>
        <p className="text-sm text-muted">{text}</p>
      </div>
      {children}
    </div>
  );
}

/** Einstellungen → Mitteilungen (pro Gerät): Erinnerung ans Tagesziel und Rangliste. */
export function ReminderSettings() {
  const support = useSupport();
  const { on, social, hour } = useReminder();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (support === null || support === "unsupported") {
    if (support === null) return null;
    return (
      <section className="card p-6">
        <h2 className="text-lg font-semibold">Notifications</h2>
        <p className="text-sm text-muted">This browser doesn’t support notifications.</p>
      </section>
    );
  }

  const run = async (fn: () => Promise<void>, done?: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (done) setMsg(done);
    } catch (e) {
      setMsg((e as Error).message || "That didn’t work.");
    } finally {
      setBusy(false);
    }
  };

  const blocked = notificationPermission() === "denied";
  const toggle = (label: string, checked: boolean, set: (v: boolean) => Promise<void>, what: string) =>
    busy ? (
      <Loader2 className="mt-1 size-5 shrink-0 animate-spin text-muted" />
    ) : (
      <Switch
        checked={checked}
        disabled={support !== "ok"}
        label={label}
        onChange={(v) => void run(() => set(v), `${what} is ${v ? "on" : "off"}.`)}
      />
    );

  return (
    <section className="card p-6">
      <h2 className="text-lg font-semibold">Notifications</h2>
      <p className="mb-4 text-sm text-muted">Applies to this device.</p>

      <Row
        title="Daily goal reminder"
        text="In the evening, if your daily goal is still open"
      >
        {toggle("Daily goal reminder", on, setDailyReminder, "The reminder")}
      </Row>

      {support === "ok" && on && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-sm text-ink-2">Time</span>
          {REMINDER_HOURS.map((h) => (
            <button
              key={h}
              type="button"
              disabled={busy}
              onClick={() => void run(() => setReminderHour(h))}
              className={cn(
                "h-9 rounded-md px-3 text-sm font-semibold tabular-nums transition",
                hour === h ? "bg-ink text-bg" : "border border-line-strong text-ink-2 hover:bg-surface-2",
              )}
            >
              {h}:00
            </button>
          ))}
        </div>
      )}

      <div className="my-4 border-t border-line" />

      <Row title="Leaderboard" text="When someone is studying, at most every 3 h per person">
        {toggle("Notify me when someone on the leaderboard is studying", social, setSocialPush, "The leaderboard notification")}
      </Row>

      {support === "ios-install" && <IosHint />}

      {blocked && !on && !social && support === "ok" && (
        <p className="mt-3 text-sm text-bad">
          Notifications are blocked for {APP_NAME}. Allow them in your browser or iPhone settings.
        </p>
      )}
      {msg && <p className="mt-3 text-sm text-ink-2">{msg}</p>}
    </section>
  );
}

/** Einmaliger Hinweis auf der Startseite, die Erinnerung einzuschalten. */
export function ReminderPrompt() {
  const support = useSupport();
  const { on, social, dismissed, hour } = useReminder();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!support || support === "unsupported" || on || social || dismissed) return null;
  if (support === "ok" && notificationPermission() === "denied") return null;

  return (
    <section className="card relative flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
      <Bell className="size-5 shrink-0 text-ink-2" />
      <div className="min-w-0 flex-1 pr-6 sm:pr-0">
        <p className="font-semibold">Turn on notifications?</p>
        <p className="text-sm text-muted">
          {support === "ios-install"
            ? "First add the app to your Home Screen (Share → Add to Home Screen), then the daily goal reminder will work."
            : `At ${hour}:00 if your daily goal is still open, and when someone on the leaderboard is studying.`}
        </p>
        {msg && <p className="mt-1 text-sm text-bad">{msg}</p>}
      </div>
      {support === "ok" && (
        <Button
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setMsg(null);
            enableReminder()
              .catch((e: Error) => setMsg(e.message))
              .finally(() => setBusy(false));
          }}
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Bell className="size-4" />} Turn on
        </Button>
      )}
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => useReminder.setState({ dismissed: true })}
        className="absolute right-3 top-3 rounded-lg p-1 text-muted hover:bg-surface-2 hover:text-ink"
      >
        <X className="size-4" />
      </button>
    </section>
  );
}
