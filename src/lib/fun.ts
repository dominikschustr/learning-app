"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useAuth } from "./auth";
import { BURST_MS, DUCKS, duckProgress, pickDuck, type DuckKind, type DuckLog } from "./ducks";
import { playSound, unlockAudio, type SoundName } from "./funsounds";
import { ACHIEVEMENTS } from "./gamification";
import { useApp } from "./store";
import { announce } from "./toast";

/**
 * Spaßmodus: Töne, Sprüche, Emoji-Regen, Fassrolle, Disco, Geheimwörter und Enten (Arten siehe ducks.ts). Schalter unter Einstellungen, gilt je Gerät
 * (localStorage) und ist von Haus aus aus. In Klausuren passiert nichts davon.
 *
 * Insider der Lerngruppe: Adrian hört bei richtigen Antworten immer ein Stöhnen, auch ohne Spaßmodus. Abschalten
 * lässt es sich über den Schalter „Töne“.
 */
type FunState = DuckLog & {
  on: boolean;
  sound: boolean;
};

export const useFun = create<FunState>()(
  persist((): FunState => ({ on: false, sound: true, ducks: 0, kinds: {}, escaped: 0, burst: 0 }), {
    name: "lernwerk-fun",
    storage: createJSONStorage(() => localStorage),
    skipHydration: true,
  }),
);

/** Gilt der Anzeigename als Adrian? „Adrian“, „adrian k.“ ja, „Adriana“ nein. */
export function isAdrian(name: string | undefined): boolean {
  return /^adrian(?!\p{L})/iu.test((name ?? "").trim());
}

// ---------- Auswahl ----------

const GOOD_SOUNDS: SoundName[] = ["groan", "tada", "kaching", "airhorn", "boing", "whistle", "sparkle"];
const BAD_SOUNDS: SoundName[] = ["trombone", "fart", "buzzer", "moo"];

/** Welcher Ton gehört zu einer Antwort? null = still. */
export function soundFor(
  a: { correct: boolean; on: boolean; sound: boolean; adrian: boolean },
  pick: <T>(list: readonly T[]) => T,
): SoundName | null {
  if (!a.sound) return null;
  if (a.correct && a.adrian) return "groan";
  if (!a.on) return null;
  return pick(a.correct ? GOOD_SOUNDS : BAD_SOUNDS);
}

const lastPick = new Map<readonly unknown[], number>();

/** Zufälliger Eintrag, aber nie zweimal hintereinander derselbe. */
export function pickFresh<T>(list: readonly T[], random = Math.random): T {
  const prev = lastPick.get(list);
  const n = prev === undefined || list.length < 2 ? list.length : list.length - 1;
  let i = Math.floor(random() * n);
  if (n < list.length && i >= prev!) i++;
  lastPick.set(list, i);
  return list[i];
}

// ---------- Sprüche ----------

export type Quip = { emoji: string; text: string };

const q = (emoji: string, text: string): Quip => ({ emoji, text });

export const GOOD_QUIPS: readonly Quip[] = [
  q("🧠", "Dein Gehirn hat gerade kurz geleuchtet."),
  q("👑", "Verneigt euch."),
  q("🕵️", "Verdächtig gut. Hast du gespickt?"),
  q("📞", "Harvard hat angerufen. Wollten nur gratulieren."),
  q("🔥", "Jemand soll die Feuerwehr rufen."),
  q("🤌", "Küchenchef-Kuss."),
  q("🦅", "Scharf wie ein Adler. Ein sehr belesener Adler."),
  q("💼", "McKinsey hat soeben nervös gezuckt."),
  q("🎻", "Das war keine Antwort, das war Kunst."),
  q("🥇", "Mama hängt es an den Kühlschrank."),
  q("🍀", "Gewusst oder geraten? Wir fragen nicht."),
  q("🚀", "Houston, wir haben kein Problem."),
  q("😎", "Und das ganz ohne ChatGPT."),
  q("🧃", "Saftig. Einfach saftig."),
  q("🧀", "Das war Käse. Aber der gute, gereifte."),
  q("🦖", "Damit wären die Dinos nicht ausgestorben."),
  q("🛋️", "Darauf erst mal hinlegen."),
  q("🐙", "Acht Arme hoch für diese Antwort."),
  q("📈", "Analysten heben dein Kursziel an."),
  q("🥨", "Verdreht gefragt, gerade geantwortet."),
  q("🧙", "Du bist ein Zauberer. Oder hast gelernt."),
  q("🪩", "Dein Gehirn tanzt."),
  q("🚨", "Achtung, hier lernt jemand wirklich."),
  q("🎤", "Mikro fallen lassen. Bitte vorsichtig."),
];

