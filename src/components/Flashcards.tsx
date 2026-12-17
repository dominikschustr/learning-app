"use client";

import { Bookmark, Check, RotateCcw, SkipForward, Undo2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { XP } from "@/lib/gamification";
import type { Card, SubjectContent } from "@/lib/schema";
import { intervalLabel, isDue, itemStatus, nextBox, type Grade } from "@/lib/srs";
import { markKey, markedIds, useApp, useHydrated } from "@/lib/store";
import { announce, celebrate } from "@/lib/toast";
import { refreshNow, useNow } from "@/lib/useNow";
import type { RenderedFormula } from "@/lib/tex";
import { cn, itemKey, shuffle, tint } from "@/lib/utils";
import { FormulaDetails, FormulaHeading, SheetBadge } from "./FormulaOverview";
import { FormulaText } from "./FormulaText";
import { MarkButton } from "./MarkButton";
import { SessionBar } from "./SessionBar";
import { Button, ButtonLink, Skeleton } from "./ui";

const DECK_SIZE = 20;

type DeckFilter = "new" | "wrong" | "marked";

const FILTER_TITLE: Record<DeckFilter, string> = {
  new: "Neue Karten",
  wrong: "Nicht gewusste Karten",
  marked: "Markierte Karten",
};

export function Flashcards({
  content,
  formulas = {},
}: {
  content: SubjectContent;
  /** Formel je Karten-id: solche Karten sehen aus wie in der Formelübersicht */
  formulas?: Record<string, RenderedFormula>;
}) {
  const hydrated = useHydrated();
  const params = useSearchParams();
  const lecture = params.get("lecture") ?? undefined;
  const deckName = params.get("deck") ?? undefined;
  const raw = params.get("filter") ?? (params.get("marked") === "1" ? "marked" : null);
  const filter: DeckFilter | undefined = raw === "new" || raw === "wrong" || raw === "marked" ? raw : undefined;
  const [run, setRun] = useState<{ n: number; only?: Card[] }>({ n: 0 });

  if (!hydrated) return <Skeleton className="h-96" />;
  // Eigene Decks (z. B. „Key Frameworks“) laufen wie in Anki: alle fälligen und neuen Karten in einer Sitzung
  if (deckName && !filter && !lecture) {
    return (
      <AnkiDeck
        key={`${deckName}-${run.n}`}
        content={content}
        formulas={formulas}
        deckName={deckName}
        only={run.only}
        onRestart={(only) => setRun((r) => ({ n: r.n + 1, only }))}
      />
    );
  }
  return (
    <Deck
      key={`${lecture}-${deckName}-${filter}-${run.n}`}
      content={content}
      formulas={formulas}
      lecture={lecture}
      deckName={deckName}
      filter={filter}
      only={run.only}
      onRestart={(only) => setRun((r) => ({ n: r.n + 1, only }))}
    />
  );
}

function Deck({
  content,
  formulas,
  lecture,
  deckName,
  filter,
  only,
  onRestart,
}: {
  content: SubjectContent;
  formulas: Record<string, RenderedFormula>;
  lecture?: string;
  /** eigenes Deck (Karten mit `deck`); ohne Deck und ohne Kapitel nur die übrigen Karten, im Kapitel alle */
  deckName?: string;
  /** nur neue, zuletzt nicht gewusste oder markierte Karten */
  filter?: DeckFilter;
  only?: Card[];
  onRestart: (only?: Card[]) => void;
}) {
  const { subject } = content;
  const base = `/s/${subject.id}`;
  const home = lecture ? `${base}/c/${lecture}` : base;
  const reviewCard = useApp((s) => s.reviewCard);

  const [deck] = useState<Card[]>(() => {
    if (only) return shuffle(only);
    const states = useApp.getState().cards;
    const now = Date.now();
    const st = (c: Card) => states[itemKey(subject.id, c.id)];
    const marks = markedIds(useApp.getState().marks, "c", subject.id);
    const pool = content.cards.filter(
      (c) => (!lecture || c.lecture === lecture) && (deckName ? c.deck === deckName : lecture || filter === "marked" || !c.deck),
    );
    if (filter === "marked") return shuffle(pool.filter((c) => marks.has(c.id)));
    if (filter === "new") return shuffle(pool.filter((c) => !st(c))).slice(0, DECK_SIZE);
    if (filter === "wrong") return shuffle(pool.filter((c) => itemStatus(st(c)) === "wrong"));
    const due = pool.filter((c) => isDue(st(c), now));
    const fresh = pool.filter((c) => !st(c));
    const rest = pool.filter((c) => st(c) && !isDue(st(c), now)).sort((a, b) => st(a).due - st(b).due);
    return [...shuffle(due), ...fresh, ...rest].slice(0, DECK_SIZE);
  });
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [unknown, setUnknown] = useState<Card[]>([]);
  const [xp, setXp] = useState(0);
  const [skipped, setSkipped] = useState(0);

  const card = deck[index];
  const done = index >= deck.length;

  const rate = useCallback(
    (known: boolean) => {
      if (!card || !flipped) return;
      const gain = XP.card + (known ? XP.cardKnown : 0);
      const event = reviewCard({ subjectId: subject.id, cardId: card.id, known, xp: gain });
      announce(event);
      refreshNow();
      setXp((x) => x + event.xp);
      if (!known) setUnknown((u) => [...u, card]);
      setFlipped(false);
      setIndex((i) => i + 1);
    },
    [card, flipped, reviewCard, subject.id],
  );

  /** Karte auslassen, ohne sie zu bewerten. */
  const skip = useCallback(() => {
    if (!card) return;
    setSkipped((n) => n + 1);
    setFlipped(false);
    setIndex((i) => i + 1);
  }, [card]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "m" && card) useApp.getState().toggleMark(markKey("c", subject.id, card.id));
      else if (e.key === "s") skip();
      else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "1" || e.key === "ArrowLeft") rate(false);
      else if (e.key === "2" || e.key === "ArrowRight") rate(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rate, card, subject.id, skip]);

  const rated = deck.length - skipped;
  const knownCount = rated - unknown.length;
  useEffect(() => {
    if (done && rated && knownCount / rated >= 0.8) celebrate();
  }, [done, rated, knownCount]);

  if (!deck.length) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        {filter === "marked" && <Bookmark className="mx-auto mb-4 size-12 text-accent" />}
        <h1 className="display text-4xl sm:text-5xl">
          {filter === "marked"
            ? "Keine Karten markiert"
            : filter === "new"
              ? "Alle Karten schon gesehen"
              : filter === "wrong"
                ? "Keine offenen Karten"
                : "Keine Karteikarten"}
        </h1>
        <p className="mt-2 text-muted">
          {filter === "marked"
            ? "Tippe bei einer Karteikarte auf das Lesezeichen (oder drücke M) – sie landet dann hier zum Wiederholen."
            : filter === "new"
              ? "Du hast jede Karte hier mindestens einmal bearbeitet."
              : filter === "wrong"
                ? "Alle bearbeiteten Karten hast du zuletzt gewusst."
                : "Für diese Auswahl gibt es noch keine Karten."}
        </p>
        <ButtonLink className="mt-6" href={base}>
          Zurück
        </ButtonLink>
      </div>
    );
  }

  if (done) {
    return (
      <div className="mx-auto max-w-lg py-10 text-center">
        <p className="eyebrow">Stapel durch</p>
        <h1 className="display text-4xl sm:text-5xl mt-2">
          {knownCount} von {rated} gewusst
        </h1>
        <p className="mt-3 text-muted">+{xp} XP · Karten, die du nicht wusstest, kommen bald wieder.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          {unknown.length > 0 && (
            <Button onClick={() => onRestart(unknown)}>
              <RotateCcw className="size-4" /> {unknown.length} unsichere nochmal
            </Button>
          )}
          <Button variant="secondary" onClick={() => onRestart()}>
            Neuer Stapel
          </Button>
          <ButtonLink variant="ghost" href={home}>
            Zurück
          </ButtonLink>
        </div>
      </div>
    );
  }

  const lectureTitle = subject.lectures.find((l) => l.id === card.lecture)?.title;
  const formula = formulas[card.id];

  return (
    <div className="mx-auto max-w-2xl">
      <SessionBar exitHref={home} progress={index / deck.length} xp={xp} color={subject.color} />
      <div className="mb-4 flex items-center justify-between gap-3 text-xs text-muted">
        <span className="min-w-0">
          {filter ? FILTER_TITLE[filter] : (deckName ?? "Karteikarten")} · {lectureTitle}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="tabular-nums">
            {index + 1} / {deck.length}
          </span>
          <MarkButton kind="c" subjectId={subject.id} id={card.id} shortcut="M" />
        </span>
      </div>

      <CardFlip
        card={card}
        index={index}
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        formula={formula}
        color={subject.color}
      />

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button variant="secondary" disabled={!flipped} onClick={() => rate(false)} className="h-14 text-base">
          <Undo2 className="size-4 text-bad" /> Nochmal <span className="kbd hidden sm:inline-flex">1</span>
        </Button>
        <Button variant="secondary" disabled={!flipped} onClick={() => rate(true)} className="h-14 text-base">
          <Check className="size-4 text-good" /> Gewusst <span className="kbd hidden sm:inline-flex">2</span>
        </Button>
      </div>
      <div className="mt-3 flex justify-center">
        <Button variant="ghost" onClick={skip} className="text-muted">
          <SkipForward className="size-4" /> Überspringen <span className="kbd ml-1 hidden sm:inline-flex">S</span>
        </Button>
      </div>
    </div>
  );
}

