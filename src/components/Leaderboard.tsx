"use client";

import { ArrowDown, ArrowUp, CalendarClock, Crown, Flame, Gift, Info, RefreshCw, Swords, Trophy, Users, Zap } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { titleFor } from "@/lib/gamification";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { loadBoard, useBoard } from "@/lib/leaderboard";
import {
  duel,
  lastWeekResult,
  leagueFor,
  LIVE_MS,
  movement,
  overtakes,
  podiumPrize,
  PODIUM_PRIZES,
  rankEntries,
  snapshot,
  sortValue,
  statsFrom,
  streakMilestone,
  teamDay,
  type Entry,
  type Row,
  type Seen,
  type SortBy,
} from "@/lib/ranking";
import { useApp, useHydrated } from "@/lib/store";
import { announce, celebrate, useToasts } from "@/lib/toast";
import { useNow } from "@/lib/useNow";
import { alpha, cn, dayKey, nextWeekStart, weekKey } from "@/lib/utils";
import { loadLeagues, useLeagues } from "@/lib/leagues";
import { useFocus } from "./FocusHour";
import { InviteCards, LeagueManager, LeagueTabs, UNI, type LeagueTab } from "./Leagues";
import { Bar, Button, Skeleton } from "./ui";

const SORTS: { id: SortBy; label: string }[] = [
  { id: "week", label: "Woche" },
  { id: "xp", label: "Level" },
  { id: "today", label: "Heute" },
  { id: "streak", label: "Streak" },
];

const UNIT: Record<SortBy, [string, string]> = { xp: ["XP", "XP"], week: ["XP", "XP"], today: ["Antwort", "Antworten"], streak: ["Tag", "Tage"] };
const unit = (by: SortBy, n: number) => `${n} ${UNIT[by][n === 1 ? 0 : 1]}`;

/** Plätze beim letzten Besuch je Sortierung (nur auf diesem Gerät), für Auf-/Abstiege und Überhol-Meldungen. */
type SeenStore = { day: string; week?: string; ranks: Partial<Record<SortBy, Seen>> };
const SEEN_KEY = "lernwerk-board-seen";

function readSeen(): SeenStore | null {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? "null") as SeenStore | null;
  } catch {
    return null;
  }
}

function writeSeen(v: SeenStore) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(v));
  } catch {}
}

export function Leaderboard() {
  const hydrated = useHydrated();
  if (!hydrated) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Skeleton className="h-12 w-56" />
        <Skeleton className="h-96" />
      </div>
    );
  }
  return <LeaderboardInner />;
}

