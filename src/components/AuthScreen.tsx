"use client";

import { Check, Eye, EyeOff, Loader2, X } from "lucide-react";
import { useState } from "react";
import { APP_NAME } from "@/config";
import { sendPasswordReset, signIn, signUp } from "@/lib/auth";
import { NAME_MAX } from "@/lib/ranking";
import { cn } from "@/lib/utils";
import { Logo } from "./Logo";
import { Button } from "./ui";

type Mode = "login" | "register" | "reset";

const field =
  "h-12 w-full rounded-md border border-line-strong bg-surface px-4 text-[15px] outline-none transition focus:border-accent";

/** Anmelden, Registrieren oder Passwort zurücksetzen – vor der App, solange niemand angemeldet ist. */
export function AuthScreen() {
  const [mode, setMode] = useState<Mode>("login");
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
          "Wenn es ein Konto mit dieser Adresse gibt, ist eine E-Mail zum Zurücksetzen unterwegs. Schau auch im Spam-Ordner nach.",
        );
      }
    } catch (e) {
      setError(e instanceof TypeError ? "Keine Verbindung – bist du online?" : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const title = { login: "Willkommen zurück", register: "Konto erstellen", reset: "Passwort vergessen" }[mode];

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <Pitch />
      <div className="flex justify-center px-5 py-8 sm:items-center sm:py-10">
        <div className="w-full max-w-sm">
          <Wordmark className="lg:hidden" />
          <h1 className="display mt-10 text-3xl lg:mt-0">{title}</h1>
          <p className="mt-2 text-sm text-muted">
            {mode === "register"
              ? "Mit deinem Konto ist dein Lernstand auf allen Geräten gleich, und du bist automatisch in der Uni-Liga dabei."
              : mode === "login"
                ? "Melde dich an, um weiterzulernen."
                : "Gib deine E-Mail-Adresse ein, dann schicken wir dir einen Link für ein neues Passwort."}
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
                  {m === "login" ? "Anmelden" : "Registrieren"}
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
                <span className="mb-1 block text-sm font-medium text-ink-2">Name (für alle in der Uni-Liga sichtbar)</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={NAME_MAX}
                  autoComplete="nickname"
                  placeholder="z. B. Alex"
                  required
                  className={field}
                />
              </label>
            )}
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-ink-2">E-Mail-Adresse</span>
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
                  Passwort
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
                    aria-label={show ? "Passwort verbergen" : "Passwort anzeigen"}
                    className="absolute inset-y-0 right-1 grid w-10 place-items-center text-muted hover:text-ink"
                  >
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
                {mode === "register" && (
                  <p id="password-hint" className="mt-1 text-xs text-muted">
                    Mindestens 6 Zeichen.
                  </p>
                )}
              </div>
            )}

            {error && <p className="rounded-md bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
            {info && <p className="rounded-md bg-good-soft px-4 py-3 text-sm text-good">{info}</p>}

            <Button type="submit" className="h-12 w-full" disabled={busy}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              {mode === "register" ? "Konto erstellen" : mode === "login" ? "Anmelden" : "Link senden"}
            </Button>
          </form>

          <p className="mt-4 text-center text-sm">
            {mode === "login" ? (
              <button type="button" onClick={() => switchTo("reset")} className="font-medium text-accent hover:underline">
                Passwort vergessen?
              </button>
            ) : mode === "reset" ? (
              <button type="button" onClick={() => switchTo("login")} className="font-medium text-accent hover:underline">
                Zurück zur Anmeldung
              </button>
            ) : null}
          </p>
        </div>
      </div>
    </main>
  );
}

function Wordmark({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-center gap-2.5", className)}>
      <Logo className="size-9" />
      <span className="display text-2xl">{APP_NAME}</span>
    </p>
  );
}

const SAMPLE = [
  { id: "A", text: "150,00 €", why: "Das ist der Gewinn ohne Abzinsung. Die 1.150 € kommen erst in einem Jahr." },
  { id: "B", text: "45,45 €", why: "1.150 € ÷ 1,10 = 1.045,45 €. Davon gehen die 1.000 € Anschaffung ab." },
  { id: "C", text: "–45,45 €", why: "Vorzeichen vertauscht: Der Barwert der Einzahlung ist höher als die Anschaffung." },
];

/** Linke Hälfte der Anmeldung: wofür die App da ist, gezeigt an einer echten Aufgabe zum Ausprobieren. */
function Pitch() {
  const [pick, setPick] = useState<string | null>(null);
  const chosen = SAMPLE.find((o) => o.id === pick);
  return (
    <section className="hidden flex-col justify-between gap-12 border-r border-line bg-surface-2 p-12 lg:flex xl:p-16">
      <Wordmark />
      <div className="max-w-xl">
        <h2 className="display text-5xl xl:text-6xl">
          Schreib die Klausur, <span className="marker">bevor</span> sie zählt.
        </h2>
        <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-2">
          Probeklausuren im Format deiner Prüfung, mit Lösungsweg zu jeder Aufgabe. Was du falsch hast, kommt wieder dran.
        </p>
      </div>
      <div className="max-w-xl rounded-lg border border-line-strong bg-surface p-6">
        <p className="flex justify-between gap-4 border-b border-line pb-3 text-sm text-muted">
          <span>Corporate Finance, Aufgabe 4</span>
          <span>2 Punkte</span>
        </p>
        <p className="mt-4 font-medium leading-relaxed">
          Ein Projekt kostet heute 1.000 € und zahlt in einem Jahr 1.150 €. Die Kapitalkosten betragen 10 %. Wie hoch ist der
          Kapitalwert?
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
                    "flex h-11 w-full items-center gap-2 rounded-md border px-3 text-sm tabular-nums transition-colors",
                    pick && right
                      ? "border-good bg-good-soft font-semibold text-good"
                      : pick === o.id
                        ? "border-bad bg-bad-soft font-semibold text-bad"
                        : "border-line-strong hover:border-ink",
                  )}
                >
                  <span className="font-semibold">{o.id}</span>
                  <span className="flex-1 text-left">{o.text}</span>
                  {pick && right && <Check className="size-4 shrink-0" strokeWidth={3} />}
                  {pick === o.id && !right && <X className="size-4 shrink-0" strokeWidth={3} />}
                </button>
              </li>
            );
          })}
        </ul>
        <p aria-live="polite" className="mt-4 min-h-12 text-sm leading-relaxed text-muted">
          {chosen ? chosen.why : "Probier es aus: Tippe eine Antwort an."}
        </p>
      </div>
    </section>
  );
}