export const BAD_QUIPS: readonly Quip[] = [
  q("🫠", "Die Frage war einfach unverschämt formuliert."),
  q("🌦️", "Das lag am Wetter. Ganz klar."),
  q("🥔", "Hier, eine Trostkartoffel."),
  q("🤝", "Mutige Antwort. Falsch, aber mutig."),
  q("📉", "Das war eine Marktkorrektur."),
  q("🐟", "Ein Goldfisch hätte auch gezögert."),
  q("🎨", "Kreativ! Leider ist das keine Kunstklausur."),
  q("🪦", "Ruhe in Frieden, schöne Combo."),
  q("☕", "Dein Gehirn verlangt nach Kaffee."),
  q("🙈", "Das hat niemand gesehen. Außer uns."),
  q("🧯", "Alles unter Kontrolle. Mehr oder weniger."),
  q("🗿", "…"),
  q("🛰️", "Knapp daneben. Astronomisch gesehen."),
  q("🧦", "Falsch, aber deine Socken sitzen super."),
  q("🦆", "Das war die Ente. Sie hat dich abgelenkt."),
  q("🧊", "Eiskalt danebengegriffen."),
  q("🥲", "Für die Klausur wäre das jetzt geklärt."),
  q("🪤", "Reingetappt. Genau dafür war die Antwort da."),
  q("🐌", "Dein Wissen ist unterwegs. Es nimmt den Bus."),
  q("🧻", "Schwamm drüber. Oder Küchenrolle."),
  q("🍝", "Gedankengang: Spaghetti."),
  q("📠", "Das Wissen kommt per Fax. Bitte warten."),
  q("🎢", "Es ging bergab, aber mit Schwung."),
  q("🦥", "Das Faultier in dir hat geantwortet."),
];

/** Meldungen zwischendurch, ohne dass etwas passiert ist. */
export const INTERJECTIONS: readonly Quip[] = [
  q("🧑‍🏫", "Das kommt dran. Vielleicht. Wer weiß das schon."),
  q("💧", "Trink was. Kaffee zählt nur halb."),
  q("🪑", "Sitz gerade. Ja, du."),
  q("📱", "Dein Handy hat nichts Neues. Ich habe nachgesehen."),
  q("🦆", "Du wirst beobachtet."),
  q("🐈", "Irgendwo schläft gerade eine Katze. Du lernst. Respekt."),
  q("🧮", "87 % aller Statistiken sind ausgedacht. Diese auch."),
  q("🪟", "Draußen ist auch nur Wetter."),
  q("🥕", "Ein Snack würde die Lernkurve retten."),
  q("🤫", "Psst. Die Enten schmieden einen Plan."),
];

export const NIGHT_INTERJECTIONS: readonly Quip[] = [
  q("🌙", "Dein Bett fragt, ob alles okay ist."),
  q("🦉", "Nur noch du und die Eulen."),
  q("🧛", "Um diese Zeit lernen sonst nur Vampire."),
  q("😴", "Schlaf ist auch Wiederholung. Wissenschaftlich fast belegt."),
];

/** Nachts (23 bis 5 Uhr) geht es ums Schlafen. */
export function interjection(hour: number): Quip {
  return pickFresh(hour >= 23 || hour < 5 ? NIGHT_INTERJECTIONS : INTERJECTIONS);
}

const ESCAPE_QUIPS: readonly Quip[] = [
  q("🦆", "Entkommen. Sie erzählt es jetzt allen."),
  q("🪽", "Weg ist sie. Sie hat gelacht."),
  q("🦆", "Die Ente dankt für das freie Geleit."),
];

