"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { DUCKS, type DuckKind } from "@/lib/ducks";
import { escapeDuck, hitDuck, interjection, say, SECRETS, sendDuck, typeSecret, useFun, useFunStage, type Duck } from "@/lib/fun";
import { cn } from "@/lib/utils";

/** Erste Ente nach 25 Sekunden, danach alle zwei bis vier Minuten. */
const FIRST_DUCK = 25_000;
const nextDuck = () => 120_000 + Math.random() * 120_000;
/** Zwischenrufe alle vier bis acht Minuten. */
const nextRemark = () => 240_000 + Math.random() * 240_000;

const TAB_TITLES = ["🥺 Komm zurück …", "🦆 Die Ente vermisst dich", "👀 Social Media ist nicht klausurrelevant"];

/** Alles, was der Spaßmodus über die Seite legt: Sprechblase, Enten, Zwischenrufe, Geheimwörter, Tab-Titel. In Klausuren bleibt es ruhig. */
export function FunLayer() {
  const on = useFun((s) => s.on);
  const exam = /\/exam\/?$/.test(usePathname());
  return on && !exam ? <Stage /> : null;
}

function Stage() {
  const bubble = useFunStage((s) => s.bubble);
  const ducks = useFunStage((s) => s.ducks);

  useEffect(() => {
    let timer = setTimeout(function walk() {
      // im Hintergrund-Tab würden sich die Enten stauen
      if (!document.hidden) sendDuck();
      timer = setTimeout(walk, nextDuck());
    }, FIRST_DUCK);
    return () => {
      clearTimeout(timer);
      useFunStage.setState({ ducks: [] });
    };
  }, []);

  useEffect(() => {
    let timer = setTimeout(function remark() {
      if (!document.hidden && !useFunStage.getState().bubble) say(interjection(new Date().getHours()), 4000);
      timer = setTimeout(remark, nextRemark());
    }, nextRemark());
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let typed = "";
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (e.metaKey || e.ctrlKey || e.altKey || el?.isContentEditable || el?.closest("input, textarea, select")) return;
      const next = typeSecret(typed, e.key);
      typed = next.typed;
      if (next.word) SECRETS[next.word]();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Tab verlassen: der Titel ruft zurück
  useEffect(() => {
    let title: string | null = null;
    const restore = () => {
      if (title !== null) document.title = title;
      title = null;
    };
    const onChange = () => {
      if (!document.hidden) return restore();
      title = document.title;
      document.title = TAB_TITLES[Math.floor(Math.random() * TAB_TITLES.length)];
    };
    document.addEventListener("visibilitychange", onChange);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      restore();
    };
  }, []);

  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 top-[calc(4.5rem+env(safe-area-inset-top))] z-30 flex justify-center px-4"
      >
        <AnimatePresence mode="wait">
          {bubble && (
            <motion.div
              key={bubble.id}
              initial={{ opacity: 0, y: -14, scale: 0.8, rotate: -3 }}
              animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.12 } }}
              transition={{ type: "spring", stiffness: 500, damping: 18 }}
              className="card flex max-w-sm items-center gap-3 px-4 py-2.5"
            >
              <span className="text-3xl leading-none">{bubble.emoji}</span>
              <span className="font-semibold leading-snug">{bubble.text}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {ducks.map((d) => (
          <DuckButton key={d.id} duck={d} />
        ))}
      </AnimatePresence>
    </>
  );
}

/** Reihenfolge der Filter zählt: erst einfarbig (sepia), dann umfärben. */
const LOOK: Record<DuckKind, string> = {
  normal: "text-4xl",
  ninja: "text-4xl [filter:brightness(0.25)_saturate(0.5)]",
  zombie: "text-4xl [filter:sepia(1)_hue-rotate(55deg)_saturate(3.5)]",
  gold: "text-4xl [filter:sepia(1)_saturate(6)_brightness(1.05)]",
  goose: "text-7xl",
  chick: "text-3xl",
};
const BADGE: Partial<Record<DuckKind, string>> = { zombie: "🧟", gold: "✨" };

/** Wer Bewegung reduziert hat, bekommt eine stille Ente, die eine Weile dasitzt. */
const SIT = 10;

/** Läuft am unteren Rand durchs Bild, hinter den Knöpfen, damit sie keine Klicks abfängt. */
function DuckButton({ duck }: { duck: Duck }) {
  const reduced = useReducedMotion();
  const { id, kind, hp, delay, seconds, lift } = duck;
  const spec = DUCKS[kind];

  useEffect(() => {
    if (!reduced) return;
    const timer = setTimeout(() => escapeDuck(id), (delay + SIT) * 1000);
    return () => clearTimeout(timer);
  }, [reduced, id, delay]);

  return (
    <motion.button
      type="button"
      tabIndex={-1}
      aria-hidden
      data-duck={kind}
      initial={reduced ? { x: `${10 + ((id * 37) % 70)}vw` } : { x: "102vw" }}
      animate={reduced ? undefined : { x: "-24vw", transition: { duration: seconds, delay, ease: "linear" } }}
      exit={reduced ? { opacity: 0 } : { rotate: 180, y: 90, opacity: 0, transition: { duration: 0.55, ease: "easeIn" } }}
      onAnimationComplete={() => {
        if (!reduced) escapeDuck(id);
      }}
      onClick={(e) => hitDuck(id, { x: e.clientX / innerWidth, y: e.clientY / innerHeight })}
      style={{ bottom: `calc(${0.25 + lift}rem + env(safe-area-inset-bottom))` }}
      className="fixed left-0 z-[5] cursor-crosshair select-none p-2 leading-none"
    >
      {spec.hp > 1 && hp < spec.hp && (
        <span className="absolute inset-x-0 -top-2 whitespace-nowrap text-center text-xs">{"❤️".repeat(hp)}</span>
      )}
      {/* key: jeder Treffer lässt sie kurz zusammenzucken */}
      <motion.span key={hp} className="inline-block" initial={hp < spec.hp && !reduced ? { scale: 0.6 } : false} animate={{ scale: 1 }}>
        <motion.span
          className={cn("inline-block", LOOK[kind])}
          animate={reduced ? undefined : { rotate: [-9, 9], y: [0, -5] }}
          transition={{ duration: kind === "ninja" ? 0.12 : 0.28, repeat: Infinity, repeatType: "reverse" }}
        >
          {spec.emoji}
        </motion.span>
      </motion.span>
      {BADGE[kind] && <span className="absolute right-0 top-0 text-base">{BADGE[kind]}</span>}
    </motion.button>
  );
}
