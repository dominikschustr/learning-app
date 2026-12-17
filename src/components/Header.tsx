"use client";

import { Cloud, CloudOff, Flame, Loader2, Settings, Trophy } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { APP_NAME } from "@/config";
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

  const path = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg pt-[env(safe-area-inset-top)]">
      <div className="safe-x mx-auto flex h-14 max-w-6xl items-center gap-3 sm:h-16">
        <Link href="/" className="flex items-center gap-2">
          <Logo className="size-8" />
          {/* Auf schmalen Handys reicht das Logo, sonst passen die Icons nicht in die Zeile */}
          <span className="display hidden text-xl min-[400px]:inline">{APP_NAME}</span>
        </Link>

        <nav aria-label="Hauptmenü" className="ml-6 hidden h-full gap-6 text-sm font-medium sm:flex">
          <NavLink href="/" active={path === "/" || path.startsWith("/s/")}>
            Fächer
          </NavLink>
          <NavLink href="/leaderboard" active={path.startsWith("/leaderboard")}>
            Rangliste
            {invites > 0 && <span className="size-2 rounded-full bg-accent" title="Neue Einladung" />}
          </NavLink>
        </nav>

        <div className={cn("ml-auto flex items-center gap-1 transition-opacity sm:gap-2", hydrated ? "opacity-100" : "opacity-0")}>
          <FocusPill />
          <FocusTimer />
          <span
            title={`${days} Tage Streak`}
            className={cn(
              "inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-sm font-semibold sm:h-8",
              days > 0 ? "text-flame" : "text-muted",
            )}
          >
            <Flame className="size-4" fill={days > 0 ? "currentColor" : "none"} />
            {days}
          </span>
          <span
            title={`${lvl.into} / ${lvl.needed} XP bis Level ${lvl.level + 1}`}
            className="inline-flex h-9 items-center gap-2 px-1.5 text-sm font-semibold sm:h-8"
          >
            <span className="whitespace-nowrap">Level {lvl.level}</span>
            <span className="hidden font-normal text-muted md:inline">{xp.toLocaleString("de-DE")} XP</span>
          </span>
          <SyncBadge />
          <Link
            href="/leaderboard"
            aria-label={invites ? "Rangliste, neue Einladung" : "Rangliste"}
            title={invites ? "Rangliste: neue Einladung" : "Rangliste"}
            className="relative grid size-9 place-items-center rounded-md text-ink-2 hover:bg-surface-2 sm:hidden"
          >
            <Trophy className="size-4" />
            {invites > 0 && <span className="absolute right-1 top-1 size-2 rounded-full bg-accent ring-2 ring-bg" aria-hidden />}
          </Link>
          <Link
            href="/settings"
            aria-label="Einstellungen"
            className="grid size-9 place-items-center rounded-md sm:size-8 text-ink-2 hover:bg-surface-2"
          >
            <Settings className="size-4" />
          </Link>
        </div>
      </div>
    </header>
  );
}

function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "-mb-px inline-flex items-center gap-1.5 border-b-2 transition-colors",
        active ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
      )}
    >
      {children}
    </Link>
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
        "grid size-9 place-items-center rounded-md sm:size-8 hover:bg-surface-2",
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

/** Auswahl des Farbschemas in den Einstellungen. */
export function ThemeChoice() {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system" as Theme);
  return (
    <div role="radiogroup" aria-label="Farbschema" className="inline-flex rounded-lg border border-line p-1">
      {(
        [
          ["system", "Wie das Gerät"],
          ["light", "Hell"],
          ["dark", "Dunkel"],
        ] as const
      ).map(([t, label]) => (
        <button
          key={t}
          type="button"
          role="radio"
          aria-checked={theme === t}
          onClick={() => applyTheme(t)}
          className={cn(
            "h-9 rounded-md px-3 text-sm font-semibold transition",
            theme === t ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-2",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
