"use client";

import { Check, Eye, EyeOff, Loader2, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { APP_NAME } from "@/config";
import { sendPasswordReset, signIn, signUp } from "@/lib/auth";
import { NAME_MAX } from "@/lib/ranking";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";
import { Button } from "./ui";

export type AuthMode = "login" | "register" | "reset";
type Mode = AuthMode;

const field =
  "h-12 w-full rounded-md border border-line-strong bg-surface px-4 text-[15px] outline-none transition focus:border-accent";

/**
 * Anmelden, Registrieren oder Passwort zurücksetzen – vor der App, solange niemand angemeldet ist.
 * context: steht über der Überschrift, z. B. das auf der Website gewählte Semester.
 */
export function AuthScreen({ initialMode = "login", context }: { initialMode?: Mode; context?: React.ReactNode } = {}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const switchTo = (m: Mode) => {
    setMode(m);
    setError(null);
    setInfo(null);
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === "register") await signUp(name, email, password);
      else if (mode === "login") await signIn(email, password);
      else {
        await sendPasswordReset(email);
        setInfo(
          "If there is an account with this address, a reset email is on its way. Check your spam folder too.",
        );
      }
    } catch (e) {
      setError(e instanceof TypeError ? "No connection. Are you online?" : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const title = { login: "Welcome back", register: "Create account", reset: "Forgot password" }[mode];

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <Pitch />
      <div className="flex justify-center px-5 py-8 sm:items-center sm:py-10">
        <div className="w-full max-w-sm">
          <Wordmark className="lg:hidden" />
          {context && <div className="mt-10 lg:mt-0">{context}</div>}
          <h1 className={cn("display text-3xl", context ? "mt-6" : "mt-10 lg:mt-0")}>{title}</h1>
          <p className="mt-2 text-sm text-muted">
            {mode === "register"
              ? "With an account, your progress is the same on every device and you join the Uni League automatically."
              : mode === "login"
                ? "Sign in to keep studying."
                : "Enter your email address and we’ll send you a link to set a new password."}
          </p>

          {mode !== "reset" && (
            <div className="mt-6 flex gap-6 border-b border-line" role="tablist">
              {(["login", "register"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => switchTo(m)}
                  className={cn(
                    "-mb-px h-11 border-b-2 font-semibold transition-colors",
                    mode === m ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
                  )}
                >
                  {m === "login" ? "Sign in" : "Sign up"}
                </button>
              ))}
            </div>
          )}

          <form
            className="mt-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            {mode === "register" && (
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-ink-2">Name (visible to everyone in the Uni League)</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={NAME_MAX}
                  autoComplete="nickname"
                  placeholder="e.g. Alex"
                  required
                  className={field}
                />
              </label>
            )}
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-ink-2">Email address</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                inputMode="email"
                required
                className={field}
              />
            </label>
            {mode !== "reset" && (
              <div>
                <label htmlFor="password" className="mb-1 block text-sm font-medium text-ink-2">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={show ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === "register" ? "new-password" : "current-password"}
                    minLength={6}
                    required
                    aria-describedby={mode === "register" ? "password-hint" : undefined}
                    className={cn(field, "pr-12")}
                  />
                  <button
                    type="button"
                    onClick={() => setShow(!show)}
                    aria-label={show ? "Hide password" : "Show password"}
                    className="absolute inset-y-0 right-1 grid w-10 place-items-center text-muted hover:text-ink"
                  >
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {mode === "register" && (
                  <p id="password-hint" className="mt-1 text-xs text-muted">
                    At least 6 characters.
                  </p>
                )}
              </div>
            )}

            {error && <p className="rounded-md bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
            {info && <p className="rounded-md bg-good-soft px-4 py-3 text-sm text-good">{info}</p>}

            <Button type="submit" className="h-12 w-full" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              {mode === "register" ? "Create account" : mode === "login" ? "Sign in" : "Send link"}
            </Button>
          </form>

          <p className="mt-4 text-center text-sm">
            {mode === "login" ? (
              <button type="button" onClick={() => switchTo("reset")} className="font-medium text-accent hover:underline">
                Forgot password?
              </button>
            ) : mode === "reset" ? (
              <button type="button" onClick={() => switchTo("login")} className="font-medium text-accent hover:underline">
                Back to sign in
              </button>
            ) : null}
          </p>
        </div>
      </div>
    </main>
  );
}

/** Name und Logo; führt zur öffentlichen Startseite. */
function Wordmark({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("flex w-fit items-center gap-2.5", className)}>
      <Logo className="size-9" />
      <span className="display text-2xl">{APP_NAME}</span>
    </Link>
  );
}

const SAMPLE = [
  { id: "A", text: "€150.00", why: "That is the profit without discounting. The €1,150 only arrive in a year." },
  { id: "B", text: "€45.45", why: "€1,150 ÷ 1.10 = €1,045.45. Subtract the €1,000 upfront cost." },
  { id: "C", text: "−€45.45", why: "Sign flipped: the present value of the cash inflow is higher than the upfront cost." },
];

/** Linke Hälfte der Anmeldung: wofür die App da ist, gezeigt an einer echten Aufgabe zum Ausprobieren. */
function Pitch() {
  return (
    <section className="hidden flex-col justify-between gap-12 border-r border-line bg-surface-2 p-12 lg:flex xl:p-16">
      <Wordmark />
      <div className="max-w-xl">
        <h2 className="display text-5xl xl:text-6xl">
          Take the exam <span className="marker">before</span> it counts.
        </h2>
        <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-2">
          Past exams and mock exams in the format of your real one, with a worked solution for every question. Whatever you get wrong comes back.
        </p>
      </div>
      <SampleQuestion className="max-w-xl" />
    </section>
  );
}

/** Beispielaufgabe zum Ausprobieren (Anmeldung und Website). */
export function SampleQuestion({ className }: { className?: string }) {
  const [pick, setPick] = useState<string | null>(null);
  const chosen = SAMPLE.find((o) => o.id === pick);
  return (
      <div className={cn("rounded-lg border border-line-strong bg-surface p-6", className)}>
        <p className="flex justify-between gap-4 border-b border-line pb-3 text-sm text-muted">
          <span>Corporate Finance, question 4</span>
          <span>2 points</span>
        </p>
        <p className="mt-4 font-medium leading-relaxed">
          A project costs €1,000 today and pays €1,150 in one year. The cost of capital is 10%. What is its net present value?
        </p>
        <ul className="mt-4 grid grid-cols-3 gap-2">
          {SAMPLE.map((o) => {
            const right = o.id === "B";
            return (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => setPick(o.id)}
                  aria-pressed={pick === o.id}
                  className={cn(
                    "flex h-11 w-full items-center gap-1.5 rounded-md border px-2.5 text-sm tabular-nums transition-colors sm:gap-2 sm:px-3",
                    pick && right
                      ? "border-good bg-good-soft font-semibold text-good"
                      : pick === o.id
                        ? "border-bad bg-bad-soft font-semibold text-bad"
                        : "border-line-strong hover:border-ink",
                  )}
                >
                  <span className="font-semibold">{o.id}</span>
                  <span className="flex-1 whitespace-nowrap text-left">{o.text}</span>
                  {pick && right && <Check className="size-4 shrink-0" strokeWidth={3} />}
                  {pick === o.id && !right && <X className="size-4 shrink-0" strokeWidth={3} />}
                </button>
              </li>
            );
          })}
        </ul>
        <p aria-live="polite" className="mt-4 min-h-12 text-sm leading-relaxed text-muted">
          {chosen ? chosen.why : "Try it: tap an answer."}
        </p>
      </div>
  );
}