/** Art einer Karte in der Anki-Sitzung: neu, gerade nicht gewusst (kommt in der Sitzung wieder), fällige Wiederholung. */
type Kind = "new" | "learn" | "review";

const KINDS: { kind: Kind; label: string; cls: string }[] = [
  { kind: "new", label: "Neu", cls: "text-accent" },
  { kind: "learn", label: "Lernen", cls: "text-bad" },
  { kind: "review", label: "Wiederholen", cls: "text-good" },
];

const GRADES: { grade: Grade; label: string; key: string; cls: string }[] = [
  { grade: "again", label: "Nochmal", key: "1", cls: "text-bad" },
  { grade: "hard", label: "Schwer", key: "2", cls: "text-warn" },
  { grade: "good", label: "Gut", key: "3", cls: "text-good" },
  { grade: "easy", label: "Einfach", key: "4", cls: "text-accent" },
];

/** Wie viele Karten später eine Karte in Box 1 (10 Min) in derselben Sitzung wiederkommt. */
const AGAIN_GAP: Partial<Record<Grade, number>> = { again: 3, hard: 6 };

function untilLabel(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return `in ${min} Min`;
  const h = Math.round(min / 60);
  if (h < 24) return `in ${h} Std`;
  const d = Math.round(h / 24);
  return d === 1 ? "morgen" : `in ${d} Tagen`;
}

