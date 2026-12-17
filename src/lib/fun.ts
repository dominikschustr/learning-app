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
  q("🧠", "Your brain just lit up for a second."),
  q("👑", "Take a bow, everyone."),
  q("🕵️", "Suspiciously good. Did you peek?"),
  q("📞", "Harvard called. Just to congratulate you."),
  q("🔥", "Someone call the fire brigade."),
  q("🤌", "Chef’s kiss."),
  q("🦅", "Sharp as an eagle. A very well-read eagle."),
  q("💼", "McKinsey just twitched nervously."),
  q("🎻", "That wasn’t an answer, that was art."),
  q("🥇", "Mum is putting this on the fridge."),
  q("🍀", "Knew it or guessed it? We won’t ask."),
  q("🚀", "Houston, we have no problem."),
  q("😎", "And all that without ChatGPT."),
  q("🧃", "Juicy. Just juicy."),
  q("🧀", "That was cheesy. But the good, aged kind."),
  q("🦖", "With that, the dinosaurs would still be here."),
  q("🛋️", "Time for a lie-down after that one."),
  q("🐙", "Eight arms up for this answer."),
  q("📈", "Analysts are raising your price target."),
  q("🥨", "Twisted question, straight answer."),
  q("🧙", "You’re a wizard. Or you studied."),
  q("🪩", "Your brain is dancing."),
  q("🚨", "Careful, someone is actually learning here."),
  q("🎤", "Drop the mic. Gently, please."),
];

export const BAD_QUIPS: readonly Quip[] = [
  q("🫠", "That question was just rudely worded."),
  q("🌦️", "Blame the weather. Obviously."),
  q("🥔", "Here, a consolation potato."),
  q("🤝", "Bold answer. Wrong, but bold."),
  q("📉", "That was a market correction."),
  q("🐟", "A goldfish would have hesitated too."),
  q("🎨", "Creative! Sadly this isn’t an art exam."),
  q("🪦", "Rest in peace, lovely combo."),
  q("☕", "Your brain is asking for coffee."),
  q("🙈", "Nobody saw that. Except us."),
  q("🧯", "Everything under control. More or less."),
  q("🗿", "…"),
  q("🛰️", "Close. Astronomically speaking."),
  q("🧦", "Wrong, but your socks look great."),
  q("🦆", "It was the duck. It distracted you."),
  q("🧊", "Missed it ice-cold."),
  q("🥲", "At least that’s settled before the exam."),
  q("🪤", "Walked right into it. That’s what that option was for."),
  q("🐌", "Your knowledge is on its way. It took the bus."),
  q("🧻", "Wipe the slate clean. Or use kitchen roll."),
  q("🍝", "Train of thought: spaghetti."),
  q("📠", "The knowledge is coming by fax. Please hold."),
  q("🎢", "It went downhill, but with momentum."),
  q("🦥", "The sloth in you answered that one."),
];

/** Meldungen zwischendurch, ohne dass etwas passiert ist. */
export const INTERJECTIONS: readonly Quip[] = [
  q("🧑‍🏫", "This will be on the exam. Maybe. Who knows."),
  q("💧", "Drink something. Coffee only counts half."),
  q("🪑", "Sit up straight. Yes, you."),
  q("📱", "There’s nothing new on your phone. I checked."),
  q("🦆", "You are being watched."),
  q("🐈", "Somewhere a cat is asleep. You’re studying. Respect."),
  q("🧮", "87% of all statistics are made up. This one too."),
  q("🪟", "It’s only weather out there anyway."),
  q("🥕", "A snack would save the learning curve."),
  q("🤫", "Psst. The ducks are plotting something."),
];

export const NIGHT_INTERJECTIONS: readonly Quip[] = [
  q("🌙", "Your bed is asking if everything’s okay."),
  q("🦉", "Just you and the owls now."),
  q("🧛", "Only vampires study at this hour."),
  q("😴", "Sleep is revision too. Almost scientifically proven."),
];

/** Nachts (23 bis 5 Uhr) geht es ums Schlafen. */
export function interjection(hour: number): Quip {
  return pickFresh(hour >= 23 || hour < 5 ? NIGHT_INTERJECTIONS : INTERJECTIONS);
}

const ESCAPE_QUIPS: readonly Quip[] = [
  q("🦆", "Escaped. Now it’s telling everyone."),
  q("🪽", "Gone. It laughed."),
  q("🦆", "The duck thanks you for safe passage."),
];

const COMBO: Record<number, Quip & { rain: string[] }> = {
  3: { ...q("🌶️", "3 combo! Getting spicy."), rain: ["🌶️"] },
  5: { ...q("🍕", "5 combo! It’s raining pizza."), rain: ["🍕", "🧀"] },
  7: { ...q("🎰", "7 combo! Jackpot."), rain: ["🎰", "🍒", "💰"] },
  10: { ...q("🛩️", "10 combo! Do a barrel roll."), rain: ["🚀", "⭐"] },
  15: { ...q("🦄", "15 combo! Science can’t explain it. Disco!"), rain: ["🦄", "🌈"] },
  20: { ...q("🐐", "20 combo. You’re the GOAT. The ducks are losing it."), rain: ["🐐", "👑"] },
};

/** Besondere Belohnung bei runden Combos; ab 25 bei jeder fünften. */
export function comboPrize(combo: number): (Quip & { rain: string[] }) | null {
  if (COMBO[combo]) return COMBO[combo];
  return combo >= 25 && combo % 5 === 0
    ? { ...q("🛸", `${combo} combo! Are you even human?`), rain: ["🛸", "👽"] }
    : null;
}

/** Nicht ganz ernst gemeintes Urteil am Ende einer Übungs-Session. */
export function funVerdict(accuracy: number): string {
  if (accuracy === 1) return "The Nobel committee has been informed. 🏅";
  if (accuracy >= 0.8) return "You may now wag your finger while talking. ☝️";
  if (accuracy >= 0.6) return "Solid. Like an IKEA shelf with only one screw left over. 🪛";
  if (accuracy >= 0.4) return "The glass is half full. So is the head. 🥛";
  if (accuracy > 0) return "Statistically you could have rolled dice. But you showed up! 🎲";
  return "Zero points. That takes some doing too. 🫡";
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
    say(q("⚔️", `${ducks} ducks bagged. Now they’re striking back!`));
    stampede();
  } else {
    say(q(spec.emoji, spec.quip ?? (ducks === 1 ? "Quack! Your first duck." : `Quack! ${ducks} ducks bagged already.`)));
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
  quack: () => {
    if (!callDuck()) say(q("🥪", "The ducks are on their lunch break."));
  },
  disco: () => {
    say(q("🪩", "Disco! Nobody’s watching. Go ahead and dance."));
    disco();
  },
  pizza: () => void emojiRain(["🍕", "🧀", "🍅"], undefined, 60),
  coffee: () => {
    say(q("☕", "A virtual coffee. Sadly the effect is virtual too."));
    void emojiRain(["☕"]);
  },
  help: () => say(q("🛟", "Breathe in. Breathe out. Next question.")),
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
