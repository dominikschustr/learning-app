"use client";

import { Cloud, CloudOff, Flame, Loader2, Monitor, Moon, Settings, Sun, Trophy } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { levelInfo } from "@/lib/gamification";
import { useLeagues } from "@/lib/leagues";
import { useApp, useHydrated, visibleStreak } from "@/lib/store";
import { useSync } from "@/lib/sync";
import { useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";
import { FocusPill } from "./FocusHour";
import { FocusTimer } from "./FocusTimer";
import { Logo } from "./Logo";

export function Header() {
  const hydrated = useHydrated();
  const xp = useApp((s) => s.xp);
  const streak = useApp((s) => s.streak);
  const lvl = levelInfo(xp);
  const now = useNow();
  const invites = useLeagues((s) => s.invites.length);
  const days = hydrated ? visibleStreak(streak, now) : 0;

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="safe-x mx-auto flex h-14 max-w-5xl items-center gap-3">
        <Link href="/" className="group flex items-center gap-2">
          <Logo className="size-8 drop-shadow-[0_2px_6px_rgb(76_91_255/0.35)]" />
          {/* Auf schmalen Handys reicht das Logo, sonst passen die Icons nicht in die Zeile */}
          <span className="display hidden text-xl min-[400px]:inline">Lernwerk</span>
        </Link>

        <div className={cn("ml-auto flex items-center gap-1 transition-opacity sm:gap-1.5", hydrated ? "opacity-100" : "opacity-0")}>
          <FocusPill />
          <FocusTimer />
          <span
            title={`${days} Tage Streak`}
            className={cn(
              "inline-flex h-9 items-center gap-1 rounded-full px-2.5 text-sm font-semibold sm:h-8",
              days > 0 ? "bg-warn-soft text-flame" : "text-muted",
            )}
          >
            <Flame className="size-4" fill={days > 0 ? "currentColor" : "none"} />
            {days}
          </span>
          <span
            title={`${lvl.into} / ${lvl.needed} XP bis Level ${lvl.level + 1}`}
            className="relative inline-flex h-9 items-center gap-2 overflow-hidden sm:h-8 rounded-full border border-line bg-surface pl-2.5 pr-3 text-sm font-semibold"
          >
            <span className="whitespace-nowrap text-accent">Lv {lvl.level}</span>
            <span className="hidden text-muted sm:inline">{xp} XP</span>
            <span className="absolute inset-x-0 bottom-0 h-0.5 bg-surface-2">
              <span className="block h-full bg-accent" style={{ width: `${lvl.progress * 100}%` }} />
            </span>
          </span>
          <SyncBadge />
          <ThemeToggle />
          <Link
            href="/leaderboard"
            aria-label={invites ? "Rangliste, neue Einladung" : "Rangliste"}
            title={invites ? "Rangliste: neue Einladung" : "Rangliste"}
            className="relative grid size-9 place-items-center rounded-full sm:size-8 text-ink-2 hover:bg-surface-2"
          >
            <Trophy className="size-4" />
            {invites > 0 && <span className="absolute right-1 top-1 size-2 rounded-full bg-accent ring-2 ring-bg" aria-hidden />}
          </Link>
          <Link
            href="/settings"
            aria-label="Einstellungen"
            className="grid size-9 place-items-center rounded-full sm:size-8 text-ink-2 hover:bg-surface-2"
          >
            <Settings className="size-4" />
          </Link>
        </div>
      </div>
    </header>
  );
}

/** Kleiner Sync-Status im Header, führt zum Konto in den Einstellungen. */
function SyncBadge() {
  const status = useSync((s) => s.status);
  const Icon = status === "syncing" ? Loader2 : status === "idle" ? Cloud : CloudOff;
  const label = {
    idle: "Synchronisiert",
    syncing: "Synchronisiere …",
    offline: "Offline",
    error: "Sync-Fehler",
  }[status];
  return (
    <Link
      href="/settings/#konto"
      title={label}
      aria-label={label}
      className={cn(
        "grid size-9 place-items-center rounded-full sm:size-8 hover:bg-surface-2",
        // Auf dem Handy nur zeigen, wenn etwas nicht stimmt – die Leiste ist sonst zu voll
        status === "idle" || status === "syncing" ? "hidden text-ink-2 sm:grid" : "text-warn",
      )}
    >
      <Icon className={cn("size-4", status === "syncing" && "animate-spin")} />
    </Link>
  );
}

type Theme = "system" | "light" | "dark";
const THEME_KEY = "lernwerk-theme";

function readTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

function subscribeTheme(cb: () => void) {
  window.addEventListener("lernwerk-theme", cb);
  return () => window.removeEventListener("lernwerk-theme", cb);
}

export function applyTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {}
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  window.dispatchEvent(new Event("lernwerk-theme"));
}

function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system" as Theme);
  const next: Theme = theme === "system" ? "light" : theme === "light" ? "dark" : "system";
  const Icon = theme === "system" ? Monitor : theme === "light" ? Sun : Moon;
  const label = { system: "System", light: "Hell", dark: "Dunkel" }[theme];

  return (
    <button
      type="button"
      onClick={() => applyTheme(next)}
      aria-label={`Farbschema: ${label}`}
      title={`Farbschema: ${label}`}
      className="grid size-9 place-items-center rounded-full sm:size-8 text-ink-2 hover:bg-surface-2"
    >
      <Icon className="size-4" />
    </button>
  );
}
