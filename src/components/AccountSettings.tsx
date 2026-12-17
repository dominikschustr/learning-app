"use client";

import { Cloud, CloudOff, Loader2, LogOut, Pencil, RefreshCw, Trash2, UserRound } from "lucide-react";
import { useState } from "react";
import { deleteAccount, signOut } from "@/lib/account";
import { NAME_MAX } from "@/lib/ranking";
import { renameAccount, useAuth } from "@/lib/auth";
import { syncNow, useSync } from "@/lib/sync";
import { useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

export function SyncStatusLine() {
  const { status, lastSync, error } = useSync();
  const now = useNow();
  const ago = lastSync && now ? Math.max(0, Math.round((now - lastSync) / 60000)) : null;

  const map = {
    idle: {
      icon: Cloud,
      text: ago === null ? "Connected to your account" : ago < 1 ? "Just synced" : `Synced ${ago} min ago`,
      cls: "text-good",
    },
    syncing: { icon: Loader2, text: "Syncing …", cls: "text-accent" },
    offline: { icon: CloudOff, text: "Offline, will catch up", cls: "text-warn" },
    error: { icon: CloudOff, text: error ?? "Error", cls: "text-bad" },
  }[status];

  return (
    <p className={cn("flex items-center gap-2 text-sm font-medium", map.cls)}>
      <map.icon className={cn("size-4 shrink-0", status === "syncing" && "animate-spin")} /> {map.text}
    </p>
  );
}

const input =
  "h-11 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-4 text-sm outline-none focus:border-accent";

export function AccountSettings() {
  const session = useAuth((s) => s.session);
  const syncing = useSync((s) => s.status === "syncing");
  const [mode, setMode] = useState<"view" | "rename" | "delete">("view");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!session) return null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const logout = () =>
    run(async () => {
      if (await signOut()) return;
      const force = window.confirm(
        "Your progress couldn’t be uploaded just now (offline?). Sign out anyway? Anything you studied on this device since the last sync will be lost.",
      );
      if (force) await signOut(true);
    });

  return (
    <section id="account" className="card scroll-mt-20 p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent/10 text-accent">
            <UserRound className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{session.name}</h2>
            <p className="truncate text-sm text-muted">{session.email}</p>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-surface-2 px-4 py-3">
        <SyncStatusLine />
        <Button variant="ghost" className="h-9 px-3" disabled={syncing} onClick={() => void syncNow()}>
          <RefreshCw className={cn("size-4", syncing && "animate-spin")} /> Sync now
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted">
        Sign in on all your devices and your progress is the same everywhere. The leaderboard shows your name, XP, today’s count and streak.
      </p>

      {mode === "rename" && (
        <form
          className="mt-4 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await renameAccount(value);
              setMode("view");
            });
          }}
        >
          <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={NAME_MAX} autoComplete="nickname" className={input} />
          <Button type="submit" disabled={busy || !value.trim()}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Pencil className="size-4" />} Save
          </Button>
          <Button variant="ghost" onClick={() => setMode("view")}>
            Cancel
          </Button>
        </form>
      )}

      {mode === "delete" && (
        <form
          className="mt-4 rounded-2xl border border-bad/30 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => deleteAccount(value));
          }}
        >
          <p className="text-sm font-semibold text-bad">Delete account permanently</p>
          <p className="mt-1 text-sm text-ink-2">
            Deletes your account, your progress on all devices and your leaderboard entry. Enter your password to confirm:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              type="password"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              autoComplete="current-password"
              placeholder="Password"
              className={input}
            />
            <Button type="submit" variant="bad" disabled={busy || !value}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Delete
            </Button>
            <Button variant="ghost" onClick={() => setMode("view")}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {mode === "view" && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setValue(session.name);
              setMode("rename");
            }}
          >
            <Pencil className="size-4" /> Change name
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => void logout()}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />} Sign out
          </Button>
          <Button
            variant="ghost"
            className="text-bad"
            onClick={() => {
              setValue("");
              setMode("delete");
            }}
          >
            <Trash2 className="size-4" /> Delete account
          </Button>
        </div>
      )}

      {msg && <p className="mt-3 text-sm text-bad">{msg}</p>}
    </section>
  );
}
