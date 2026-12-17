"use client";

import { Check, Loader2, LogOut, Mail, MailPlus, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { useAuth } from "@/lib/auth";
import type { InviteDoc, LeagueDoc } from "@/lib/cloud";
import {
  LEAGUE_NAME_MAX,
  acceptInvite,
  createLeague,
  deleteLeague,
  dropInvite,
  inviteMailto,
  inviteToLeague,
  parseEmails,
  removeFromLeague,
  renameLeague,
  useLeagues,
} from "@/lib/leagues";
import type { Row } from "@/lib/ranking";
import { BASE_PATH } from "@/lib/sync";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

/** "uni" = alle Konten, "neu" = Liga erstellen, sonst die id einer privaten Liga */
export type LeagueTab = string;
export const UNI: LeagueTab = "uni";

const field =
  "h-11 w-full min-w-0 rounded-2xl border border-line-strong bg-surface px-4 text-base outline-none focus:border-accent sm:text-sm";

/** Führt eine Aktion aus und zeigt, ob sie läuft oder warum sie nicht geklappt hat. */
function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof TypeError ? "Keine Verbindung. Bist du online?" : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function LeagueTabs({ tab, onChange }: { tab: LeagueTab; onChange: (t: LeagueTab) => void }) {
  const leagues = useLeagues((s) => s.leagues);
  const error = useLeagues((s) => s.error);
  const pill = (active: boolean) =>
    cn(
      "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition",
      active ? "border-accent bg-accent/10 text-accent" : "border-line bg-surface text-ink-2 hover:bg-surface-2",
    );
  return (
    <div>
      <div role="tablist" aria-label="Liga" className="flex flex-wrap gap-2">
        <button type="button" role="tab" aria-selected={tab === UNI} onClick={() => onChange(UNI)} className={pill(tab === UNI)}>
          Uni-Liga
        </button>
        {leagues.map((l) => (
          <button key={l.id} type="button" role="tab" aria-selected={tab === l.id} onClick={() => onChange(l.id)} className={pill(tab === l.id)}>
            <span className="max-w-40 truncate">{l.name}</span>
          </button>
        ))}
        <button type="button" role="tab" aria-selected={tab === "neu"} onClick={() => onChange("neu")} className={pill(tab === "neu")}>
          <Plus className="size-4" /> Private Liga
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-bad">Private Ligen: {error}</p>}
    </div>
  );
}

/** Einladungen an mich: annehmen oder ablehnen. */
export function InviteCards({ onJoined }: { onJoined: (league: string) => void }) {
  const invites = useLeagues((s) => s.invites);
  return invites.map((i) => <InviteCard key={i.league} invite={i} onJoined={onJoined} />);
}

function InviteCard({ invite, onJoined }: { invite: InviteDoc; onJoined: (league: string) => void }) {
  const { busy, error, run } = useAction();
  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Mail className="size-5 shrink-0 text-accent" />
        <p className="min-w-40 flex-1">
          <span className="font-semibold">{invite.from}</span> lädt dich in die Liga{" "}
          <span className="font-semibold">„{invite.leagueName}“</span> ein.
        </p>
        <div className="flex gap-2">
          <Button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await acceptInvite(invite);
                onJoined(invite.league);
              })
            }
          >
            <Check className="size-4" /> Beitreten
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => void run(() => dropInvite(invite))}>
            Ablehnen
          </Button>
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-bad">{error}</p>}
    </section>
  );
}

/** Liga erstellen (ohne league) bzw. Mitglieder und Einladungen einer privaten Liga verwalten. */
export function LeagueManager({
  league,
  people,
  onChange,
}: {
  league?: LeagueDoc;
  people: Row[];
  onChange: (t: LeagueTab) => void;
}) {
  return league ? <Manage league={league} people={people} onChange={onChange} /> : <Create onChange={onChange} />;
}

function Create({ onChange }: { onChange: (t: LeagueTab) => void }) {
  const { busy, error, run } = useAction();
  const [name, setName] = useState("");
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Private Liga erstellen</h2>
      <p className="mt-1 text-sm text-muted">Nur Leute, die du über ihre E-Mail-Adresse einlädst, können beitreten.</p>
      <form
        className="mt-4 flex gap-2 max-sm:flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => onChange(await createLeague(name)));
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={LEAGUE_NAME_MAX}
          placeholder="Name der Liga"
          aria-label="Name der Liga"
          required
          className={field}
        />
        <Button type="submit" className="shrink-0" disabled={busy || !name.trim()}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Erstellen
        </Button>
      </form>
      {error && <p className="mt-3 text-sm text-bad">{error}</p>}
    </section>
  );
}

const noSubscribe = () => () => undefined;

