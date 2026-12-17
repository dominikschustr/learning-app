/**
 * Enten des Spaßmodus: Arten, Häufigkeit und was für die Abzeichen zählt. Reine Daten und Rechnung;
 * gezeichnet wird in components/FunLayer.tsx, ausgelöst in lib/fun.ts.
 */
export type DuckKind = "normal" | "gold" | "ninja" | "zombie" | "goose" | "chick";

export type DuckSpec = {
  name: string;
  emoji: string;
  /** Treffer, bis sie erledigt ist */
  hp: number;
  /** Sekunden für einen Weg durchs Bild */
  seconds: number;
  /** relative Häufigkeit */
  weight: number;
  /** zählt so viele Enten */
  worth: number;
  /** Spruch beim Erlegen; ohne Angabe der Zählerstand */
  quip?: string;
  /** Spruch, wenn sie getroffen ist, aber noch steht */
  hurt?: string;
};

export const DUCKS: Record<DuckKind, DuckSpec> = {
  normal: { name: "Mallard", emoji: "🦆", hp: 1, seconds: 13, weight: 55, worth: 1 },
  ninja: { name: "Ninja duck", emoji: "🦆", hp: 1, seconds: 4.5, weight: 13, worth: 1, quip: "Ninja duck caught. It didn’t see you coming either." },
  zombie: { name: "Zombie duck", emoji: "🦆", hp: 2, seconds: 16, weight: 12, worth: 1, quip: "Now it’s really dead. We think.", hurt: "It was already dead. Again!" },
  gold: { name: "Golden duck", emoji: "🦆", hp: 1, seconds: 8, weight: 8, worth: 5, quip: "A golden duck! Counts as five." },
  goose: { name: "Boss goose", emoji: "🪿", hp: 5, seconds: 18, weight: 6, worth: 1, quip: "The boss goose is defeated. Christmas is saved.", hurt: "HONK! Now it’s angry." },
  chick: { name: "Duckling", emoji: "🐥", hp: 1, seconds: 17, weight: 6, worth: 0, quip: "That was a duckling. Proud of yourself?" },
};

export const DUCK_KINDS = Object.keys(DUCKS) as DuckKind[];

/** Zufällige Art nach Häufigkeit. */
export function pickDuck(random = Math.random): DuckKind {
  let r = random() * DUCK_KINDS.reduce((sum, k) => sum + DUCKS[k].weight, 0);
  return DUCK_KINDS.find((k) => (r -= DUCKS[k].weight) < 0) ?? "normal";
}

export type DuckLog = {
  /** erlegte Enten (Goldenten zählen fünffach, Küken gar nicht) */
  ducks: number;
  kinds: Partial<Record<DuckKind, number>>;
  /** entkommen, ohne dass jemand geschossen hat */
  escaped: number;
  /** meiste Treffer innerhalb von BURST_MS */
  burst: number;
};

/** Zeitfenster für den Hattrick */
export const BURST_MS = 5000;

/** Stand je Enten-Abzeichen, vergleichbar mit dessen target in gamification.ts. */
export function duckProgress(log: DuckLog): Record<string, number> {
  const n = (k: DuckKind) => log.kinds[k] ?? 0;
  return {
    "duck-1": log.ducks,
    "duck-10": log.ducks,
    "duck-50": log.ducks,
    "duck-100": log.ducks,
    "duck-ninja": n("ninja"),
    "duck-zombie": n("zombie"),
    "duck-gold": n("gold"),
    "duck-goose": n("goose"),
    "duck-chick": n("chick"),
    "duck-burst": log.burst,
    "duck-escaped": log.escaped,
    "duck-all": DUCK_KINDS.filter((k) => k !== "chick" && n(k) > 0).length,
  };
}
