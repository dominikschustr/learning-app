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
      setError(e instanceof TypeError ? "No connection. Are you online?" : (e as Error).message);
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
      "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border px-4 text-sm font-semibold transition",
      active ? "border-accent bg-accent/10 text-accent" : "border-line bg-surface text-ink-2 hover:bg-surface-2",
    );
  return (
    <div>
      <div role="tablist" aria-label="League" className="flex flex-wrap gap-2">
        <button type="button" role="tab" aria-selected={tab === UNI} onClick={() => onChange(UNI)} className={pill(tab === UNI)}>
          Uni League
        </button>
        {leagues.map((l) => (
          <button key={l.id} type="button" role="tab" aria-selected={tab === l.id} onClick={() => onChange(l.id)} className={pill(tab === l.id)}>
            <span className="max-w-40 truncate">{l.name}</span>
          </button>
        ))}
        <button type="button" role="tab" aria-selected={tab === "neu"} onClick={() => onChange("neu")} className={pill(tab === "neu")}>
          <Plus className="size-4" /> Private league
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-bad">Private leagues: {error}</p>}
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
          <span className="font-semibold">{invite.from}</span> invites you to the league{" "}
          <span className="font-semibold">“{invite.leagueName}”</span>.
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
            <Check className="size-4" /> Join
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => void run(() => dropInvite(invite))}>
            Decline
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
      <h2 className="text-lg font-semibold">Create a private league</h2>
      <p className="mt-1 text-sm text-muted">Only people you invite by email address can join.</p>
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
          placeholder="League name"
          aria-label="League name"
          required
          className={field}
        />
        <Button type="submit" className="shrink-0" disabled={busy || !name.trim()}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Create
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
  const nameOf = (uid: string) => people.find((p) => p.id === uid)?.name ?? "Unknown";

  const invite = () =>
    run(async () => {
      setHint(null);
      const { emails: list, invalid } = parseEmails(emails);
      if (invalid.length) throw new Error(`This is not a valid email address: ${invalid.join(", ")}`);
      const fresh = await inviteToLeague(league, list);
      setEmails("");
      setHint(
        fresh.length
          ? "Invited. The app doesn’t send emails, so let your friends know, for example with “Write email”."
          : "These addresses have already been invited.",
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
            {league.members.length} {league.members.length === 1 ? "member" : "members"}
            {owner && sent.length > 0 && ` · ${sent.length} invited`}
          </span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-accent">{open ? "Close" : owner ? "Manage" : "Members"}</span>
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
                Invite friends
              </label>
              <div className="mt-2 flex gap-2 max-sm:flex-col">
                <input
                  id="league-emails"
                  value={emails}
                  onChange={(e) => setEmails(e.target.value)}
                  inputMode="email"
                  autoCapitalize="none"
                  autoComplete="off"
                  placeholder="anna@uni.edu, ben@uni.edu"
                  className={field}
                />
                <Button type="submit" className="shrink-0" disabled={busy || !emails.trim()}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <MailPlus className="size-4" />} Invite
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted">
                The invitation appears here on the leaderboard as soon as someone signs in with exactly this address.
              </p>
              {hint && <p className="mt-2 text-sm text-good">{hint}</p>}
            </form>
          )}

          {owner && sent.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Not joined yet</h3>
                <a
                  href={inviteMailto(sent.map((i) => i.email), league.name, appUrl)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline"
                >
                  <Mail className="size-4" /> Write email
                </a>
              </div>
              <ul className="mt-1 divide-y divide-line">
                {sent.map((i) => (
                  <li key={i.email} className="flex min-h-11 items-center gap-3">
                    <span className="min-w-0 flex-1 truncate text-sm">{i.email}</span>
                    <IconButton label={`Withdraw invitation to ${i.email}`} disabled={busy} onClick={() => void run(() => dropInvite(i))} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h3 className="text-sm font-semibold">Members</h3>
            <ul className="mt-1 divide-y divide-line">
              {league.members.map((uid) => (
                <li key={uid} className="flex min-h-11 items-center gap-3 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {nameOf(uid)}
                    {uid === league.owner && <span className="text-muted"> · founded the league</span>}
                  </span>
                  {owner && uid !== myId && (
                    <IconButton
                      label={`Remove ${nameOf(uid)}`}
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`Remove ${nameOf(uid)} from “${league.name}”?`)) void run(() => removeFromLeague(league.id, uid));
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
                aria-label="New league name"
                autoFocus
                className={field}
              />
              <Button type="submit" className="shrink-0" disabled={busy || !renaming.trim()}>
                Save
              </Button>
            </form>
          )}

          <div className="flex flex-wrap gap-2">
            {owner ? (
              <>
                {renaming === null && (
                  <Button variant="secondary" onClick={() => setRenaming(league.name)}>
                    <Pencil className="size-4" /> Rename
                  </Button>
                )}
                <Button
                  variant="ghost"
                  className="text-bad"
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(`Close “${league.name}” for all members? This can’t be undone.`)) return;
                    void run(async () => {
                      await deleteLeague(league.id);
                      onChange(UNI);
                    });
                  }}
                >
                  <Trash2 className="size-4" /> Close league
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                className="text-bad"
                disabled={busy || !myId}
                onClick={() => {
                  if (!window.confirm(`Leave “${league.name}”? You can only come back with a new invitation.`)) return;
                  void run(async () => {
                    await removeFromLeague(league.id, myId!);
                    onChange(UNI);
                  });
                }}
              >
                <LogOut className="size-4" /> Leave league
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
      className="grid size-10 shrink-0 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-ink disabled:opacity-40"
    >
      <X className="size-4" />
    </button>
  );
}