/**
 * Deck wie in Anki: alle fälligen Wiederholungen und alle neuen Karten in einer Sitzung, ohne Stapelgrenze.
 * Bewertung mit Nochmal / Schwer / Gut / Einfach samt nächstem Abstand; nicht gewusste Karten kommen
 * ein paar Karten später wieder, bis sie sitzen.
 */
function AnkiDeck({
  content,
  formulas,
  deckName,
  only,
  onRestart,
}: {
  content: SubjectContent;
  formulas: Record<string, RenderedFormula>;
  deckName: string;
  /** feste Auswahl, z. B. „alle Karten durchgehen“ (ohne Rücksicht auf Fälligkeit) */
  only?: Card[];
  onRestart: (only?: Card[]) => void;
}) {
  const { subject } = content;
  const base = `/s/${subject.id}`;
  const home = `${base}#training`;
  const reviewCard = useApp((s) => s.reviewCard);
  const states = useApp((s) => s.cards);
  const pool = useMemo(() => content.cards.filter((c) => c.deck === deckName), [content.cards, deckName]);
  const stateOf = useCallback((c: Card) => states[itemKey(subject.id, c.id)], [states, subject.id]);

  const [queue, setQueue] = useState<{ card: Card; kind: Kind }[]>(() => {
    if (only) return only.map((card) => ({ card, kind: stateOf(card) ? "review" : "new" }));
    const now = Date.now();
    const due = shuffle(pool.filter((c) => isDue(stateOf(c), now)));
    return [
      ...due.map((card) => ({ card, kind: (stateOf(card)!.box === 1 ? "learn" : "review") as Kind })),
      // neue Karten in der Reihenfolge der Kapitel, wie in Anki
      ...pool.filter((c) => !stateOf(c)).map((card) => ({ card, kind: "new" as Kind })),
    ];
  });
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [xp, setXp] = useState(0);
  const [tally, setTally] = useState<Record<Grade, number>>({ again: 0, hard: 0, good: 0, easy: 0 });

  const entry = queue[0];

  const rate = useCallback(
    (grade: Grade) => {
      if (!entry || !flipped) return;
      const box = nextBox(stateOf(entry.card), grade);
      const known = grade !== "again";
      const event = reviewCard({
        subjectId: subject.id,
        cardId: entry.card.id,
        known,
        grade,
        xp: XP.card + (known ? XP.cardKnown : 0),
      });
      announce(event);
      refreshNow();
      setXp((x) => x + event.xp);
      setTally((t) => ({ ...t, [grade]: t[grade] + 1 }));
      setQueue((q) => {
        const rest = q.slice(1);
        if (box !== 1) return rest;
        const at = Math.min(rest.length, AGAIN_GAP[grade] ?? 3);
        return [...rest.slice(0, at), { card: entry.card, kind: "learn" as Kind }, ...rest.slice(at)];
      });
      if (box !== 1) setDone((d) => d + 1);
      setStep((s) => s + 1);
      setFlipped(false);
    },
    [entry, flipped, stateOf, reviewCard, subject.id],
  );

  /** Karte für diese Sitzung zurückstellen, ohne sie zu bewerten. */
  const skip = useCallback(() => {
    if (!entry) return;
    setQueue((q) => q.slice(1));
    setStep((s) => s + 1);
    setFlipped(false);
  }, [entry]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "m" && entry) useApp.getState().toggleMark(markKey("c", subject.id, entry.card.id));
      else if (e.key === "s") skip();
      else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        // wie in Anki: Leertaste deckt auf, danach heißt sie „Gut“
        if (flipped) rate("good");
        else setFlipped(true);
      } else {
        const g = GRADES.find((x) => x.key === e.key);
        if (g) rate(g.grade);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rate, skip, entry, flipped, subject.id]);

  const rated = tally.again + tally.hard + tally.good + tally.easy;
  const finished = !entry;
  const now = useNow();
  useEffect(() => {
    if (finished && done > 0) celebrate();
  }, [finished, done]);

  if (finished) {
    const upcoming = pool.map((c) => stateOf(c)?.due ?? Infinity).filter((d) => d > now && d < Infinity);
    const next = upcoming.length ? Math.min(...upcoming) : null;
    const fresh = pool.filter((c) => !stateOf(c)).length;
    return (
      <div className="mx-auto max-w-lg py-10 text-center">
        <p className="eyebrow">{deckName}</p>
        <h1 className="display mt-2 text-4xl sm:text-5xl">
          {fresh > 0 ? "Sitzung beendet" : rated ? "Für heute geschafft" : "Gerade nichts fällig"}
        </h1>
        {rated > 0 && (
          <p className="mt-3 text-muted">
            {done} {done === 1 ? "Karte" : "Karten"} gelernt · {GRADES.map((g) => `${tally[g.grade]}× ${g.label}`).join(" · ")} · +{xp} XP
          </p>
        )}
        <p className="mt-2 text-muted">
          {fresh > 0
            ? `${fresh} neue ${fresh === 1 ? "Karte wartet" : "Karten warten"} noch.`
            : next
              ? `Nächste Wiederholung ${untilLabel(next - now)}.`
              : "Alle Karten sind gelernt."}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          {fresh > 0 && <Button onClick={() => onRestart()}>Weiterlernen</Button>}
          <Button variant={fresh > 0 ? "secondary" : "primary"} onClick={() => onRestart(pool)}>
            <RotateCcw className="size-4" /> Alle {pool.length} Karten durchgehen
          </Button>
          <ButtonLink variant="ghost" href={home}>
            Zurück
          </ButtonLink>
        </div>
      </div>
    );
  }

  const card = entry.card;
  const lectureTitle = subject.lectures.find((l) => l.id === card.lecture)?.title;
  const st = stateOf(card);

  return (
    <div className="mx-auto max-w-2xl">
      <SessionBar exitHref={home} progress={done / (done + queue.length)} xp={xp} color={subject.color} />
      <div className="mb-4 flex items-center justify-between gap-3 text-xs text-muted">
        <span className="min-w-0 truncate">
          {deckName} · {lectureTitle}
        </span>
        <span className="flex shrink-0 items-center gap-3">
          <span className="flex gap-2 font-semibold tabular-nums" aria-label="Neu, Lernen, Wiederholen">
            {KINDS.map(({ kind, label, cls }) => (
              <span
                key={kind}
                title={label}
                className={cn(cls, entry.kind === kind && "underline decoration-2 underline-offset-4")}
              >
                {queue.filter((q) => q.kind === kind).length}
              </span>
            ))}
          </span>
          <MarkButton kind="c" subjectId={subject.id} id={card.id} shortcut="M" />
        </span>
      </div>

      <CardFlip
        card={card}
        index={step}
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        formula={formulas[card.id]}
        color={subject.color}
      />

      {flipped ? (
        <div className="mt-6 grid grid-cols-4 gap-2">
          {GRADES.map(({ grade, label, key, cls }) => (
            <Button key={grade} variant="secondary" onClick={() => rate(grade)} className="h-16 flex-col gap-0.5 px-1 text-sm sm:text-base">
              <span className={cn("text-xs tabular-nums", cls)}>{intervalLabel(nextBox(st, grade))}</span>
              <span>
                {label} <span className="kbd ml-0.5 hidden sm:inline-flex">{key}</span>
              </span>
            </Button>
          ))}
        </div>
      ) : (
        <div className="mt-6">
          <Button onClick={() => setFlipped(true)} className="h-16 w-full text-base">
            Antwort zeigen <span className="kbd ml-1 hidden sm:inline-flex">Leertaste</span>
          </Button>
        </div>
      )}
      <div className="mt-3 flex justify-center">
        <Button variant="ghost" onClick={skip} className="text-muted">
          <SkipForward className="size-4" /> Zurückstellen <span className="kbd ml-1 hidden sm:inline-flex">S</span>
        </Button>
      </div>
    </div>
  );
}

