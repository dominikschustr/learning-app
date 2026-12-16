"use client";

import { ArrowLeft, ArrowRight, Bookmark, ListChecks, PartyPopper, RotateCcw, Sigma, SkipForward, Users } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { shortAttempt } from "@/lib/attempts";
import { funAnswer, funVerdict, useFun } from "@/lib/fun";
import { answerXp } from "@/lib/gamification";
import { gradeShortAnswer, selfGrade } from "@/lib/grade";
import { cloudConfigured } from "@/lib/cloud";
import { currentMarkIndex, highlightedIn, splitMarks, toggleQuestionMark, useHighlights } from "@/lib/highlights";
import { MODE_TITLE, buildQueue, optionOrder, type PracticeMode } from "@/lib/queue";
import { ADD_MARKED, TASK_SETS, taskSetHref, type TaskSet } from "@/lib/tasksets";
import type { Question, SubjectContent } from "@/lib/schema";
import type { RenderedFormula } from "@/lib/tex";
import { gradeMC, gradeTF, shortPassed, toggleOption, type MCResult } from "@/lib/scoring";
import { markKey, useApp, useHydrated, type AttemptDetail, type ShortGrade } from "@/lib/store";
import { isMC, tableKey, tableRange } from "@/lib/tables";
import { announce, announceAll, celebrate } from "@/lib/toast";
import { refreshNow } from "@/lib/useNow";
import { cn, pct } from "@/lib/utils";
import { FormulaDrawer, sideBySide } from "./FormulaDrawer";
import { MarkButton, MarkNote } from "./MarkButton";
import { ChoiceTable, Explanation, MCView, ShortInput, ShortResult, TFView, useCaseOf } from "./Questions";
import { SessionBar, XpFloat } from "./SessionBar";
import { SessionOverview } from "./SessionOverview";
import { Button, ButtonLink, Skeleton } from "./ui";

type Entry = { q: Question; order: string[]; retry: boolean };
type Outcome = { q: Question; correct: boolean };
/** Antwortzustand einer Frage – gemerkt, damit man zu ihr zurückgehen kann. */
type Snap = {
  selected: string[];
  tf: boolean | null;
  text: string;
  mc: MCResult | null;
  shortGrade: ShortGrade | null;
  revealed: boolean;
  wasCorrect: boolean;
  /** Ankreuztabelle: gewählte Antwort je Frage */
  table: Record<string, string[]>;
};
const BLANK: Snap = { selected: [], tf: null, text: "", mc: null, shortGrade: null, revealed: false, wasCorrect: false, table: {} };

/** Titel und Hinweis, wenn eine Session leer ist */
const EMPTY: Partial<Record<PracticeMode, [string, string]>> = {
  due: ["Nichts fällig", "Alles, was du gelernt hast, sitzt gerade. Lerne neue Fragen oder komm später wieder."],
  weak: ["Keine Schwächen gefunden", "Beantworte erst ein paar Fragen – dann weiß die App, wo du unsicher bist."],
  new: [
    "Alles schon gesehen",
    "Du hast jede Frage hier mindestens einmal bearbeitet. Weiter geht es mit Wiederholung und Kapiteltest.",
  ],
  wrong: ["Nichts falsch", "Keine Frage ist gerade als falsch beantwortet markiert – stark!"],
  checkup: ["Keine Check-up-Fragen", "Für diese Auswahl sind keine Check-up-Fragen aus den Vorlesungen hinterlegt."],
  mc: ["Keine Multiple-Choice-Fragen", "Für diese Auswahl ist kein Multiple-Choice-Set hinterlegt."],
  quiz: ["Kein Quiz", "Für diese Auswahl ist kein Quiz hinterlegt."],
  tutorial: ["Keine Übungsblatt-Aufgaben", "Für diese Auswahl sind keine Aufgaben aus den Übungsblättern hinterlegt."],
  papers: ["Keine Klausuraufgaben", "In den Probeklausuren gibt es zu diesem Kapitel keine Aufgaben."],
};

const MODES: PracticeMode[] = ["smart", "due", "weak", "lecture", "marked", "new", "wrong", "checkup", "mc", "quiz", "tutorial", "papers", "others", "pick"];