function Manage({ league, people, onChange }: { league: LeagueDoc; people: Row[]; onChange: (t: LeagueTab) => void }) {
  const myId = useAuth((s) => s.session?.uid);
  const allSent = useLeagues((s) => s.sent);
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState(league.members.length === 1);
  const [emails, setEmails] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const appUrl = useSyncExternalStore(noSubscribe, () => `${window.location.origin}${BASE_PATH}/leaderboard/`, () => "");

  const owner = league.owner === myId;
  const sent = allSent.filter((i) => i.league === league.id);
  const nameOf = (uid: string) => people.find((p) => p.id === uid)?.name ?? "Unbekannt";

  const invite = () =>
    run(async () => {
      setHint(null);
      const { emails: list, invalid } = parseEmails(emails);
      if (invalid.length) throw new Error(`Das ist keine gültige E-Mail-Adresse: ${invalid.join(", ")}`);
      const fresh = await inviteToLeague(league, list);
      setEmails("");
      setHint(
        fresh.length
          ? "Eingeladen. Die App verschickt keine E-Mail: Sag deinen Freunden Bescheid, zum Beispiel mit „E-Mail schreiben“."
          : "Diese Adressen sind schon eingeladen.",
      );
    });

  return (
    <section className="card">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-5 py-4 text-left"
      >
        <Users className="size-5 shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{league.name}</span>
          <span className="block text-sm text-muted">
            {league.members.length} {league.members.length === 1 ? "Mitglied" : "Mitglieder"}
            {owner && sent.length > 0 && ` · ${sent.length} eingeladen`}
          </span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-accent">{open ? "Schließen" : owner ? "Verwalten" : "Mitglieder"}</span>
      </button>

      {open && (
        <div className="space-y-5 border-t border-line p-5">
          {owner && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void invite();
              }}
            >
              <label htmlFor="league-emails" className="text-sm font-semibold">
                Freunde einladen
              </label>
              <div className="mt-2 flex gap-2 max-sm:flex-col">
                <input
                  id="league-emails"
                  value={emails}
                  onChange={(e) => setEmails(e.target.value)}
                  inputMode="email"
                  autoCapitalize="none"
                  autoComplete="off"
                  placeholder="anna@uni.de, ben@uni.de"
                  className={field}
                />
                <Button type="submit" className="shrink-0" disabled={busy || !emails.trim()}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <MailPlus className="size-4" />} Einladen
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted">
                Die Einladung erscheint hier in der Rangliste, sobald sich jemand mit genau dieser Adresse anmeldet.
              </p>
              {hint && <p className="mt-2 text-sm text-good">{hint}</p>}
            </form>
          )}

          {owner && sent.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Noch nicht beigetreten</h3>
                <a
                  href={inviteMailto(sent.map((i) => i.email), league.name, appUrl)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
                >
                  <Mail className="size-4" /> E-Mail schreiben
                </a>
              </div>
              <ul className="mt-1 divide-y divide-line">
                {sent.map((i) => (
                  <li key={i.email} className="flex min-h-11 items-center gap-3">
                    <span className="min-w-0 flex-1 truncate text-sm">{i.email}</span>
                    <IconButton label={`Einladung an ${i.email} zurückziehen`} disabled={busy} onClick={() => void run(() => dropInvite(i))} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold">Mitglieder</h3>
            <ul className="mt-1 divide-y divide-line">
              {league.members.map((uid) => (
                <li key={uid} className="flex min-h-11 items-center gap-3 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {nameOf(uid)}
                    {uid === league.owner && <span className="text-muted"> · hat die Liga gegründet</span>}
                  </span>
                  {owner && uid !== myId && (
                    <IconButton
                      label={`${nameOf(uid)} entfernen`}
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`${nameOf(uid)} aus „${league.name}“ entfernen?`)) void run(() => removeFromLeague(league.id, uid));
                      }}
                    />
                  )}
                </li>
              ))}
            </ul>
          </div>

          {renaming !== null && (
            <form
              className="flex gap-2 max-sm:flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await renameLeague(league.id, renaming);
                  setRenaming(null);
                });
              }}
            >
              <input
                value={renaming}
                onChange={(e) => setRenaming(e.target.value)}
                maxLength={LEAGUE_NAME_MAX}
                aria-label="Neuer Name der Liga"
                autoFocus
                className={field}
              />
              <Button type="submit" className="shrink-0" disabled={busy || !renaming.trim()}>
                Speichern
              </Button>
            </form>
          )}

          <div className="flex flex-wrap gap-2">
            {owner ? (
              <>
                {renaming === null && (
                  <Button variant="secondary" onClick={() => setRenaming(league.name)}>
                    <Pencil className="size-4" /> Umbenennen
                  </Button>
                )}
                <Button
                  variant="ghost"
                  className="text-bad"
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(`„${league.name}“ für alle Mitglieder auflösen? Das lässt sich nicht rückgängig machen.`)) return;
                    void run(async () => {
                      await deleteLeague(league.id);
                      onChange(UNI);
                    });
                  }}
                >
                  <Trash2 className="size-4" /> Liga auflösen
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                className="text-bad"
                disabled={busy || !myId}
                onClick={() => {
                  if (!window.confirm(`„${league.name}“ verlassen? Zurück kommst du nur mit einer neuen Einladung.`)) return;
                  void run(async () => {
                    await removeFromLeague(league.id, myId!);
                    onChange(UNI);
                  });
                }}
              >
                <LogOut className="size-4" /> Liga verlassen
              </Button>
            )}
          </div>
          {error && <p className="text-sm text-bad">{error}</p>}
        </div>
      )}
    </section>
  );
}

function IconButton({ label, disabled, onClick }: { label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-10 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-40"
    >
      <X className="size-4" />
    </button>
  );
}
