"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useAuth } from "./auth";
import { playSound, unlockAudio, type SoundName } from "./funsounds";
import { useApp } from "./store";
import { announce } from "./toast";

/**
 * Spaßmodus: Töne, Sprüche, Emoji-Regen, Fassrolle und eine Ente. Schalter unter Einstellungen, gilt je Gerät
 * (localStorage) und ist von Haus aus aus. In Klausuren passiert nichts davon.
 *
 * Insider der Lerngruppe: Adrian hört bei richtigen Antworten immer ein Stöhnen, auch ohne Spaßmodus. Abschalten
 * lässt es sich über den Schalter „Töne“.
 */
type FunState = {
  on: boolean;
  sound: boolean;
  /** gefangene Enten auf diesem Gerät */
  ducks: number;
};

export const useFun = create<FunState>()(
  persist((): FunState => ({ on: false, sound: true, ducks: 0 }), {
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

const GOOD_SOUNDS: SoundName[] = ["groan", "tada", "kaching", "airhorn", "boing"];
const BAD_SOUNDS: SoundName[] = ["trombone", "fart", "buzzer"];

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
];

const COMBO: Record<number, Quip & { rain: string[] }> = {
  3: { ...q("🌶️", "3er-Combo! Wird langsam scharf."), rain: ["🌶️"] },
  5: { ...q("🍕", "5er-Combo! Es regnet Pizza."), rain: ["🍕", "🧀"] },
  10: { ...q("🛩️", "10er-Combo! Machen Sie eine Fassrolle."), rain: ["🚀", "⭐"] },
  15: { ...q("🦄", "15er-Combo! Wissenschaftlich nicht erklärbar."), rain: ["🦄", "🌈"] },
  20: { ...q("🐐", "20er-Combo. Du bist die Ziege."), rain: ["🐐", "👑"] },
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
type FunStage = { bubble: Bubble | null; ducksSent: number };

/** Was gerade auf dem Bildschirm passiert (nicht gespeichert); gezeichnet von components/FunLayer.tsx. */
export const useFunStage = create<FunStage>()(() => ({ bubble: null, ducksSent: 0 }));

let nextId = 1;

export function say(quip: Quip, ms = 2400) {
  const id = nextId++;
  useFunStage.setState({ bubble: { ...quip, id } });
  setTimeout(() => {
    if (useFunStage.getState().bubble?.id === id) useFunStage.setState({ bubble: null });
  }, ms);
}

export const sendDuck = () => useFunStage.setState((s) => ({ ducksSent: s.ducksSent + 1 }));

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
const barrelRoll = () => moveMain([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], 1100);

const adrian = () => isAdrian(useAuth.getState().session?.name);

/** Nach jeder beantworteten Frage (Üben, Blitzrunde). quick: in der Blitzrunde keine Sprüche, die Zeit läuft. */
export function funAnswer({ correct, combo, quick = false }: { correct: boolean; combo: number; quick?: boolean }) {
  const { on, sound } = useFun.getState();
  const name = soundFor({ correct, on, sound, adrian: adrian() }, pickFresh);
  if (name) playSound(name);
  if (!on) return;

  const prize = correct ? comboPrize(combo) : null;
  if (prize) void emojiRain(prize.rain);
  if (!correct) shake();
  if (quick) return;
  if (combo === 10 && correct) barrelRoll();
  say(prize ?? pickFresh(correct ? GOOD_QUIPS : BAD_QUIPS));
}

/** Eine Ente wurde angeklickt. Beim ersten Mal gibt es das Abzeichen (auch für alle, die schon vorher Enten gefangen haben). */
export function catchDuck(origin: { x: number; y: number }) {
  const ducks = useFun.getState().ducks + 1;
  useFun.setState({ ducks });
  if (useFun.getState().sound) playSound("quack");
  void emojiRain(["🪶", "💛"], origin, 18);
  say(q("🦆", ducks === 1 ? "Quak! Deine erste Ente." : `Quak! Schon ${ducks} Enten gefangen.`));
  const achievements = useApp.getState().unlockAchievements(["duck-1"]);
  if (achievements.length) announce({ xp: 0, levelUp: null, goalReached: false, achievements });
}

/** Kostprobe für die Einstellungen. */
export function funDemo() {
  if (useFun.getState().sound) playSound(pickFresh(GOOD_SOUNDS));
  void emojiRain(pickFresh([["🍕", "🧀"], ["🦄", "🌈"], ["🐐", "👑"], ["🛸", "👽"]]));
  say(pickFresh(GOOD_QUIPS));
  sendDuck();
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