export function Practice({
  content,
  formulas = [],
  papers = [],
}: {
  content: SubjectContent;
  formulas?: RenderedFormula[];
  /** Aufgaben der Probeklausuren (auch paperOnly) für mode "papers" */
  papers?: Question[];
}) {
  const hydrated = useHydrated();
  const params = useSearchParams();
  // „highlighted“: alte Links aus der Zeit, als Hervorheben und Markieren getrennt waren
  const raw = (params.get("mode") === "highlighted" ? "marked" : params.get("mode")) as PracticeMode;
  const mode = MODES.includes(raw) ? raw : "smart";
  const lecture = params.get("lecture") ?? undefined;
  const picked = params.get("q") ?? "";
  // aus der Aufgabenliste einer Klausurkarte gestartet → zurück zu dieser Karte
  const fromPaper = params.get("paper") ?? undefined;
  // Fragetyp-Filter der Aufgabentabelle, damit „Zurück“ ihn beibehält
  const typeFilter = params.get("type") ?? undefined;
  // aus der Aufgaben-Tabelle eines Aufgabensatzes (Übungsaufgaben, Übungsblätter) gestartet → zurück zu dieser Tabelle
  const fromSet = TASK_SETS.find((s) => s === params.get("from"));
  // Tabelle der Klausuraufgaben mit zugeschalteten markierten Übungsaufgaben → „Zurück“ zeigt sie wieder
  const addMarked = params.get("add") === "marked";
  const random = params.get("order") === "random";
  const [run, setRun] = useState(0);
  // Markierte Fragen: erst starten, wenn die Liste der Lerngruppe da ist (oder nicht geladen werden kann)
  const highlightsReady = useHighlights(
    (s) =>
      s.loadedAt !== null ||
      s.status === "error" ||
      !cloudConfigured() ||
      (typeof navigator !== "undefined" && !navigator.onLine),
  );

  if (!hydrated || ((mode === "marked" || mode === "others") && !highlightsReady)) return <Skeleton className="h-96" />;
  return (
    <Session
      key={`${mode}-${lecture}-${picked}-${random}-${run}`}
      content={content}
      formulas={formulas}
      papers={papers}
      mode={mode}
      lecture={lecture}
      ids={(mode === "papers" || mode === "pick") && picked ? picked.split(",").filter(Boolean) : undefined}
      random={random}
      fromPaper={fromPaper}
      fromSet={fromSet}
      typeFilter={typeFilter}
      addMarked={addMarked}
      onRestart={() => setRun((r) => r + 1)}
    />
  );
}

