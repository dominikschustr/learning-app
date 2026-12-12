"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { catchDuck, sendDuck, useFun, useFunStage } from "@/lib/fun";

/** Erste Ente nach 25 Sekunden, danach alle zwei bis vier Minuten. */
const FIRST_DUCK = 25_000;
const nextDuck = () => 120_000 + Math.random() * 120_000;

const TAB_TITLES = ["🥺 Komm zurück …", "🦆 Die Ente vermisst dich", "👀 Social Media ist nicht klausurrelevant"];

/** Alles, was der Spaßmodus über die Seite legt: Sprechblase, Ente, Tab-Titel. In Klausuren bleibt es ruhig. */
export function FunLayer() {
  const on = useFun((s) => s.on);
  const exam = /\/exam\/?$/.test(usePathname());
  return on && !exam ? <Stage /> : null;
}

function Stage() {
  const bubble = useFunStage((s) => s.bubble);

  useEffect(() => {
    let timer = setTimeout(function walk() {
      sendDuck();
      timer = setTimeout(walk, nextDuck());
    }, FIRST_DUCK);
    return () => clearTimeout(timer);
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
      <Duck />
    </>
  );
}

/** Läuft am unteren Rand durchs Bild, hinter den Knöpfen, damit sie keine Klicks abfängt. */
function Duck() {
  const sent = useFunStage((s) => s.ducksSent);
  const [gone, setGone] = useState(() => useFunStage.getState().ducksSent);
  const reduced = useReducedMotion();
  if (sent === gone || reduced) return null;
  return (
    <motion.button
      key={sent}
      type="button"
      tabIndex={-1}
      aria-hidden
      initial={{ x: "102vw" }}
      animate={{ x: "-12vw" }}
      transition={{ duration: 13, ease: "linear" }}
      onAnimationComplete={() => setGone(sent)}
      onClick={(e) => {
        setGone(sent);
        catchDuck({ x: e.clientX / innerWidth, y: e.clientY / innerHeight });
      }}
      className="fixed bottom-[calc(0.25rem+env(safe-area-inset-bottom))] left-0 z-[5] cursor-pointer select-none p-2 text-4xl leading-none"
    >
      <motion.span
        className="inline-block"
        animate={{ rotate: [-9, 9], y: [0, -5] }}
        transition={{ duration: 0.28, repeat: Infinity, repeatType: "reverse" }}
      >
        🦆
      </motion.span>
    </motion.button>
  );
}