function LeaderboardInner() {
  const s = useApp();
  const board = useBoard();
  const now = useNow();
  const [by, setBy] = useState<SortBy>("week");
  const session = useAuth((a) => a.session);
  const leagues = useLeagues((l) => l.leagues);
  const [tab, setTab] = useState<LeagueTab>(UNI);
  // gerade aufgelöste oder verlassene Liga → zurück zur Uni-Liga
  const league = leagues.find((l) => l.id === tab);
  const uni = !league && tab !== "neu";

  // Laden beim Öffnen und beim Zurückkehren in die App (höchstens alle 30 s)
  useEffect(() => {
    void loadBoard();
    void loadLeagues();
    const onVisible = () => {
      const { loadedAt, status } = useBoard.getState();
      if (document.visibilityState === "visible" && status !== "loading" && (!loadedAt || Date.now() - loadedAt > 30_000)) {
        void loadBoard();
        void loadLeagues();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    // Solange die Seite offen ist, jede Minute nachladen – sonst veraltet „online“
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && useBoard.getState().status !== "loading") void loadBoard();
    }, 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, []);

  // Eigene Zeile immer mit dem aktuellen lokalen Stand, auch bevor die nächste Meldung raus ist
  const myId = session?.uid ?? null;
  const allRows = useMemo(() => {
    let entries: Entry[] = board.entries;
    if (session) {
      const own: Entry = { ...statsFrom(s, session.name, now), id: session.uid, at: now };
      entries = [...entries.filter((e) => e.id !== session.uid), own];
    }
    return rankEntries(entries, by, now);
  }, [board.entries, session, s, by, now]);
  // Private Liga: dieselben Stände, nur unter den Mitgliedern neu nummeriert
  const rows = useMemo(
    () => (league ? rankEntries(allRows.filter((r) => league.members.includes(r.id)), by, now) : allRows),
    [allRows, league, by, now],
  );
  const mine = rows.find((r) => r.id === myId);

  // Stand beim letzten Besuch: einmal pro geladener Liste lesen, dann den neuen Stand merken
  const [prevSeen, setPrevSeen] = useState<SeenStore | null>(null);
  const handled = useRef<number | null>(null);
  useEffect(() => {
    if (!board.loadedAt || handled.current === board.loadedAt || !session) return;
    handled.current = board.loadedAt;
    const own: Entry = { ...statsFrom(useApp.getState(), session.name, Date.now()), id: session.uid, at: Date.now() };
    const entries = [...board.entries.filter((e) => e.id !== session.uid), own];
    const t = Date.now();
    const bySort = Object.fromEntries(SORTS.map((o) => [o.id, rankEntries(entries, o.id, t)])) as Record<SortBy, Row[]>;
    const before = readSeen();
    // „Heute“ beginnt jeden Tag neu, die Wochenliga jeden Montag – Vergleich nur innerhalb desselben Zeitraums
    const prev: SeenStore | null = before && {
      ...before,
      ranks: {
        ...before.ranks,
        ...(before.day !== dayKey(t) ? { today: undefined } : {}),
        ...(before.week !== weekKey(t) ? { week: undefined } : {}),
      },
    };
    setPrevSeen(prev);
    writeSeen({ day: dayKey(t), week: weekKey(t), ranks: Object.fromEntries(SORTS.map((o) => [o.id, snapshot(bySort[o.id])])) });

    const { push } = useToasts.getState();
    // Überholt: zuerst in der Wochenliga (dort wird gerade gekämpft), sonst in der Level-Rangliste
    const week = overtakes(prev?.ranks.week ?? null, bySort.week, session.uid);
    const level = overtakes(prev?.ranks.xp ?? null, bySort.xp, session.uid);
    const [o, list, label] =
      week.passed.length || week.passedBy.length ? [week, bySort.week, "der Wochenliga"] : [level, bySort.xp, "der Level-Rangliste"];
    const { passed, passedBy } = o;
    if (passed.length) {
      const me = list.find((r) => r.id === session.uid)!;
      push({ kind: "rank", icon: "rocket", title: `Du hast ${listNames(passed)} überholt!`, body: `Jetzt Platz ${me.rank} ${label}.` });
      celebrate();
    }
    if (passedBy.length) {
      push({ kind: "rank", icon: "swords", title: `${listNames(passedBy)} ${passedBy.length === 1 ? "hat" : "haben"} dich überholt`, body: `Hol dir deinen Platz ${label} zurück – jede richtige Antwort bringt 10 XP.` });
    }

    const unlock: string[] = [];
    if (passed.length) unlock.push("rank-overtake");
    const meXp = bySort.xp.find((r) => r.id === session.uid);
    if (meXp && bySort.xp.length >= 4 && meXp.rank <= 3) unlock.push("rank-podium");
    const meWeek = bySort.week.find((r) => r.id === session.uid);
    if (meWeek && meWeek.weekNow > 0 && meWeek.rank <= 3 && bySort.week.filter((r) => r.weekNow > 0).length >= 4) unlock.push("rank-week-podium");
    const meToday = bySort.today.find((r) => r.id === session.uid);
    if (meToday && meToday.rank === 1 && meToday.todayNow > 0 && teamDay(bySort.today).active >= 3) unlock.push("rank-day-1");
    const fresh = useApp.getState().unlockAchievements(unlock);
    if (fresh.length) announce({ xp: 0, levelUp: null, goalReached: false, achievements: fresh });
  }, [board.loadedAt, board.entries, session]);

  const weekActive = rows.filter((r) => r.weekNow > 0).length;
  const showPodium = rows.length >= 3 && rows.slice(0, 3).some((r) => sortValue(r, by) > 0);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="flex items-start justify-between gap-4">
        <div>
          <h1 className="display text-4xl sm:text-5xl">Rangliste</h1>
          {mine && session && (
            <p className="mt-2 text-sm text-muted">
              <span className="font-semibold text-ink">{session.name}</span> · Platz {mine.rank} von {rows.length} ·{" "}
              <Link href="/settings/#konto" className="font-medium text-accent hover:underline">
                Name ändern
              </Link>
            </p>
          )}
        </div>
        <Button
          variant="ghost"
          className="size-11 px-0"
          aria-label="Aktualisieren"
          title="Aktualisieren"
          disabled={board.status === "loading"}
          onClick={() => {
            void loadBoard();
            void loadLeagues();
          }}
        >
          <RefreshCw className={cn("size-4 shrink-0", board.status === "loading" && "animate-spin")} />
        </Button>
      </section>

      <InviteCards onJoined={setTab} />
      <LeagueTabs tab={league || tab === "neu" ? tab : UNI} onChange={setTab} />
      {(league || tab === "neu") && <LeagueManager key={league?.id ?? "neu"} league={league} people={allRows} onChange={setTab} />}
      {tab !== "neu" && (
        <>

      <div role="tablist" aria-label="Sortierung" className="inline-flex rounded-full border border-line bg-surface p-1">
        {SORTS.map((o) => (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={by === o.id}
            onClick={() => setBy(o.id)}
            className={cn(
              "h-9 rounded-full px-4 text-sm font-semibold transition",
              by === o.id ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-2",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>

      {board.error && <p className="text-sm text-bad">{board.error}</p>}

      {uni && myId && board.loadedAt && <PrizeCard rows={allRows} myId={myId} now={now} />}
      {by === "week" && <WeekCard rows={rows} now={now} myId={myId} prizes={uni} />}
      {by === "today" && <TeamCard rows={rows} />}
      {myId && rows.length > 1 && <DuelCard rows={rows} myId={myId} by={by} />}
      {showPodium && <Podium rows={rows} by={by} myId={myId} />}

      {board.status === "loading" && !board.loadedAt ? (
        <Skeleton className="h-72" />
      ) : rows.length === 0 ? (
        <div className="card p-8 text-center">
          <Trophy className="mx-auto size-8 text-muted" />
          <p className="mt-3 font-semibold">Noch niemand dabei</p>
          <p className="text-sm text-muted">Teile den Link zur App mit deinen Kommiliton:innen.</p>
        </div>
      ) : (
        <>
        <OnlineStrip rows={rows} myId={myId} now={now} />
        <ol className="card divide-y divide-line overflow-hidden">
          {rows.map((r, i) => (
            <motion.li
              key={r.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i, 10) * 0.03 }}
            >
              <RowView
                row={r}
                by={by}
                me={r.id === myId}
                now={now}
                moved={uni ? movement(prevSeen?.ranks[by] ?? null, r) : undefined}
                prize={uni && by === "week" && r.weekNow > 0 ? podiumPrize(r.rank, weekActive) : 0}
              />
            </motion.li>
          ))}
        </ol>
        </>
      )}

      <details className="text-xs leading-relaxed text-muted">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-semibold text-ink-2">
          <Info className="size-3.5" /> So wird gezählt
        </summary>
        <ul className="mt-2 max-w-prose list-disc space-y-1 pl-5">
          <li>Heute: Fragen und Karten seit Mitternacht · Streak: Lerntage in Folge</li>
          <li>Woche: XP von Montag bis Sonntag, startet montags neu</li>
          <li>
            Wochenprämie: Platz 1–3 bekommen {PODIUM_PRIZES.join(" / ")} Bonus-XP, abzuholen in der Woche danach (hinter dir muss
            noch jemand liegen) · Pokal = gewonnene Wochenligen
          </li>
          <li>
            Punkt am Profilbild: grün = online (in den letzten 10 Minuten aktiv), rot = heute noch nicht gelernt, ohne Punkt =
            heute schon gelernt · 2×: gerade in der Fokus-Stunde
          </li>
          <li>Liga nach Level: Bronze 1, Silber 3, Gold 5, Platin 8, Diamant 12, Legende 17</li>
          <li>Pfeile: Auf- und Abstiege seit deinem letzten Besuch</li>
          <li>Uni-Liga: alle Konten, automatisch dabei. Prämien, Pokale und Pfeile gibt es nur dort.</li>
        </ul>
      </details>
        </>
      )}
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      aria-label={`Platz ${rank}`}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums",
        rank === 1 ? "bg-warn-soft text-warn" : rank <= 3 ? "bg-surface-2 text-ink" : "text-muted",
      )}
    >
      {rank === 1 ? <Trophy className="size-4" fill="currentColor" /> : rank}
    </span>
  );
}

type Presence = "online" | "today" | "idle";

/** Online (letzte 10 Min.), heute schon gelernt oder heute noch nichts – mit kurzem Text dazu. */
function presence(row: Row, now: number, me: boolean): { state: Presence; text: string | null } {
  const ago = Math.max(0, now - row.at);
  if (!me && ago < LIVE_MS) return { state: "online", text: "online" };
  if (row.todayNow === 0) {
    const days = Math.round((new Date(dayKey(now)).getTime() - new Date(dayKey(row.at)).getTime()) / 86_400_000);
    const last = days <= 0 ? null : days === 1 ? "zuletzt gestern" : `zuletzt vor ${days} Tagen`;
    return { state: "idle", text: me ? "heute noch nichts gelernt" : (last ?? "heute noch nichts gelernt") };
  }
  if (me) return { state: "today", text: null };
  const min = Math.floor(ago / 60_000);
  return { state: "today", text: min < 60 ? `vor ${min} Min. aktiv` : `vor ${Math.floor(min / 60)} Std. aktiv` };
}

const PRESENCE_LABEL: Record<Presence, string> = {
  online: "Online",
  today: "Heute schon gelernt",
  idle: "Heute noch nicht gelernt",
};

// Gedämpfte Farben für Profilbilder, fest je Person
const AVATAR_COLORS = ["#4f7cac", "#7a6aa8", "#3f8f7c", "#b0704a", "#a45d7a", "#5f8a3e", "#8a7740", "#4c8aa0"];
function avatarColor(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

/** Profilbild mit Anfangsbuchstaben und Statuspunkt unten rechts. */
function Avatar({ row, state, size = "md" }: { row: Row; state?: Presence; size?: "sm" | "md" }) {
  const color = avatarColor(row.id);
  return (
    <span className={cn("relative shrink-0", size === "md" ? "size-9" : "size-7")}>
      <span
        className={cn(
          "grid size-full place-items-center rounded-[35%] font-bold",
          size === "md" ? "text-sm" : "text-xs",
        )}
        // Deckend auf der Fläche, damit gestapelte Bilder nicht durchscheinen.
        // Klein (gestapelt, online): grüner Rand, dahinter ein Spalt in Seitenfarbe,
        // der das darunterliegende Bild sauber abschneidet, statt dass die Ränder sich kreuzen.
        style={{
          background: `linear-gradient(${alpha(color, 0.16)}, ${alpha(color, 0.16)}), var(--surface)`,
          color,
          ...(size === "sm" && { boxShadow: "0 0 0 2px var(--good), 0 0 0 4px var(--bg)" }),
        }}
        aria-hidden
      >
        {row.name.slice(0, 1).toUpperCase()}
      </span>
      {state && state !== "today" && (
        <span
          title={PRESENCE_LABEL[state]}
          aria-label={PRESENCE_LABEL[state]}
          className={cn(
            "absolute -right-0.5 -bottom-0.5 flex rounded-full ring-2 ring-surface",
            size === "md" ? "size-3" : "size-2.5",
          )}
        >
          {state === "online" && <span className="absolute inline-flex size-full animate-ping rounded-full bg-good opacity-50" />}
          <span className={cn("relative inline-flex size-full rounded-full", state === "online" ? "bg-good" : "bg-bad")} />
        </span>
      )}
    </span>
  );
}

/** Wer gerade lernt: gestapelte Profilbilder mit Namen. */
function OnlineStrip({ rows, myId, now }: { rows: Row[]; myId: string | null; now: number }) {
  const online = rows.filter((r) => r.id !== myId && now - r.at < LIVE_MS);
  const idle = rows.filter((r) => r.todayNow === 0).length;
  if (!online.length && !idle) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-sm">
      {online.length > 0 ? (
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="flex shrink-0 -space-x-1 pl-1">
            {online.slice(0, 4).map((r) => (
              <Avatar key={r.id} row={r} size="sm" />
            ))}
          </span>
          <span className="min-w-0 truncate text-ink-2">
            <span className="font-semibold text-ink">{listNames(online)}</span> {online.length === 1 ? "lernt" : "lernen"} gerade
          </span>
        </span>
      ) : (
        <span className="flex items-center gap-2 text-muted">
          <span className="size-2 rounded-full bg-line" /> Gerade niemand online
        </span>
      )}
      {idle > 0 && (
        <span className="flex items-center gap-1.5 text-muted">
          <span className="size-2 rounded-full bg-bad" />
          {idle === 1 ? "1 hat" : `${idle} haben`} heute noch nicht gelernt
        </span>
      )}
    </div>
  );
}

function RowView({ row, by, me, now, moved, prize }: { row: Row; by: SortBy; me: boolean; now: number; moved?: number; prize: number }) {
  const status = presence(row, now, me);
  const focus = row.focusUntil > now;
  const goalDone = row.todayNow >= row.goal;
  const league = leagueFor(row.level);
  const milestone = streakMilestone(row.streakNow);

  // Kleine Abzeichen in fester Höhe, damit umbrechende Zeilen gleichmäßig aussehen
  // (ohne display- und font-Klasse: `cn` führt Tailwind-Klassen nicht zusammen, „hidden“ muss sich durchsetzen können)
  const pill = "h-[18px] shrink-0 items-center gap-0.5 rounded-full px-1.5 text-[11px] leading-none";

  return (
    <div className={cn("flex items-center gap-2.5 px-3.5 py-3 sm:gap-3 sm:px-5", me && "bg-accent/5")}>
      <div className="flex w-9 shrink-0 flex-col items-center">
        <RankBadge rank={row.rank} />
        <Moved n={moved} />
      </div>
      <Avatar row={row} state={status.state} />
      <div className="min-w-0 flex-1">
        {/* Zeile 1: Name hat Vorrang und wird gekürzt; daneben nur „Du“ und die Krone (feste Breite) */}
        <p className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate font-semibold" title={row.name}>
            {row.name}
          </span>
          {me && <span className={cn(pill, "inline-flex border border-accent/30 bg-surface font-semibold text-accent")}>Du</span>}
          {goalDone && (
            <span title="Tagesziel geschafft" aria-label="Tagesziel geschafft" className="shrink-0 text-warn">
              <Crown className="size-3.5" fill="currentColor" />
            </span>
          )}
        </p>
        {/* Zeile 2: Status und Abzeichen; bricht um statt zu überlappen, der Titel wird zuletzt gekürzt */}
        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
          {status.text && (
            <span
              className={cn(
                "max-w-full truncate font-semibold",
                status.state === "online" ? "text-good" : status.state === "idle" ? "text-bad" : "font-normal",
              )}
            >
              {status.text}
            </span>
          )}
          {focus && (
            <span title="In der Fokus-Stunde: doppelte XP" className={cn(pill, "inline-flex font-bold focus-gradient text-white")}>
              <Zap className="size-3" fill="currentColor" />2×
            </span>
          )}
          {milestone && (
            <span title={`${milestone}-Tage-Streak`} className={cn(pill, "inline-flex font-bold bg-flame/10 text-flame")}>
              <Flame className="size-3" fill="currentColor" />
              {milestone}+
            </span>
          )}
          {row.wins > 0 && (
            <span title={`${row.wins}× Wochensieger`} className={cn(pill, "inline-flex font-bold bg-warn-soft tabular-nums text-warn")}>
              <Trophy className="size-3" fill="currentColor" />
              {row.wins > 1 && row.wins}
            </span>
          )}
          {prize > 0 && (
            <span
              title={`Wochenprämie für Platz ${row.rank}, wenn es bis Sonntag so bleibt`}
              aria-label={`Wochenprämie +${prize} XP`}
              className={cn(pill, "inline-flex border border-line font-semibold tabular-nums text-ink-2")}
            >
              <Gift className="size-3" />+{prize}
            </span>
          )}
          <span
            className={cn(
              pill,
              "gap-1 font-semibold",
              // Auf dem Handy hat der Status Vorrang vor der Liga
              status.text ? "hidden sm:inline-flex" : "inline-flex",
            )}
            style={{ background: alpha(league.color, 0.14), color: league.color }}
          >
            <span className="size-1.5 rounded-full" style={{ background: league.color }} />
            {league.name}
          </span>
          {/* Titel nur, wo Platz ist: auf dem Handy wäre er fast immer abgeschnitten */}
          <span className="hidden min-w-0 max-w-full truncate sm:inline">{titleFor(row.level)}</span>
        </div>
        {by === "today" && <Bar value={row.todayNow / row.goal} color="var(--good)" className="mt-2 h-1.5" />}
      </div>

      <div className="flex shrink-0 items-center gap-3 text-right sm:gap-4">
        <Stat label="Woche" active={by === "week"} value={String(row.weekNow)} sub="XP Woche" />
        <Stat label="Level" active={by === "xp"} value={`Lv ${row.level}`} sub={`${row.xp} XP`} />
        <Stat
          label="Heute"
          active={by === "today"}
          value={String(row.todayNow)}
          sub={goalDone ? "Ziel ✓" : `/ ${row.goal}`}
          subClass={goalDone ? "text-good" : undefined}
        />
        <Stat
          label="Streak"
          active={by === "streak"}
          value={
            <span className="inline-flex items-center gap-0.5">
              <Flame className={cn("size-3.5", row.streakNow ? "text-flame" : "text-muted")} fill={row.streakNow ? "currentColor" : "none"} />
              {row.streakNow}
            </span>
          }
          sub={row.streakNow === 1 ? "Tag" : "Tage"}
        />
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  active,
  subClass,
}: {
  label: string;
  value: React.ReactNode;
  sub: string;
  active: boolean;
  subClass?: string;
}) {
  return (
    // Mindestbreite statt fester Breite: fünfstellige Werte schieben die Spalte, statt über den Rand zu laufen
    <div className={cn("min-w-12 whitespace-nowrap sm:min-w-16", !active && "hidden sm:block")} aria-label={label}>
      <p className={cn("tabular-nums", active ? "text-lg font-bold" : "text-sm font-semibold text-ink-2")}>{value}</p>
      <p className={cn("text-[11px] tabular-nums text-muted", subClass)}>{sub}</p>
    </div>
  );
}

function listNames(rows: Row[]): string {
  const names = rows.map((r) => r.name);
  return names.length <= 2 ? names.join(" und ") : `${names.slice(0, 2).join(", ")} und ${names.length - 2} weitere`;
}

/** Plätze gewonnen/verloren seit dem letzten Besuch. */
function Moved({ n }: { n?: number }) {
  if (!n) return null;
  const up = n > 0;
  return (
    <span
      className={cn("mt-0.5 inline-flex items-center text-[10px] font-bold tabular-nums", up ? "text-good" : "text-bad")}
      aria-label={up ? `${n} Plätze gewonnen` : `${-n} Plätze verloren`}
    >
      {up ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
      {Math.abs(n)}
    </span>
  );
}

const MEDALS = ["#d4a017", "#9aa4b2", "#b8733a"];

/** Die ersten drei der aktuellen Sortierung als Siegertreppchen. */
function Podium({ rows, by, myId }: { rows: Row[]; by: SortBy; myId: string | null }) {
  const top = rows.slice(0, 3);
  const order = [top[1], top[0], top[2]];
  const height = ["h-16", "h-24", "h-12"];
  return (
    <section className="card px-4 pb-0 pt-5" aria-label="Siegertreppchen">
      <div className="grid grid-cols-3 items-end gap-2 sm:gap-4">
        {order.map((r, i) => {
          const place = i === 1 ? 0 : i === 0 ? 1 : 2;
          return (
            <motion.div
              key={r.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + (2 - place) * 0.08 }}
              className="flex min-w-0 flex-col items-center text-center"
            >
              {place === 0 && <Crown className="mb-1 size-5" style={{ color: MEDALS[0] }} fill="currentColor" />}
              <span
                className="grid size-11 place-items-center rounded-full text-base font-bold text-white"
                style={{ background: MEDALS[place] }}
              >
                {r.name.slice(0, 1).toUpperCase()}
              </span>
              <p className={cn("mt-1.5 w-full truncate text-sm font-semibold", r.id === myId && "text-accent")}>{r.name}</p>
              <p className="text-xs tabular-nums text-muted">{by === "xp" ? `Lv ${r.level} · ${r.xp} XP` : unit(by, sortValue(r, by))}</p>
              <div
                className={cn("mt-2 grid w-full place-items-center rounded-t-xl text-lg font-bold", height[i])}
                style={{ background: alpha(MEDALS[place], 0.18), color: MEDALS[place] }}
              >
                {r.rank}
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

/** Wer liegt direkt vor dir, wer direkt hinter dir? */
function DuelCard({ rows, myId, by }: { rows: Row[]; myId: string; by: SortBy }) {
  const focus = useFocus();
  const d = duel(rows, myId, by);
  const me = rows.find((r) => r.id === myId);
  if (!d || !me) return null;
  const mine = sortValue(me, by);
  const xpBased = by === "xp" || by === "week";
  const boost = focus?.status === "active" ? 2 : 1;
  const answers = d.ahead ? Math.ceil(d.ahead.gap / (10 * boost)) : 0;
  const hint = xpBased && d.ahead ? ` – etwa ${answers} richtige Antwort${answers === 1 ? "" : "en"}${boost > 1 ? " mit 2×" : ""}` : "";
  return (
    <section className="card space-y-3 px-5 py-4">
      <p className="eyebrow flex items-center gap-1.5">
        <Swords className="size-3.5" /> Dein Duell
      </p>
      {d.ahead ? (
        <div>
          <p className="text-sm">
            Noch <span className="font-bold tabular-nums">{unit(by, d.ahead.gap)}</span>{hint} bis Platz {d.ahead.row.rank}:{" "}
            überhol <span className="font-semibold">{d.ahead.row.name}</span>.
          </p>
          <Bar value={mine / Math.max(1, mine + d.ahead.gap)} color="var(--accent)" className="mt-2 h-1.5" />
        </div>
      ) : (
        <p className="text-sm">
          <span className="font-semibold">Du führst!</span>
          {d.behind ? (
            <>
              {" "}Vorsprung <span className="font-bold tabular-nums">{unit(by, d.behind.gap)}</span> vor {d.behind.row.name}.
            </>
          ) : null}
        </p>
      )}
      {xpBased && d.ahead && focus?.status === "ready" && d.ahead.gap > 20 && (
        <p className="text-xs text-muted">
          <Zap className="inline size-3 text-flame" fill="currentColor" /> Mit deiner{" "}
          <Link href="/" className="font-semibold text-ink-2 underline-offset-2 hover:underline">
            Fokus-Stunde
          </Link>{" "}
          reichen etwa {Math.ceil(d.ahead.gap / 20)} richtige Antworten.
        </p>
      )}
      {d.ahead && d.behind && (
        <p className="text-xs text-muted">
          {d.behind.gap === 0
            ? `${d.behind.row.name} ist gleichauf mit dir.`
            : `${d.behind.row.name} ist ${unit(by, d.behind.gap)} hinter dir.`}
        </p>
      )}
    </section>
  );
}

/** Gemeinsamer Tagesfortschritt aller. */
function TeamCard({ rows }: { rows: Row[] }) {
  const t = teamDay(rows);
  if (rows.length < 2) return null;
  return (
    <section className="card px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow flex items-center gap-1.5">
          <Users className="size-3.5" /> Gemeinsam heute
        </p>
        <p className="text-xs text-muted">
          {t.done} von {rows.length} mit Tagesziel <Crown className="inline size-3 text-warn" fill="currentColor" />
        </p>
      </div>
      {t.active ? (
        <>
          <p className="mt-2 text-sm">
            <span className="display text-2xl tabular-nums">{t.answers}</span>{" "}
            <span className="text-muted">
              Antworten von {t.active} {t.active === 1 ? "Person" : "Personen"} · gemeinsames Ziel {t.goal}
            </span>
          </p>
          <Bar value={t.goal ? t.answers / t.goal : 0} color="var(--good)" className="mt-2 h-2" />
        </>
      ) : (
        <p className="mt-2 text-sm text-muted">Heute hat noch niemand gelernt – sei die erste Person auf dem Treppchen.</p>
      )}
    </section>
  );
}

function countdown(ms: number): string {
  const h = Math.max(0, Math.floor(ms / 3_600_000));
  const d = Math.floor(h / 24);
  return d > 0 ? `${d} ${d === 1 ? "Tag" : "Tage"} ${h % 24} Std.` : `${h} Std. ${Math.max(0, Math.floor(ms / 60_000) % 60)} Min.`;
}

/** Wochenliga: Restzeit bis Montag, Zahl der Aktiven, dein Platz in der Woche. */
function WeekCard({ rows, now, myId, prizes }: { rows: Row[]; now: number; myId: string | null; prizes: boolean }) {
  const active = rows.filter((r) => r.weekNow > 0);
  const me = rows.find((r) => r.id === myId);
  const leader = active[0];
  return (
    <section className="card px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow flex items-center gap-1.5">
          <CalendarClock className="size-3.5" /> Wochenliga
        </p>
        <p className="text-xs text-muted">Neustart in {countdown(nextWeekStart(now) - now)}</p>
      </div>
      <p className="mt-2 text-sm">
        {active.length === 0 ? (
          "Diese Woche hat noch niemand XP gesammelt."
        ) : (
          <>
            <span className="font-semibold">{active.length}</span> {active.length === 1 ? "Person sammelt" : "Personen sammeln"} diese Woche XP
            {leader && leader.id !== myId && (
              <>
                {" "}· vorne liegt <span className="font-semibold">{leader.name}</span> mit {leader.weekNow} XP
              </>
            )}
            .
          </>
        )}
      </p>
      {me && (
        <p className="mt-1 text-xs text-muted">
          {me.weekNow > 0
            ? `Du: ${me.weekNow} XP, Platz ${me.rank}`
            : "Du hast diese Woche noch keine XP."}
        </p>
      )}
      {prizes && <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-muted">Prämie am Sonntag:</span>
        {PODIUM_PRIZES.map((xp, i) => (
          <span
            key={xp}
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold tabular-nums"
            style={{ background: alpha(MEDALS[i], 0.16), color: MEDALS[i] }}
          >
            {i + 1}. +{xp} XP
          </span>
        ))}
      </div>}
    </section>
  );
}

/** Prämie der Wochenliga der Vorwoche: Platz 1–3 holen sich hier ihre Bonus-XP ab. */
function PrizeCard({ rows, myId, now }: { rows: Row[]; myId: string; now: number }) {
  const weekly = useApp((a) => a.weekly);
  const r = lastWeekResult(rows, myId, now);
  const claimed = (weekly[r.week] ?? []).some((id) => id.startsWith("podium-"));
  if (!r.place || !r.prize || claimed) return null;
  const color = MEDALS[r.place - 1];

  const claim = () => {
    const event = useApp.getState().claimPodium(r.week, r.place!, r.prize);
    if (!event) return;
    useToasts.getState().push({
      kind: "goal",
      eyebrow: "Wochenliga",
      icon: r.place === 1 ? "trophy" : "medal",
      title: `+${event.xp} Bonus-XP`,
      body: r.place === 1 ? "Siegerprämie – der Pokal steht jetzt neben deinem Namen." : `Prämie für Platz ${r.place} der letzten Woche.`,
    });
    celebrate(r.place === 1);
    announce({ ...event, goalReached: false });
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="card relative flex items-center gap-4 overflow-clip px-5 py-4"
      style={{ borderColor: alpha(color, 0.45) }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ background: `linear-gradient(100deg, ${alpha(color, 0.2)}, ${alpha(color, 0.06)} 45%, transparent 75%)` }}
      />
      <motion.span
        initial={{ rotate: -20, scale: 0.6 }}
        animate={{ rotate: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 14 }}
        className="relative grid size-12 shrink-0 place-items-center rounded-2xl text-white"
        style={{ background: color, boxShadow: `0 8px 22px -8px ${alpha(color, 0.8)}` }}
      >
        <Trophy className="size-6" fill="currentColor" />
      </motion.span>
      <div className="relative min-w-0 flex-1">
        <p className="eyebrow">Wochenliga letzte Woche</p>
        <p className="font-semibold">
          {r.place === 1 ? "Du hast gewonnen!" : `Platz ${r.place} von ${r.active}`}{" "}
          <span className="font-normal text-muted">· {r.xp.toLocaleString("de-DE")} XP</span>
        </p>
      </div>
      <motion.button
        type="button"
        onClick={claim}
        animate={{ scale: [1, 1.05, 1] }}
        transition={{ repeat: Infinity, duration: 1.8 }}
        className="relative h-10 shrink-0 rounded-full bg-ink px-4 text-sm font-semibold text-bg"
      >
        +{r.prize} XP holen
      </motion.button>
    </motion.section>
  );
}