function Session({
  content,
  formulas,
  mode,
  lecture,
  onRestart,
  only,
  papers,
  ids,
  random,
  fromPaper,
  fromSet,
  typeFilter,
  addMarked,
}: {
  content: SubjectContent;
  formulas: RenderedFormula[];
  mode: PracticeMode;
  lecture?: string;
  onRestart: () => void;
  only?: Question[];
  papers?: Question[];
  /** in der Aufgabentabelle ausgewählte Klausuraufgaben */
  ids?: string[];
  random?: boolean;
  fromPaper?: string;
  /** Aufgabensatz, aus dessen Tabelle die Session gestartet wurde */
  fromSet?: TaskSet;
  /** Fragetyp-Filter der Aufgabentabelle (z. B. „mc“) */
  typeFilter?: string;
  /** In der Aufgabentabelle waren die markierten Übungsaufgaben zugeschaltet */
  addMarked?: boolean;
}) {
  const { subject } = content;
  const caseOf = useCaseOf(content.cases);
  const base = `/s/${subject.id}`;
  // aus der Aufgabentabelle gestartet → zurück zur Tabelle
  const home = fromSet
    ? taskSetHref(subject.id, fromSet, lecture, typeFilter)
    : ids && fromPaper
    ? `${base}/exam?open=${fromPaper}#paper-${fromPaper}`
    : ids
    ? `${base}/exam?view=tasks${lecture ? `&lecture=${lecture}` : ""}${typeFilter ? `&type=${typeFilter}` : ""}${addMarked ? `&${ADD_MARKED}` : ""}`
    : lecture
      ? `${base}/c/${lecture}`
      : base;
  const answer = useApp((s) => s.answer);

  const [queue, setQueue] = useState<Entry[]>(() => {
    const qs =
      only ??
      buildQueue({
        mode,
        subjectId: subject.id,
        questions: content.questions,
        items: useApp.getState().items,
        now: Date.now(),
        lecture,
        marked: new Set(splitMarks(highlightedIn(currentMarkIndex(), subject.id))[mode === "others" ? "others" : "mine"].keys()),
        papers,
        ids,
        random,
      });
    return qs.map((q) => ({ q, order: optionOrder(q), retry: false }));
  });
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  // Ergebnis je beantworteter Stelle im Durchgang (zweite Versuche zählen einzeln) – für die Übersicht
  const [results, setResults] = useState<ReadonlyMap<Entry, boolean>>(() => new Map());
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [skipped, setSkipped] = useState(0);
  const [lastXp, setLastXp] = useState({ amount: 0, n: 0, boosted: false });

  // Antwortzustand der aktuellen Frage
  const [selected, setSelected] = useState<string[]>([]);
  const [tf, setTf] = useState<boolean | null>(null);
  const [text, setText] = useState("");
  const [mc, setMc] = useState<MCResult | null>(null);
  const [shortGrade, setShortGrade] = useState<ShortGrade | null>(null);
  const [table, setTable] = useState<Record<string, string[]>>({});
  const [pending, setPending] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [wasCorrect, setWasCorrect] = useState(false);
  const [retryMode, setRetryMode] = useState<Question[] | null>(null);
  const [formulasOpen, setFormulasOpen] = useState(false);
  // Zurückgehen: Antwortzustand je Frage (am Eintrag, nicht am Index – Wiederholungen schieben die Indizes)
  const snaps = useRef(new Map<Entry, Snap>());
  const skippedEntries = useRef(new Set<Entry>());
  const [dir, setDir] = useState(1);
  // wiederhergestellte Frage: kein erneutes „+XP“
  const [restored, setRestored] = useState(false);
  const closeFormulas = useCallback(() => setFormulasOpen(false), []);
  const closeOverview = useCallback(() => setOverviewOpen(false), []);

  const entry = queue[index];
  const done = index >= queue.length;
  // Zuordnungsaufgaben („Objective oder CPV?“) stehen zusammen in einer Tabelle; index zeigt dann auf ihre erste Zeile
  const range = tableRange(queue.map((e) => e.q), index);
  const isTable = !!range;
  const last = range ? range.end : index;

  // Antwortdauer fürs Versuchs-Log: ab Anzeige der Frage bis zum Abschicken (ohne Wartezeit auf die KI-Bewertung)
  const shownAt = useRef(0);
  const submittedAt = useRef<number | null>(null);
  useEffect(() => {
    shownAt.current = Date.now();
    submittedAt.current = null;
  }, [entry]);

  const finish = useCallback(
    (correct: boolean, detail: Omit<AttemptDetail, "m" | "ms"> = {}) => {
      const { q, retry } = entry;
      const newCombo = correct ? combo + 1 : 0;
      const xp = retry ? (correct ? 2 : 0) : answerXp({ correct, difficulty: q.difficulty, combo: newCombo });
      const ms = (submittedAt.current ?? Date.now()) - shownAt.current;
      const event = answer({
        subjectId: subject.id,
        itemId: q.id,
        correct,
        xp,
        combo: newCombo,
        srs: !retry,
        detail: { m: retry ? "retry" : "practice", ...(shownAt.current && ms > 0 ? { ms } : {}), ...detail },
      });
      funAnswer({ correct, combo: newCombo });
      announce(event);
      refreshNow();
      setCombo(newCombo);
      setBestCombo((b) => Math.max(b, newCombo));
      // event.xp: tatsächlich gutgeschrieben (in der Fokus-Stunde doppelt)
      setSessionXp((s) => s + event.xp);
      setLastXp((l) => ({ amount: event.xp, n: l.n + 1, boosted: !!event.boosted }));
      setWasCorrect(correct);
      setRevealed(true);
      setRestored(false);
      // vorher übersprungen und jetzt doch beantwortet
      if (skippedEntries.current.delete(entry)) setSkipped((n) => n - 1);
      setResults((r) => new Map(r).set(entry, correct));
      if (!retry) setOutcomes((o) => [...o, { q, correct }]);
      if (!correct && !retry) {
        // Falsche Frage kommt in dieser Session noch einmal
        setQueue((qs) => {
          let at = Math.min(qs.length, index + 3);
          // nicht mitten in eine Ankreuztabelle schieben
          while (at < qs.length && tableKey(qs[at].q) && tableKey(qs[at].q) === tableKey(qs[at - 1].q)) at++;
          return [...qs.slice(0, at), { q, order: optionOrder(q), retry: true }, ...qs.slice(at)];
        });
      }
    },
    [entry, combo, answer, subject.id, index],
  );

  /** Ankreuztabelle auswerten: jede Zeile zählt als eigene Frage; Fehler lassen sich am Ende der Session wiederholen. */
  const finishTable = useCallback(() => {
    const rows = queue.slice(index, last + 1);
    if (!rows.every((e) => table[e.q.id]?.length)) return;
    const ms = Math.round((Date.now() - shownAt.current) / rows.length);
    let run = combo;
    let best = bestCombo;
    let xpSum = 0;
    let boosted = false;
    const graded = rows.map((e) => ({ e, sel: table[e.q.id], correct: isMC(e.q) && gradeMC(e.q, table[e.q.id]).correct }));
    const events = graded.map(({ e, sel, correct }) => {
      run = correct ? run + 1 : 0;
      best = Math.max(best, run);
      const event = answer({
        subjectId: subject.id,
        itemId: e.q.id,
        correct,
        xp: answerXp({ correct, difficulty: e.q.difficulty, combo: run }),
        combo: run,
        srs: true,
        detail: { m: "practice", ...(shownAt.current && ms > 0 ? { ms } : {}), sel },
      });
      xpSum += event.xp;
      boosted ||= !!event.boosted;
      return event;
    });
    const allRight = graded.every((g) => g.correct);
    funAnswer({ correct: allRight, combo: run });
    announceAll(events);
    refreshNow();
    setCombo(run);
    setBestCombo(best);
    setSessionXp((s) => s + xpSum);
    setLastXp((l) => ({ amount: xpSum, n: l.n + 1, boosted }));
    setWasCorrect(allRight);
    setRevealed(true);
    setRestored(false);
    const unskipped = rows.filter((e) => skippedEntries.current.delete(e)).length;
    if (unskipped) setSkipped((n) => n - unskipped);
    setResults((r) => {
      const next = new Map(r);
      for (const g of graded) next.set(g.e, g.correct);
      return next;
    });
    setOutcomes((o) => [...o, ...graded.map((g) => ({ q: g.e.q, correct: g.correct }))]);
  }, [queue, index, last, table, combo, bestCombo, answer, subject.id]);

  const check = useCallback(async () => {
    if (!entry || revealed) return;
    if (isTable) return finishTable();
    const q = entry.q;
    if (q.type === "mc") {
      if (!selected.length) return;
      const r = gradeMC(q, selected);
      setMc(r);
      finish(r.correct, { sel: selected });
    } else if (q.type === "short") {
      if (pending) return;
      submittedAt.current = Date.now();
      setPending(true);
      const g = await gradeShortAnswer(q, text, caseOf(q));
      setPending(false);
      if (g) {
        setShortGrade(g);
        finish(shortPassed(g), shortAttempt(q, g, text));
      } else {
        setRevealed(true); // Selbstbewertung anzeigen
      }
    }
  }, [entry, revealed, isTable, finishTable, selected, finish, pending, text, caseOf]);

  const pickTf = useCallback(
    (v: boolean) => {
      if (!entry || entry.q.type !== "tf" || revealed) return;
      setTf(v);
      finish(gradeTF(entry.q.answer, v), { tf: v });
    },
    [entry, revealed, finish],
  );

  /** Zu einer anderen Frage wechseln: Stand der aktuellen merken, den der Zielfrage (falls schon besucht) laden. */
  const go = useCallback(
    (to: number) => {
      if (entry) snaps.current.set(entry, { selected, tf, text, mc, shortGrade, revealed, wasCorrect, table });
      const snap = (queue[to] && snaps.current.get(queue[to])) || BLANK;
      setDir(to < index ? -1 : 1);
      setIndex(to);
      setSelected(snap.selected);
      setTf(snap.tf);
      setText(snap.text);
      setTable(snap.table);
      setMc(snap.mc);
      setShortGrade(snap.shortGrade);
      setRevealed(snap.revealed);
      setWasCorrect(snap.wasCorrect);
      setRestored(snap !== BLANK);
    },
    [entry, queue, index, selected, tf, text, mc, shortGrade, revealed, wasCorrect, table],
  );
  const next = useCallback(() => go(last + 1), [go, last]);
  const back = useCallback(() => {
    if (index > 0 && !pending) go(tableRange(queue.map((e) => e.q), index - 1)?.start ?? index - 1);
  }, [go, index, pending, queue]);

  const canContinue = revealed && (entry?.q.type !== "short" || !!shortGrade);

  /** Frage auslassen: zählt weder als richtig noch als falsch, Lernstand bleibt unverändert. */
  const skip = useCallback(() => {
    if (!entry || revealed || pending) return;
    const fresh = queue.slice(index, last + 1).filter((e) => !skippedEntries.current.has(e));
    for (const e of fresh) skippedEntries.current.add(e);
    if (fresh.length) setSkipped((n) => n + fresh.length);
    setCombo(0);
    next();
  }, [entry, revealed, pending, next, queue, index, last]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // die Übersicht verdeckt die Aufgabe: Tasten gehören ihr
      if (!entry || overviewOpen) return;
      // Tasten in der Formelsammlung (oder solange sie die Aufgabe verdeckt) gehören nicht der Frage
      if (formulasOpen && (!sideBySide() || (e.target as HTMLElement)?.closest?.("[data-formula-drawer]"))) return;
      const tag = (e.target as HTMLElement)?.tagName;
      const inText = tag === "TEXTAREA";
      if (e.key === "Enter") {
        // Im Textfeld nur mit Cmd/Ctrl+Enter abschicken
        if (inText && !(e.metaKey || e.ctrlKey)) return;
        e.preventDefault();
        if (canContinue) next();
        else void check();
        return;
      }
      // Ergebnisfelder von Rechenaufgaben: Enter prüft, Buchstaben sind Eingabe
      if (e.metaKey || e.ctrlKey || e.altKey || inText || tag === "INPUT") return;
      // Ankreuztabelle: Markieren und Ankreuzen gehen nur je Zeile
      if (isTable && (e.key === "m" || /^[0-9]$/.test(e.key))) return;
      if (e.key === "m") {
        void toggleQuestionMark(markKey("q", subject.id, entry.q.id));
        return;
      }
      if (e.key === "s") {
        skip();
        return;
      }
      if (e.key === "Backspace" || (e.key === "ArrowLeft" && (revealed || entry.q.type !== "tf"))) {
        e.preventDefault();
        back();
        return;
      }
      if (revealed) return;
      const q = entry.q;
      if (q.type === "mc") {
        const n = Number(e.key);
        if (n >= 1 && n <= entry.order.length) {
          const id = entry.order[n - 1];
          setSelected((s) => toggleOption(q, s, id));
        }
      } else if (q.type === "tf") {
        if (e.key === "t" || e.key === "w" || e.key === "ArrowLeft") pickTf(true);
        if (e.key === "f" || e.key === "ArrowRight") pickTf(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entry, revealed, canContinue, next, back, check, pickTf, subject.id, skip, formulasOpen, overviewOpen, isTable]);

  if (retryMode) {
    return <Session content={content} formulas={formulas} mode={mode} onRestart={onRestart} only={retryMode} />;
  }

  if (!queue.length) {
    if (mode === "marked" || mode === "others") {
      return (
        <div className="mx-auto max-w-lg py-16 text-center">
          {mode === "others" ? (
            <Users className="mx-auto size-12 text-accent" />
          ) : (
            <Bookmark className="mx-auto size-12 text-accent" />
          )}
          <h1 className="display text-4xl sm:text-5xl mt-4">{mode === "others" ? "Noch nichts von anderen" : "Nichts markiert"}</h1>
          <p className="mt-2 text-muted">
            {mode === "others"
              ? "Sobald jemand aus deiner Lerngruppe eine Frage markiert, landet sie hier."
              : "Tippe beim Üben, in der Auswertung oder in der Aufgaben-Tabelle auf „Markieren“ (oder drücke M) – die Frage landet dann hier."}
          </p>
          <div className="mt-6 flex justify-center gap-2">
            <ButtonLink href={lecture ? `${base}/practice?mode=lecture&lecture=${lecture}` : `${base}/practice?mode=smart`}>
              Jetzt üben
            </ButtonLink>
            <ButtonLink variant="secondary" href={home}>
              Zurück
            </ButtonLink>
          </div>
        </div>
      );
    }
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <PartyPopper className="mx-auto size-12 text-good" />
        <h1 className="display text-4xl sm:text-5xl mt-4">
          {EMPTY[mode]?.[0] ?? "Keine Fragen"}
        </h1>
        <p className="mt-2 text-muted">
          {EMPTY[mode]?.[1] ?? "Für diese Auswahl gibt es noch keine Fragen."}
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <ButtonLink href={lecture ? `${base}/practice?mode=lecture&lecture=${lecture}` : `${base}/practice?mode=smart`}>
            {lecture ? "Kapitel üben" : "Empfohlene Session"}
          </ButtonLink>
          <ButtonLink variant="secondary" href={home}>
            Zurück
          </ButtonLink>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <Summary
        outcomes={outcomes}
        xp={sessionXp}
        bestCombo={bestCombo}
        skipped={skipped}
        base={home}
        subjectId={subject.id}
        onRestart={onRestart}
        onRetry={(qs) => setRetryMode(qs)}
      />
    );
  }

  const q = entry.q;
  const tableRows = isTable ? queue.slice(index, last + 1).map((e) => e.q).filter(isMC) : [];
  const tableFilled = tableRows.filter((x) => table[x.id]?.length).length;
  const lectureTitle = subject.lectures.find((l) => l.id === q.lecture)?.title;

  return (
    <div
      className={cn(
        "mx-auto max-w-2xl transition-[margin] duration-300",
        // Formelsammlung offen: Aufgabe rückt links neben das Panel (36rem breit)
        formulasOpen && "lg:mr-[max(0px,calc(37.5rem_-_(100vw_-_64rem)/2))]",
      )}
    >
      <SessionBar exitHref={home} progress={index / queue.length} combo={combo} xp={sessionXp} color={subject.color} />

      {/* Handy: Titel in eigener Zeile, die Knöpfe brauchen die ganze Breite */}
      <div className="mb-4 flex items-center justify-between gap-x-3 gap-y-1 text-xs text-muted max-sm:flex-wrap">
        <span className="min-w-0 truncate max-sm:basis-full">
          {only
            ? "Fehler wiederholen"
            : mode === "quiz" || fromSet === "quiz"
              ? subject.quizLabel
              : mode === "tutorial" || fromSet === "tutorial"
                ? subject.tutorialLabel
                : mode === "mc"
                  ? subject.mcLabel
                  : MODE_TITLE[mode]} · {lectureTitle}
        </span>
        <span className="flex shrink-0 items-center gap-2 max-sm:-ml-3 max-sm:gap-0.5">
          <button
            type="button"
            onClick={() => {
              setFormulasOpen(false);
              setOverviewOpen(true);
            }}
            title="Was in diesem Durchgang noch ansteht"
            aria-label={`Aufgabe ${index + 1} von ${queue.length} – Übersicht über den Durchgang öffnen`}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold tabular-nums text-muted transition hover:bg-surface-2 hover:text-ink"
          >
            <ListChecks className="size-4" /> {last > index ? `${index + 1}–${last + 1}` : index + 1} / {queue.length}
          </button>
          {formulas.length > 0 && (
            <button
              type="button"
              onClick={() => setFormulasOpen(true)}
              title="Formelsammlung einblenden"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold text-muted transition hover:bg-surface-2 hover:text-ink"
            >
              <Sigma className="size-4" /> Formeln
            </button>
          )}
          {!isTable && <MarkButton kind="q" subjectId={subject.id} id={q.id} shortcut="M" />}
        </span>
      </div>

      <AnimatePresence mode="wait" custom={dir}>
        <motion.div
          key={index}
          custom={dir}
          variants={{
            enter: (d: number) => ({ opacity: 0, x: 24 * d }),
            center: { opacity: 1, x: 0 },
            leave: (d: number) => ({ opacity: 0, x: -24 * d }),
          }}
          initial="enter"
          animate="center"
          exit="leave"
          transition={{ duration: 0.22 }}
          className="relative"
        >
          {entry.retry && (
            <span className="mb-3 inline-flex items-center gap-1 rounded-full bg-warn-soft px-2.5 py-1 text-xs font-semibold text-warn">
              <RotateCcw className="size-3" /> Zweiter Versuch
            </span>
          )}
          {!isTable && <MarkNote subjectId={subject.id} id={q.id} className={cn("mb-3", entry.retry && "ml-2")} />}
          <XpFloat amount={lastXp.amount} boosted={lastXp.boosted} trigger={revealed && !restored ? lastXp.n : 0} />

          {isTable && (
            <>
              <ChoiceTable
                questions={tableRows}
                selected={(x) => table[x.id] ?? []}
                onToggle={(x, id) => setTable((t) => ({ ...t, [x.id]: toggleOption(x, t[x.id] ?? [], id) }))}
                revealed={revealed}
                context={caseOf(q)}
                rowExtra={(x) => (
                  <span className="-ml-2 mt-1 flex flex-wrap items-center gap-2">
                    <MarkButton kind="q" subjectId={subject.id} id={x.id} label={false} />
                    <MarkNote subjectId={subject.id} id={x.id} />
                  </span>
                )}
              />
              {revealed && (
                <p
                  className={cn(
                    "mt-4 rounded-2xl border p-4 font-semibold",
                    wasCorrect ? "border-good/30 bg-good-soft text-good" : "border-bad/30 bg-bad-soft text-bad",
                  )}
                >
                  {tableRows.filter((x) => gradeMC(x, table[x.id] ?? []).correct).length} von {tableRows.length} richtig zugeordnet
                </p>
              )}
            </>
          )}
          {!isTable && q.type === "mc" && (
            <MCView
              q={q}
              order={entry.order}
              selected={selected}
              verdicts={mc?.verdicts}
              onToggle={(id) => setSelected((s) => toggleOption(q, s, id))}
              context={caseOf(q)}
            />
          )}
          {q.type === "tf" && <TFView q={q} value={tf} onChange={pickTf} revealed={revealed} context={caseOf(q)} />}
          {q.type === "short" && (
            <ShortInput q={q} text={text} onChange={setText} disabled={revealed || pending} context={caseOf(q)} />
          )}

          <div className="mt-6 space-y-4">
            {revealed && q.type === "mc" && mc && (
              <Explanation correct={wasCorrect} text={q.explanation} partial={mc.partial} q={q} />
            )}
            {revealed && q.type === "tf" && (
              <Explanation correct={wasCorrect} text={q.explanation} answer={q.answer ? "True" : "False"} q={q} />
            )}
            {q.type === "short" && (revealed || pending) && (
              <ShortResult
                q={q}
                grade={shortGrade}
                pending={pending}
                answer={text}
                onSelfGrade={(hit) => {
                  const g = selfGrade(q, hit);
                  setShortGrade(g);
                  finish(shortPassed(g), shortAttempt(q, g, text));
                }}
              />
            )}
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Verlauf in Seitenfarbe hinter der Leiste: lange Fragen scrollen sonst sichtbar hinter „Überspringen“ durch */}
      <div className="sticky bottom-[calc(1rem+env(safe-area-inset-bottom))] z-10 mt-8 flex items-center justify-end gap-2 before:pointer-events-none before:absolute before:-inset-x-4 before:-top-6 before:-bottom-[calc(1rem+env(safe-area-inset-bottom))] before:-z-10 before:bg-linear-to-t before:from-bg before:from-60% before:to-bg/0 before:content-['']">
        {index > 0 && (
          <Button
            variant="ghost"
            onClick={back}
            disabled={pending}
            className={cn("text-muted", (revealed || pending) && "mr-auto")}
            title="Zur vorigen Frage"
            aria-label="Zur vorigen Frage"
          >
            <ArrowLeft className="size-4" /> <span className="max-sm:hidden">Zurück</span>
          </Button>
        )}
        {!revealed && !pending && (
          <Button variant="ghost" onClick={skip} className="mr-auto text-muted">
            <SkipForward className="size-4" /> Überspringen <span className="kbd ml-1 hidden sm:inline-flex">S</span>
          </Button>
        )}
        {canContinue ? (
          <Button onClick={next} className="min-w-40 shadow-soft">
            Weiter <ArrowRight className="size-4" /> <span className="kbd ml-1 hidden border-white/30 bg-transparent text-inherit sm:inline-flex">↵</span>
          </Button>
        ) : q.type === "tf" || (q.type === "short" && revealed) ? null : (
          <Button
            onClick={() => void check()}
            disabled={(isTable ? tableFilled < tableRows.length : q.type === "mc" && !selected.length) || (q.type === "short" && (pending || revealed || !text.trim()))}
            className="min-w-40 shadow-soft"
          >
            {q.type === "short" && !q.results.length ? "Bewerten" : isTable ? `Prüfen · ${tableFilled}/${tableRows.length}` : "Prüfen"}
          </Button>
        )}
      </div>

      <SessionOverview
        open={overviewOpen}
        onClose={closeOverview}
        subject={subject}
        queue={queue}
        index={index}
        results={results}
        caseOf={caseOf}
      />

      {formulas.length > 0 && (
        <FormulaDrawer
          open={formulasOpen}
          onClose={closeFormulas}
          subject={subject}
          formulas={formulas}
          lecture={q.lecture}
        />
      )}
    </div>
  );
}