const COMBO: Record<number, Quip & { rain: string[] }> = {
  3: { ...q("🌶️", "3er-Combo! Wird langsam scharf."), rain: ["🌶️"] },
  5: { ...q("🍕", "5er-Combo! Es regnet Pizza."), rain: ["🍕", "🧀"] },
  7: { ...q("🎰", "7er-Combo! Jackpot."), rain: ["🎰", "🍒", "💰"] },
  10: { ...q("🛩️", "10er-Combo! Machen Sie eine Fassrolle."), rain: ["🚀", "⭐"] },
  15: { ...q("🦄", "15er-Combo! Wissenschaftlich nicht erklärbar. Disco!"), rain: ["🦄", "🌈"] },
  20: { ...q("🐐", "20er-Combo. Du bist die Ziege. Die Enten flippen aus."), rain: ["🐐", "👑"] },
};

/** Besondere Belohnung bei runden Combos; ab 25 bei jeder fünften. */
export function comboPrize(combo: number): (Quip & { rain: string[] }) | null {
  if (COMBO[combo]) return COMBO[combo];
  return combo >= 25 && combo % 5 === 0
    ? { ...q("🛸", `${combo}er-Combo! Bist du überhaupt ein Mensch?`), rain: ["🛸", "👽"] }
    : null;
}

/** Nicht ganz ernst gemeintes Urteil am Ende einer Übungs-Session. */
export function funVerdict(accuracy: number): string {
  if (accuracy === 1) return "Das Nobelpreis-Komitee wurde informiert. 🏅";
  if (accuracy >= 0.8) return "Du darfst ab sofort beim Reden mit dem Zeigefinger wedeln. ☝️";
  if (accuracy >= 0.6) return "Solide. Wie ein IKEA-Regal, bei dem nur eine Schraube übrig ist. 🪛";
  if (accuracy >= 0.4) return "Das Glas ist halb voll. Der Kopf auch. 🥛";
  if (accuracy > 0) return "Statistisch hättest du auch würfeln können. Aber du warst da! 🎲";
  return "Null Punkte. Auch das muss man erst mal schaffen. 🫡";
}

// ---------- Effekte ----------

type Bubble = Quip & { id: number };
/** Eine Ente auf dem Bildschirm; delay, seconds und lift (rem) streuen den Entensturm. */
export type Duck = { id: number; kind: DuckKind; hp: number; delay: number; seconds: number; lift: number };
type FunStage = { bubble: Bubble | null; ducks: Duck[] };

/** Was gerade auf dem Bildschirm passiert (nicht gespeichert); gezeichnet von components/FunLayer.tsx. */
export const useFunStage = create<FunStage>()(() => ({ bubble: null, ducks: [] }));

let nextId = 1;

export function say(quip: Quip, ms = 2400) {
  const id = nextId++;
  useFunStage.setState({ bubble: { ...quip, id } });
  setTimeout(() => {
    if (useFunStage.getState().bubble?.id === id) useFunStage.setState({ bubble: null });
  }, ms);
}

/** Schickt eine Ente los. Die allererste ist eine gewöhnliche. */
export function sendDuck(kind: DuckKind = useFun.getState().ducks ? pickDuck() : "normal", scatter = false) {
  const { hp, seconds } = DUCKS[kind];
  const duck: Duck = {
    id: nextId++,
    kind,
    hp,
    delay: scatter ? Math.random() * 2.5 : 0,
    seconds: scatter ? seconds * (0.7 + Math.random() * 0.4) : seconds,
    lift: scatter ? Math.random() * 6 : 0,
  };
  useFunStage.setState((s) => ({ ducks: [...s.ducks, duck] }));
}

/** Entensturm: acht auf einmal. */
export function stampede() {
  for (let i = 0; i < 8; i++) sendDuck(undefined, true);
}

/** Gerufene Enten (Geheimwort, „Ausprobieren“) kommen höchstens einmal pro Minute, sonst wären die Abzeichen geschenkt. */
const CALL_PAUSE = 60_000;
let calledAt = -Infinity;