/** Karte zum Umdrehen (Vorder- und Rückseite, Formelkarten wie in der Formelübersicht). */
function CardFlip({
  card,
  index,
  flipped,
  onFlip,
  formula,
  color,
}: {
  card: Card;
  /** Position in der Sitzung: dieselbe Karte ein zweites Mal wird neu eingeblendet */
  index: number;
  flipped: boolean;
  onFlip: () => void;
  formula?: RenderedFormula;
  color: string;
}) {
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={card.id + index}
        initial={{ opacity: 0, y: 16, rotate: -1 }}
        animate={{ opacity: 1, y: 0, rotate: 0 }}
        exit={{ opacity: 0, y: -16, rotate: 1 }}
        transition={{ duration: 0.22 }}
        className="flip-scene"
      >
        <button
          type="button"
          onClick={onFlip}
          aria-label={flipped ? "Vorderseite zeigen" : "Rückseite zeigen"}
          className={cn(
            "flip-inner relative block w-full text-left",
            formula ? "h-[30rem] sm:h-[32rem]" : "h-[22rem] sm:h-[24rem]",
          )}
          data-flipped={flipped}
        >
          {formula ? (
            <FormulaFaces f={formula} color={color} />
          ) : (
            <>
          <div className="flip-face card absolute inset-0 flex flex-col p-8">
            <span className="eyebrow">Begriff</span>
            <p className="display my-auto text-center text-3xl sm:text-4xl">
              <FormulaText text={card.front} />
            </p>
            <span className="text-center text-xs text-muted">
              Tippen zum Umdrehen <span className="kbd ml-1 hidden sm:inline-flex">Leertaste</span>
            </span>
          </div>
          <div
            className="flip-face flip-back card absolute inset-0 flex flex-col overflow-y-auto p-8"
            style={{ borderColor: color }}
          >
            <span className="eyebrow" style={{ color: tint(color) }}>
              {card.front}
            </span>
            <p className="my-auto whitespace-pre-line text-lg leading-relaxed sm:text-xl">
              <FormulaText text={card.back} />
            </p>
          </div>
            </>
          )}
        </button>
      </motion.div>
    </AnimatePresence>
  );
}

/** Formelkarte: vorn Name und Einsatzzweck, hinten die Formel wie in der Formelübersicht. */
function FormulaFaces({ f, color }: { f: RenderedFormula; color: string }) {
  return (
    <>
      <div className="flip-face card absolute inset-0 flex flex-col p-6 sm:p-8">
        <div className="flex items-start justify-between gap-2">
          <span className="eyebrow">Formel</span>
          <SheetBadge sheet={f.sheet} color={color} />
        </div>
        <div className="my-auto text-center">
          <p className="display text-3xl sm:text-4xl">{f.name}</p>
          {f.use && <FormulaText text={f.use} className="mx-auto mt-4 block max-w-md leading-relaxed text-ink-2" />}
        </div>
        <span className="text-center text-xs text-muted">
          Formel aufschreiben, dann umdrehen <span className="kbd ml-1 hidden sm:inline-flex">Leertaste</span>
        </span>
      </div>
      <div className="flip-face flip-back card absolute inset-0 overflow-y-auto p-5 sm:p-6">
        <FormulaHeading f={f} color={color} />
        <FormulaDetails f={f} color={color} />
      </div>
    </>
  );
}