function Summary({
  outcomes,
  xp,
  bestCombo,
  skipped,
  base,
  subjectId,
  onRestart,
  onRetry,
}: {
  outcomes: Outcome[];
  xp: number;
  bestCombo: number;
  skipped: number;
  base: string;
  subjectId: string;
  onRestart: () => void;
  onRetry: (qs: Question[]) => void;
}) {
  const right = outcomes.filter((o) => o.correct).length;
  const acc = outcomes.length ? right / outcomes.length : 0;
  const mistakes = outcomes.filter((o) => !o.correct).map((o) => o.q);
  const fun = useFun((s) => s.on);

  useEffect(() => {
    if (acc >= 0.8) celebrate(acc === 1);
  }, [acc]);

  return (
    <div className="mx-auto max-w-xl py-6 text-center">
      <p className="eyebrow">Session abgeschlossen</p>
      <h1 className="display text-4xl sm:text-5xl mt-2">
        {!outcomes.length
          ? "Session beendet"
          : acc >= 0.9
            ? "Hervorragend!"
            : acc >= 0.7
              ? "Stark gemacht."
              : acc >= 0.5
                ? "Guter Fortschritt."
                : "Dranbleiben!"}
      </h1>
      {fun && outcomes.length > 0 && <p className="mt-2 text-ink-2">{funVerdict(acc)}</p>}
      {skipped > 0 && (
        <p className="mt-2 text-sm text-muted">
          {skipped} {skipped === 1 ? "Frage" : "Fragen"} übersprungen – sie kommen in einer späteren Session wieder.
        </p>
      )}
      <div className="mt-8 grid grid-cols-3 gap-3">
        {[
          ["Treffer", outcomes.length ? pct(acc) : "–"],
          ["XP", `+${xp}`],
          ["Beste Combo", String(bestCombo)],
        ].map(([label, value]) => (
          <div key={label} className="card p-4">
            <p className="display text-3xl tabular-nums">{value}</p>
            <p className="eyebrow mt-1">{label}</p>
          </div>
        ))}
      </div>

      {mistakes.length > 0 && (
        <div className="card mt-6 p-5 text-left">
          <p className="font-semibold">Diese Fragen solltest du dir nochmal ansehen</p>
          <p className="text-sm text-muted">Markiere sie, um sie später gezielt zu wiederholen.</p>
          <ul className="mt-3 space-y-2 text-sm text-ink-2">
            {mistakes.map((q) => (
              <li key={q.id} className="flex items-start gap-2">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-bad" />
                <span className="flex-1 pt-1">{q.type === "tf" ? q.statement : q.prompt}</span>
                <MarkButton kind="q" subjectId={subjectId} id={q.id} label={false} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {mistakes.length > 0 && (
          <Button onClick={() => onRetry(mistakes)}>
            <RotateCcw className="size-4" /> Fehler wiederholen
          </Button>
        )}
        <Button variant={mistakes.length ? "secondary" : "primary"} onClick={onRestart}>
          Neue Session
        </Button>
        <ButtonLink variant="ghost" href={base}>
          Zur Übersicht
        </ButtonLink>
      </div>
    </div>
  );
}