function callDuck(now = Date.now()): boolean {
  if (now - calledAt < CALL_PAUSE) return false;
  calledAt = now;
  sendDuck();
  return true;
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export async function emojiRain(emojis: string[], origin = { x: 0.5, y: 0.35 }, count = 36) {
  if (calm()) return;
  const { default: fire } = await import("canvas-confetti");
  const scalar = 2.6;
  const shapes = emojis.map((text) => fire.shapeFromText({ text, scalar }));
  void fire({ shapes, scalar, particleCount: count, spread: 110, startVelocity: 32, ticks: 160, flat: true, origin });
}

/** Bewegt den Seiteninhalt. Nicht, solange etwas Fixiertes darin offen ist (es würde mitspringen). */
function moveMain(frames: Keyframe[], duration: number) {
  const main = document.querySelector("main");
  if (!main || calm() || main.querySelector(".fixed")) return;
  // um die Mitte des sichtbaren Ausschnitts drehen, nicht um die Mitte einer langen Seite
  const r = main.getBoundingClientRect();
  const transformOrigin = `50% ${innerHeight / 2 - r.top}px`;
  main.animate(frames.map((f) => ({ ...f, transformOrigin })), { duration, easing: "ease-in-out" });
}

const shake = () => moveMain([0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 380);
const jelly = () =>
  moveMain(["1, 1", "1.04, 0.95", "0.97, 1.04", "1.02, 0.98", "1, 1"].map((x) => ({ transform: `scale(${x})` })), 620);
const sag = () => moveMain([0, 5, 2.5, 4, 0].map((x) => ({ transform: `rotate(${x}deg)` })), 1000);
const shrink = () => moveMain([1, 0.8, 0.8, 1].map((x) => ({ transform: `scale(${x})` })), 800);
const BAD_MOVES = [shake, jelly, sag, shrink];

const barrelRoll = () => moveMain([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], 1100);
/** Farben wandern einmal rundherum, dazu etwas Schunkeln. Bewusst langsam, ohne Blitzen. */
const disco = () =>
  moveMain(
    [0, 1, 2, 3, 4, 5, 6].map((i) => ({
      filter: `hue-rotate(${i * 60}deg) saturate(${i % 6 ? 1.6 : 1})`,
      transform: `rotate(${i % 6 ? (i % 2 ? 1.2 : -1.2) : 0}deg)`,
    })),
    5000,
  );
const BIG_SHOWS = [barrelRoll, disco, stampede];

const adrian = () => isAdrian(useAuth.getState().session?.name);

/** Nach jeder beantworteten Frage (Üben, Blitzrunde). quick: in der Blitzrunde keine Sprüche, die Zeit läuft. */
export function funAnswer({ correct, combo, quick = false }: { correct: boolean; combo: number; quick?: boolean }) {
  const { on, sound } = useFun.getState();
  const name = soundFor({ correct, on, sound, adrian: adrian() }, pickFresh);
  if (name) playSound(name);
  if (!on) return;

  const prize = correct ? comboPrize(combo) : null;
  if (prize) void emojiRain(prize.rain);
  if (!correct) pickFresh(BAD_MOVES)();
  if (quick) return;
  if (prize && combo === 10) barrelRoll();
  if (prize && combo === 15) disco();
  if (prize && combo === 20) stampede();
  if (prize && combo >= 25) pickFresh(BIG_SHOWS)();
  say(prize ?? pickFresh(correct ? GOOD_QUIPS : BAD_QUIPS));
}

// ---------- Entenjagd ----------

let recentHits: number[] = [];

/** Alle so viele Enten schlagen die Enten zurück. */
const REVENGE = 25;

const dropDuck = (id: number) => useFunStage.setState((s) => ({ ducks: s.ducks.filter((d) => d.id !== id) }));

/** Vergibt erreichte Enten-Abzeichen. Die Meldung wartet kurz, damit sie die Sprechblase nicht verdeckt. */
function awardDucks() {
  const progress = duckProgress(useFun.getState());
  const reached = ACHIEVEMENTS.filter((a) => (progress[a.id] ?? 0) >= a.target).map((a) => a.id);
  const achievements = useApp.getState().unlockAchievements(reached);
  if (achievements.length) setTimeout(() => announce({ xp: 0, levelUp: null, goalReached: false, achievements }), 1800);
}

/** Eine Ente wurde angeklickt: trifft sie, und erlegt sie beim letzten Treffer. */
export function hitDuck(id: number, origin: { x: number; y: number }, now = Date.now()) {
  const duck = useFunStage.getState().ducks.find((d) => d.id === id);
  if (!duck) return;
  const spec = DUCKS[duck.kind];
  const before = useFun.getState();
  const play = (name: SoundName) => before.sound && playSound(name);

  if (duck.hp > 1) {
    useFunStage.setState((s) => ({ ducks: s.ducks.map((d) => (d.id === id ? { ...d, hp: d.hp - 1 } : d)) }));
    play(duck.kind === "goose" ? "honk" : "quack");
    if (spec.hurt && duck.hp === spec.hp) say(q(spec.emoji, spec.hurt));
    return;
  }

  dropDuck(id);
  const ducks = before.ducks + spec.worth;
  if (spec.worth) recentHits = [...recentHits.filter((t) => now - t < BURST_MS), now];
  useFun.setState({
    ducks,
    kinds: { ...before.kinds, [duck.kind]: (before.kinds[duck.kind] ?? 0) + 1 },
    burst: Math.max(before.burst, recentHits.length),
  });
  play(({ gold: "sparkle", goose: "honk", chick: "trombone" } as Partial<Record<DuckKind, SoundName>>)[duck.kind] ?? "quack");
  void emojiRain(duck.kind === "gold" ? ["🪙", "✨"] : ["🪶", "💛"], origin, duck.kind === "goose" ? 40 : 18);

  if (Math.floor(ducks / REVENGE) > Math.floor(before.ducks / REVENGE)) {
    say(q("⚔️", `${ducks} Enten erlegt. Jetzt schlagen sie zurück!`));
    stampede();
  } else {
    say(q(spec.emoji, spec.quip ?? (ducks === 1 ? "Quak! Deine erste Ente." : `Quak! Schon ${ducks} Enten erlegt.`)));
  }
  awardDucks();
}

/** Eine Ente hat es bis zum Rand geschafft. */
export function escapeDuck(id: number) {
  if (!useFunStage.getState().ducks.some((d) => d.id === id)) return;
  dropDuck(id);
  useFun.setState((s) => ({ escaped: s.escaped + 1 }));
  if (!useFunStage.getState().bubble && Math.random() < 0.4) say(pickFresh(ESCAPE_QUIPS));
  awardDucks();
}

// ---------- Geheimwörter ----------

/** Wer eines dieser Wörter irgendwo auf der Seite tippt (nicht in ein Textfeld), löst etwas aus. */
export const SECRETS: Record<string, () => void> = {
  quak: () => {
    if (!callDuck()) say(q("🥪", "Die Enten haben gerade Mittagspause."));
  },
  disco: () => {
    say(q("🪩", "Disco! Niemand sieht zu. Tanz ruhig."));
    disco();
  },
  pizza: () => void emojiRain(["🍕", "🧀", "🍅"], undefined, 60),
  kaffee: () => {
    say(q("☕", "Ein virtueller Kaffee. Wirkt leider auch nur virtuell."));
    void emojiRain(["☕"]);
  },
  hilfe: () => say(q("🛟", "Einatmen. Ausatmen. Nächste Frage.")),
  adrian: () => {
    if (useFun.getState().sound) playSound("groan");
  },
};

/** Hängt eine Taste an die letzten an und meldet das Geheimwort, das damit fertig getippt ist. */
export function typeSecret(typed: string, key: string): { typed: string; word: string | null } {
  if (key.length !== 1) return { typed, word: null };
  const next = (typed + key.toLowerCase()).slice(-12);
  const word = Object.keys(SECRETS).find((w) => next.endsWith(w)) ?? null;
  return { typed: word ? "" : next, word };
}

/** Kostprobe für die Einstellungen. */
export function funDemo() {
  if (useFun.getState().sound) playSound(pickFresh(GOOD_SOUNDS));
  void emojiRain(pickFresh([["🍕", "🧀"], ["🦄", "🌈"], ["🐐", "👑"], ["🛸", "👽"]]));
  say(pickFresh(GOOD_QUIPS));
  pickFresh([...BAD_MOVES, barrelRoll, disco])();
  callDuck();
}

/** Schaltet den Ton bei der ersten Eingabe frei, falls dieses Gerät Töne abspielen darf. */
export function startFunAudio(): () => void {
  const unlock = () => {
    const { on, sound } = useFun.getState();
    if (sound && (on || adrian())) unlockAudio();
  };
  window.addEventListener("pointerup", unlock);
  window.addEventListener("keydown", unlock);
  return () => {
    window.removeEventListener("pointerup", unlock);
    window.removeEventListener("keydown", unlock);
  };
}
