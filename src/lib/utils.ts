export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** „1 answer“, „3 answers“ */
export function count(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Lokales Datum als YYYY-MM-DD. */
export function dayKey(date: Date | number = Date.now()): string {
  const d = new Date(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Montag (lokal) der Woche von `date` als YYYY-MM-DD – Schlüssel der Wochenliga. */
export function weekKey(date: Date | number = Date.now()): string {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return dayKey(d);
}

/** Beginn der nächsten Woche (Montag 0:00 lokal) in ms. */
export function nextWeekStart(date: Date | number = Date.now()): number {
  const [y, m, d] = weekKey(date).split("-").map(Number);
  return new Date(y, m - 1, d + 7).getTime();
}

export function addDays(date: Date | number, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function pct(x: number): string {
  return `${Math.round(x * 100)}%`;
}

export function itemKey(subjectId: string, itemId: string): string {
  return `${subjectId}:${itemId}`;
}

/** Hex-Farbe mit Alpha als rgba(). */
export function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Fachfarbe für Symbole und Schrift: im Dunkelmodus aufgehellt, damit sie sich vom Grund abhebt. */
export function tint(hex: string): string {
  return `color-mix(in oklab, ${hex} var(--tint-keep, 100%), white)`;
}

/** Zufällige id (base64url). Nutzt getRandomValues, das auch ohne HTTPS verfügbar ist. */
export function randomId(bytes = 16): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  let s = "";
  for (const b of buf) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
