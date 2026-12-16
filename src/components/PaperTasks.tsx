"use client";

import { Bookmark, Check, Minus, Play, Plus, Shuffle, Users, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { paperItems, type Paper, type Question, type Subject, type SubjectContent } from "@/lib/schema";
import { itemStatus, type ItemStatus } from "@/lib/srs";
import { highlightedIn, useHighlightIndex, whoText } from "@/lib/highlights";
import { markKey, useApp } from "@/lib/store";
import { tableRange } from "@/lib/tables";
import { ADD_MARKED, exerciseSlot, markedExercises, shortTopic } from "@/lib/tasksets";
import { cn, itemKey } from "@/lib/utils";
import { MarkButton } from "./MarkButton";
import { formulaPlain } from "./FormulaText";
import { ExtraBadge } from "./Questions";
import { fmtPoints, slotLabel } from "./Papers";
import { Bar, ButtonLink } from "./ui";

export type Row = {
  key: string;
  q: Question;
  /** z. B. „Part 2 · b)“ */
  slot: string;
  /** Aufgabentitel im Klausurbogen, z. B. „CGU Lyon“ */
  section: string;
  topic: string;
  points: number;
  /** Ankreuztabelle („Objective oder CPV?“): alle Fragen der Tabelle, die hier in einer Zeile stehen (q = erste) */
  all?: Question[];
};

const questionsOf = (r: Row): Question[] => r.all ?? [r.q];
/** ids aller Fragen hinter diesen Zeilen, jede einmal */
export const idsOf = (rows: Row[]): string[] => [...new Set(rows.flatMap(questionsOf).map((q) => q.id))];

/** Gemeinsamer Stand mehrerer Fragen: falsch, sobald eine falsch ist; offen, solange eine offen ist. */
function statusOf(all: ItemStatus[]): ItemStatus {
  return (["wrong", "new", "recovered"] as const).find((s) => all.includes(s)) ?? "first";
}

export type Group = { id: string; eyebrow: string; title: string; extra: boolean; rows: Row[] };

type StatusFilter = "all" | "open" | "done" | "wrong" | "marked" | "others";

export const STATUS: Record<ItemStatus, { label: string; color: string }> = {
  new: { label: "Offen", color: "var(--line-strong)" },
  first: { label: "Richtig", color: "var(--good)" },
  recovered: { label: "Richtig nach Fehler", color: "var(--warn)" },
  wrong: { label: "Zuletzt falsch", color: "var(--bad)" },
};

const TYPE_LABEL = (q: Question) =>
  q.type === "mc" ? "MC" : q.type === "tf" ? "T/F" : q.results.length ? "Rechnen" : "Text";

/** Fragetyp-Filter (steht als ?type=… in der URL) */
const TYPES = [
  ["mc", "MC"],
  ["tf", "T/F"],
  ["calc", "Rechnen"],
  ["text", "Text"],
] as const;
type TypeFilter = (typeof TYPES)[number][0];
const typeOf = (q: Question): TypeFilter =>
  q.type === "mc" ? "mc" : q.type === "tf" ? "tf" : q.results.length ? "calc" : "text";

/** Kurzcode eines Kapitels, z. B. „T3“ aus „T3 · Non-current assets …“. */
const code = (title: string) => title.split(" · ")[0];

/** Zeilen einer Klausur: jede Teilaufgabe einzeln, mit Position, Thema und Punkten. */
export function rowsOf(paper: Paper, byId: Map<string, Question>): Row[] {
  const items = paperItems(paper).filter((i) => byId.has(i.q));
  const qs = items.map((i) => byId.get(i.q));
  return items.flatMap((i, n) => {
    const q = qs[n]!;
    // Ankreuztabelle: eine Zeile für alle Aussagen
    const table = tableRange(qs, n);
    if (table && table.start !== n) return [];
    const part = paper.parts[i.part];
    const section = part.sections[i.section].title;
    const slot = slotLabel({ part: i.part, partTitle: part.title, instructions: "", section: "", letter: table ? "" : i.letter, points: i.points });
    // Thema: eigenes Feld der Frage, sonst Aufgabentitel bzw. Thema des Klausurteils
    const topic = q.topic || section || part.title.split(/\s[–:-]\s/).slice(1).join(" – ") || part.title;
    if (table) {
      const rows = items.slice(table.start, table.end + 1);
      const all = qs.slice(table.start, table.end + 1).flatMap((x) => x ?? []);
      const points = rows.reduce((s, r) => s + r.points, 0);
      return [{ key: `${paper.id}:${q.id}`, q, slot, section: "", topic: `${topic} – ${all.length} Aussagen in einer Tabelle`, points, all }];
    }
    return [{ key: `${paper.id}:${q.id}`, q, slot, section, topic, points: i.points }];
  });
}

/**
 * Alle Aufgaben der Probeklausuren als Tabelle: Thema, Kapitel, Stand – einzeln oder als Auswahl üben. Auf Wunsch
 * (?add=marked) kommen die markierten Aufgaben aus den Übungen dazu.
 */
export function PaperTasks({ content, papers }: { content: SubjectContent; papers: Paper[] }) {
  const byId = useMemo(() => new Map(content.questions.map((q) => [q.id, q])), [content.questions]);
  // Aufgaben außerhalb der Probeklausuren als eigene, hervorgehobene Gruppen vor den Klausuren: Originalaufgaben aus
  // weiteren Klausuren (Position = Aufgabe in dieser Klausur) und selbst erstellte Zusatzaufgaben
  const groups = useMemo<Group[]>(() => {
    const caseTitle = new Map(content.cases.map((c) => [c.id, c.title.split(" – ")[0]]));
    const extras = content.questions.filter((q) => q.extra);
    const row = (q: Question, slot: string): Row => ({
      key: `extra:${q.id}`,
      q,
      slot,
      section: (q.case && caseTitle.get(q.case)) || "",
      topic: q.topic,
      points: 0,
    });
    const originalRows = extras
      .filter((q) => q.original)
      .map((q) => row(q, [q.basis[0].source, q.basis[0].ref.split(" – ")[0]].filter(Boolean).join(" · ")));
    const extraRows = extras.filter((q) => !q.original).map((q, i) => row(q, `Zusatzaufgabe ${i + 1}`));
    return [
      ...(originalRows.length
        ? [{ id: "original", eyebrow: "Aus weiteren Klausuren", title: "Weitere Klausuraufgaben", extra: true, rows: originalRows }]
        : []),
      ...(extraRows.length ? [{ id: "extra", eyebrow: "Selbst erstellt", title: "Zusatzaufgaben", extra: true, rows: extraRows }] : []),
      ...papers.map((p, i) => ({ id: p.id, eyebrow: `Klausur ${i + 1}`, title: p.title, extra: false, rows: rowsOf(p, byId) })),
    ];
  }, [papers, byId, content.questions, content.cases]);
  const { id: subjectId, lectures } = content.subject;
  const highlights = useHighlightIndex();
  const exercises = useMemo<Group>(() => {
    const caseTitle = new Map(content.cases.map((c) => [c.id, c.title.split(" – ")[0]]));
    const marked = markedExercises(content.questions, papers, lectures, highlightedIn(highlights, subjectId));
    return {
      id: "exercises",
      eyebrow: "Aus den Übungen",
      title: "Markierte Übungsaufgaben",
      extra: false,
      rows: marked.map((q) => ({
        key: `exercise:${q.id}`,
        q,
        slot: exerciseSlot(q),
        section: (q.case && caseTitle.get(q.case)) || "",
        topic: formulaPlain(shortTopic(q)),
        points: 0,
      })),
    };
  }, [content.questions, content.cases, papers, lectures, highlights, subjectId]);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const added = params.get("add") === "marked";
  const toggleAdded = () => {
    const next = new URLSearchParams(params);
    if (added) next.delete("add");
    else next.set("add", "marked");
    router.replace(`${pathname}?${next}`, { scroll: false });
  };
  const exerciseIds = new Set(exercises.rows.map((r) => r.q.id));
  return (
    <TaskBrowser
      subject={content.subject}
      groups={groups}
      addable={{ group: exercises, on: added, toggle: toggleAdded }}
      query={added ? `view=tasks&${ADD_MARKED}` : "view=tasks"}
      practiceHref={(ids, chapter, type) =>
        // mit Übungsaufgaben in der Auswahl: „pick“ kennt beide Töpfe, „papers“ nur die Klausuraufgaben
        `/s/${subjectId}/practice?mode=${ids.some((id) => exerciseIds.has(id)) ? "pick" : "papers"}&q=${ids.join(",")}${chapter === "all" ? "" : `&lecture=${chapter}`}${type === "all" ? "" : `&type=${type}`}${added ? `&${ADD_MARKED}` : ""}`
      }
    />
  );
}

/**
 * Aufgaben in Gruppen als Tabelle mit Kapitel-, Fragetyp- und Standfilter, Auswahl und „Auswahl üben“ – für die
 * Klausuraufgaben und für die Übungen (Online-Tests, Übungsblätter, Vorlesungsfragen).
 */
export function TaskBrowser({
  subject,
  groups: baseGroups,
  addable,
  query,
  practiceHref: hrefFor,
  showPoints = true,
}: {
  subject: Subject;
  groups: Group[];
  /** Gruppe, die sich per Chip zuschalten lässt (markierte Aufgaben aus den Übungen) – steht dann vor den anderen */
  addable?: { group: Group; on: boolean; toggle: () => void };
  /** fester Teil der URL dieser Ansicht, z. B. „view=tasks“ oder „set=quiz“ (Filter werden angehängt) */
  query: string;
  /** Link zum Üben der Auswahl; chapter bzw. type sind „all“, wenn nicht gefiltert */
  practiceHref: (ids: string[], chapter: string, type: string) => string;
  /** Spalte „Punkte“ (nur sinnvoll für Klausuraufgaben) */
  showPoints?: boolean;
}) {
  const items = useApp((s) => s.items);
  const highlights = useHighlightIndex();
  const highlightedBy = (q: Question) => highlights.get(markKey("q", subject.id, q.id)) ?? [];
  // Kapitelfilter steht in der URL (?lecture=t2): so öffnet die Kapitel-Auswahl die Tabelle vorgefiltert,
  // und „Zurück“ aus dem Üben landet wieder beim selben Filter
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const fromUrl = params.get("lecture");
  const chapter = subject.lectures.some((l) => l.id === fromUrl) ? fromUrl! : "all";
  const typeParam = params.get("type");
  const type = TYPES.some(([k]) => k === typeParam) ? (typeParam as TypeFilter) : "all";
  const go = (c: string, t: TypeFilter | "all") =>
    router.replace(
      `${pathname}?${query}${c === "all" ? "" : `&lecture=${c}`}${t === "all" ? "" : `&type=${t}`}`,
      { scroll: false },
    );
  const setChapter = (c: string) => go(c, type);
  const [status, setStatus] = useState<StatusFilter>("all");
  const [selected, setSelected] = useState<string[]>([]);
  const addGroup = addable?.on && addable.group.rows.length ? addable.group : null;
  const groups = useMemo(() => (addGroup ? [addGroup, ...baseGroups] : baseGroups), [addGroup, baseGroups]);

  const byId = useMemo(() => new Map(groups.flatMap((g) => g.rows).flatMap(questionsOf).map((q) => [q.id, q])), [groups]);
  const setType = (t: TypeFilter | "all") => {
    // Auswahl auf den neuen Fragetyp beschränken, damit keine unsichtbaren Aufgaben mitgeübt werden
    if (t !== "all") setSelected((cur) => cur.filter((id) => byId.get(id) && typeOf(byId.get(id)!) === t));
    go(chapter, t);
  };

  const st = (q: Question) => itemStatus(items[itemKey(subject.id, q.id)]);
  const passes = (r: Row) => questionsOf(r).some((q) => passesQ(q));
  const passesQ = (q: Question) => {
    if (chapter !== "all" && q.lecture !== chapter) return false;
    if (type !== "all" && typeOf(q) !== type) return false;
    const s = st(q);
    if (status === "open") return s === "new";
    if (status === "done") return s !== "new";
    if (status === "wrong") return s === "wrong";
    if (status === "marked") return highlightedBy(q).some((h) => h.me);
    if (status === "others") return highlightedBy(q).some((h) => !h.me);
    return true;
  };

  // Gesamtstand über alle Aufgaben (jede Frage einmal, auch wenn sie in zwei Klausuren steht)
  const allQs = [...new Map(groups.flatMap((g) => g.rows).flatMap(questionsOf).map((q) => [q.id, q])).values()];
  // Kacheln und Zähler beziehen sich auf den gewählten Fragetyp (z. B. nur MC-Fragen je Kapitel)
  const unique = type === "all" ? allQs : allQs.filter((q) => typeOf(q) === type);
  const doneCount = unique.filter((q) => st(q) !== "new").length;
  const wrongCount = unique.filter((q) => st(q) === "wrong").length;
  // Stand je Kapitel: wie viele Aufgaben schon bearbeitet, wie viele noch offen, wie viele zuletzt falsch
  const chapterCounts = subject.lectures
    .map((l) => {
      const qs = unique.filter((q) => q.lecture === l.id);
      const done = qs.filter((q) => st(q) !== "new").length;
      const wrong = qs.filter((q) => st(q) === "wrong").length;
      return { id: l.id, code: code(l.title), title: l.title, n: qs.length, done, open: qs.length - done, wrong };
    })
    .filter((c) => c.n > 0 || c.id === chapter);
  const current = chapterCounts.find((c) => c.id === chapter);
  const wrongNow = current?.wrong ?? wrongCount;
  // Markierte Aufgaben im gewählten Kapitel – von dir bzw. von der Lerngruppe – für die Filter
  const inChapter = unique.filter((q) => chapter === "all" || q.lecture === chapter);
  // Anzahl je Fragetyp im gewählten Kapitel (unabhängig vom Fragetyp-Filter)
  const typeCounts = new Map<TypeFilter, number>();
  for (const q of allQs) if (chapter === "all" || q.lecture === chapter) typeCounts.set(typeOf(q), (typeCounts.get(typeOf(q)) ?? 0) + 1);
  const chapterTotal = [...typeCounts.values()].reduce((a, b) => a + b, 0);
  const myCount = inChapter.filter((q) => highlightedBy(q).some((h) => h.me)).length;
  const othersCount = inChapter.filter((q) => highlightedBy(q).some((h) => !h.me)).length;

  // zuschaltbare Aufgaben, die zum gewählten Kapitel und Fragetyp passen (Zahl am Chip)
  const addCount =
    addable?.group.rows.filter((r) => (chapter === "all" || r.q.lecture === chapter) && (type === "all" || typeOf(r.q) === type)).length ?? 0;

  const sel = new Set(selected);
  const toggle = (ids: string[], on: boolean) =>
    setSelected((cur) => (on ? [...new Set([...cur, ...ids])] : cur.filter((id) => !ids.includes(id))));
  // Üben in Tabellenreihenfolge, jede Frage einmal
  const order = unique.map((q) => q.id);
  const pickedInOrder = order.filter((id) => sel.has(id));
  const practiceHref = (ids: string[]) => hrefFor(ids, chapter, type);

  const visible = groups.map((g) => ({ ...g, rows: g.rows.filter(passes) })).filter((g) => g.rows.length);
  // „Alle auswählen“ gilt für alles, was der aktuelle Filter zeigt (jede Frage einmal)
  const visibleIds = idsOf(visible.flatMap((g) => g.rows));
  const allVisible = visibleIds.length > 0 && visibleIds.every((id) => sel.has(id));
  const someVisible = !allVisible && visibleIds.some((id) => sel.has(id));

  return (
    <div className={cn(pickedInOrder.length > 0 && "pb-24")}>
      <p className="text-sm text-muted">
        {current ? `${current.code}: ` : ""}
        {current?.n ?? unique.length} {type === "all" ? "Aufgaben" : `${TYPES.find(([k]) => k === type)![1]}-Aufgaben`} ·{" "}
        <span className="font-semibold text-ink-2">{current?.done ?? doneCount} bearbeitet</span> ·{" "}
        {current?.open ?? unique.length - doneCount} offen ·{" "}
        <span className={cn(wrongNow > 0 && "font-semibold")} style={wrongNow > 0 ? { color: "var(--bad)" } : undefined}>
          {wrongNow} falsch
        </span>
        . Tippe eine Zeile an, um sie auszuwählen, oder starte sie direkt mit ▶.
      </p>

      {/* Stand je Kapitel – zugleich Kapitelfilter */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <ChapterTile
          active={chapter === "all"}
          onClick={() => setChapter("all")}
          code="Alle Kapitel"
          done={doneCount}
          wrong={wrongCount}
          total={unique.length}
          color={subject.color}
        />
        {chapterCounts.map((c) => (
          <ChapterTile
            key={c.id}
            active={chapter === c.id}
            onClick={() => setChapter(c.id)}
            code={c.code}
            title={c.title.split(" · ").slice(1).join(" · ")}
            done={c.done}
            wrong={c.wrong}
            total={c.n}
            color={subject.color}
          />
        ))}
      </div>

      {/* Filter nach Fragetyp – z. B. nur die MC-Fragen eines Kapitels üben */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Fragetyp</span>
        <FilterChip active={type === "all"} onClick={() => setType("all")}>
          Alle · {chapterTotal}
        </FilterChip>
        {TYPES.filter(([k]) => typeCounts.get(k) || type === k).map(([k, label]) => (
          <FilterChip key={k} active={type === k} onClick={() => setType(k)} title={`Nur ${label}-Aufgaben zeigen`}>
            {k === "mc" ? "Nur MC" : label} · {typeCounts.get(k) ?? 0}
          </FilterChip>
        ))}
      </div>

      {/* Filter nach Stand */}
      <div className="mt-2">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", "Alle"],
              ["open", "Nur offene"],
              ["done", "Schon bearbeitet"],
              ["wrong", "Zuletzt falsch"],
            ] as const
          ).map(([k, label]) => (
            <FilterChip key={k} active={status === k} onClick={() => setStatus(k)}>
              {label}
              {k === "wrong" && ` · ${wrongNow}`}
            </FilterChip>
          ))}
          {(myCount > 0 || status === "marked") && (
            <FilterChip active={status === "marked"} onClick={() => setStatus("marked")} title="Aufgaben, die du markiert hast">
              <Bookmark className="size-3.5" /> Von mir markiert · {myCount}
            </FilterChip>
          )}
          {(othersCount > 0 || status === "others") && (
            <FilterChip
              active={status === "others"}
              onClick={() => setStatus("others")}
              title="Aufgaben, die jemand aus deiner Lerngruppe markiert hat"
            >
              <Users className="size-3.5" /> Von anderen markiert · {othersCount}
            </FilterChip>
          )}
        </div>
      </div>

      {/* Markierte Aufgaben aus den Übungen dazunehmen – ergänzt die Tabelle, die Filter oben gelten auch für sie */}
      {addable && (addable.group.rows.length > 0 || addable.on) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted">Ergänzen</span>
          <FilterChip
            active={addable.on}
            onClick={addable.toggle}
            title={
              addable.on
                ? "Markierte Aufgaben aus den Übungen wieder ausblenden"
                : "Aufgaben aus den Übungen, die du oder deine Lerngruppe markiert habt, mit in die Tabelle nehmen"
            }
          >
            {addable.on ? <Check className="size-3.5" /> : <Plus className="size-3.5" />} Markierte aus den Übungen · {addCount}
          </FilterChip>
        </div>
      )}

      {visibleIds.length > 0 && (
        <button
          type="button"
          role="checkbox"
          aria-checked={someVisible ? "mixed" : allVisible}
          onClick={() => toggle(visibleIds, !allVisible)}
          className="mt-4 inline-flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-ink-2 transition hover:bg-surface-2 sm:px-4"
        >
          <span
            className={cn(
              "grid size-5 shrink-0 place-items-center rounded-md border transition",
              allVisible || someVisible ? "border-ink bg-ink text-bg" : "border-line-strong bg-surface",
            )}
          >
            {allVisible ? (
              <Check className="size-3.5" strokeWidth={3} />
            ) : someVisible ? (
              <Minus className="size-3.5" strokeWidth={3} />
            ) : null}
          </span>
          {allVisible ? "Auswahl aufheben" : `Alle auswählen · ${visibleIds.length}`}
        </button>
      )}

      {!visible.length &&<p className="card mt-6 p-6 text-center text-sm text-muted">Keine Aufgaben für diesen Filter.</p>}

      <div className="mt-6 space-y-6">
        {visible.map(({ id, eyebrow, title, extra, rows }) => {
          const ids = idsOf(rows);
          const all = ids.every((id) => sel.has(id));
          const some = !all && ids.some((id) => sel.has(id));
          const done = ids.filter((id) => st(byId.get(id)!) !== "new").length;
          return (
            <section
              key={id}
              className={cn(
                "card overflow-hidden",
                extra &&
                  (id === "original"
                    ? "border-amber-300 ring-1 ring-amber-300 dark:border-amber-400/40 dark:ring-amber-400/40"
                    : "border-indigo-300 ring-1 ring-indigo-300 dark:border-indigo-400/40 dark:ring-indigo-400/40"),
              )}
            >
              <header
                className={cn(
                  "flex items-center gap-3 border-b border-line px-3 py-2.5 sm:px-4",
                  extra ? (id === "original" ? "bg-amber-50 dark:bg-amber-400/10" : "bg-indigo-50 dark:bg-indigo-400/10") : "bg-surface-2/60",
                )}
              >
                <Box checked={all} mixed={some} onClick={() => toggle(ids, !all)} label={`Alle Aufgaben von ${title} auswählen`} />
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "text-[0.7rem] font-semibold uppercase tracking-[0.08em]",
                      extra ? (id === "original" ? "text-amber-700 dark:text-amber-300" : "text-indigo-700 dark:text-indigo-300") : "text-muted",
                    )}
                  >
                    {eyebrow}
                  </p>
                  <h3 className="truncate text-sm font-semibold sm:text-base">{title}</h3>
                </div>
                <span className="shrink-0 text-xs tabular-nums text-muted">
                  {done}/{ids.length} bearbeitet
                </span>
              </header>
              <TaskTable
                rows={rows}
                subjectId={subject.id}
                color={subject.color}
                sel={sel}
                toggle={toggle}
                practiceHref={practiceHref}
                lectures={subject.lectures}
                showPoints={showPoints}
              />
            </section>
          );
        })}
      </div>

      {/* Auswahlleiste */}
      {pickedInOrder.length > 0 && (
        <SelectionBar count={pickedInOrder.length} onClear={() => setSelected([])} href={practiceHref(pickedInOrder)} />
      )}
    </div>
  );
}

/** Tabelle der Aufgaben einer Klausur (bzw. der Zusatzaufgaben): Position, Thema, Kapitel, Punkte, Stand, Üben. */
export function TaskTable({
  rows,
  subjectId,
  color,
  sel,
  toggle,
  practiceHref,
  lectures,
  selectAll = false,
  showPoints = true,
}: {
  rows: Row[];
  subjectId: string;
  color: string;
  sel: Set<string>;
  toggle: (ids: string[], on: boolean) => void;
  practiceHref: (ids: string[]) => string;
  lectures: { id: string; title: string }[];
  /** Kästchen im Tabellenkopf, das alle Aufgaben der Tabelle aus- bzw. abwählt (wenn darüber keins steht) */
  selectAll?: boolean;
  /** Spalte „Punkte“ zeigen */
  showPoints?: boolean;
}) {
  const items = useApp((s) => s.items);
  const highlights = useHighlightIndex();
  const highlightedBy = (q: Question) => highlights.get(markKey("q", subjectId, q.id)) ?? [];
  const lectureOf = new Map(lectures.map((l) => [l.id, l.title]));
  const ids = idsOf(rows);
  const all = ids.length > 0 && ids.every((id) => sel.has(id));
  const some = !all && ids.some((id) => sel.has(id));
  return (
    <table className="w-full table-fixed border-collapse text-sm">
      <thead className="max-sm:hidden">
        <tr className="border-b border-line text-left text-[0.7rem] font-semibold uppercase tracking-[0.06em] text-muted">
          <th className="w-11 py-2 pl-3 align-middle sm:pl-4">
            {selectAll && (
              <Box checked={all} mixed={some} onClick={() => toggle(ids, !all)} label={all ? "Auswahl aufheben" : "Alle Aufgaben auswählen"} />
            )}
          </th>
          <th className="w-[11rem] py-2 pr-3 font-semibold">Aufgabe</th>
          <th className="py-2 pr-3 font-semibold">Thema</th>
          <th className="w-16 py-2 pr-3 font-semibold">Kapitel</th>
          {showPoints && <th className="w-14 py-2 pr-3 text-right font-semibold">Punkte</th>}
          <th className="w-[9.5rem] py-2 pr-2 font-semibold">Stand</th>
          <th className="w-[5.5rem] py-2 pr-3" />
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const qs = questionsOf(r);
          const rowIds = qs.map((q) => q.id);
          const states = rowIds.map((id) => items[itemKey(subjectId, id)]);
          const seen = Math.min(...states.map((s) => s?.seen ?? 0));
          const status = STATUS[statusOf(states.map(itemStatus))];
          const on = rowIds.every((id) => sel.has(id));
          const lecture = lectureOf.get(r.q.lecture) ?? r.q.lecture;
          const who = r.all ? [] : highlightedBy(r.q);
          return (
            <tr
              key={r.key}
              onClick={() => toggle(rowIds, !on)}
              className={cn(
                "cursor-pointer border-b border-line/70 align-top transition last:border-0 hover:bg-surface-2/60",
                r.q.extra && (r.q.original ? "bg-amber-50/50 dark:bg-amber-400/5" : "bg-indigo-50/50 dark:bg-indigo-400/5"),
                on && "bg-accent/5",
              )}
            >
              <td className="w-11 py-3 pl-3 sm:pl-4">
                <Box checked={on} onClick={() => toggle(rowIds, !on)} label={`${r.slot} auswählen`} />
              </td>
              <td className="w-[11rem] py-3 pr-3 max-sm:hidden">
                <span className="block font-medium text-ink-2">{r.slot}</span>
                {r.section && <span className="block truncate text-xs text-muted">{r.section}</span>}
              </td>
              <td className="py-3 pr-3">
                {/* Mobil: Position und Kapitel über dem Thema */}
                <span className="mb-0.5 block truncate text-xs text-muted sm:hidden">
                  {r.slot} · {code(lecture)}
                  {r.points > 0 && ` · ${fmtPoints(r.points)} P.`}
                </span>
                <span className="block font-semibold leading-snug">{r.topic}</span>
                {r.q.extra && <ExtraBadge q={r.q} className="mt-1" />}
                <span className="mt-0.5 block text-xs text-muted">
                  {TYPE_LABEL(r.q)}
                  <span className="sm:hidden">
                    {" · "}
                    <StatusLabel color={status.color} label={status.label} seen={seen} />
                  </span>
                </span>
                {who.length > 0 && (
                  <span
                    title={`Markiert von ${who.map((h) => (h.me ? "dir" : h.name)).join(", ")}`}
                    className="mt-1.5 inline-flex max-w-full items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-xs font-semibold text-accent"
                  >
                    <Bookmark className="size-3 shrink-0" fill="currentColor" />
                    <span className="truncate">{whoText(who)}</span>
                  </span>
                )}
              </td>
              <td className="w-16 py-3 pr-3 max-sm:hidden">
                <span
                  title={lecture}
                  className="inline-flex rounded-md px-1.5 py-0.5 text-xs font-semibold"
                  style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, color: color }}
                >
                  {code(lecture)}
                </span>
              </td>
              {showPoints && (
                <td className="w-14 py-3 pr-3 text-right tabular-nums text-ink-2 max-sm:hidden">
                  {r.points > 0 ? fmtPoints(r.points) : "–"}
                </td>
              )}
              <td className="w-[9.5rem] py-3 pr-2 max-sm:hidden">
                <StatusLabel color={status.color} label={status.label} seen={seen} />
              </td>
              <td className="w-12 py-2 pr-3 text-right sm:w-[5.5rem]">
                <span className="inline-flex items-center justify-end gap-0.5 max-sm:flex-col-reverse">
                  {!r.all && <MarkButton kind="q" subjectId={subjectId} id={r.q.id} label={false} className="size-9" />}
                  <Link
                    href={practiceHref(rowIds)}
                    onClick={(e) => e.stopPropagation()}
                    title="Nur diese Aufgabe üben"
                    aria-label={`${r.slot} üben`}
                    className="inline-grid size-9 place-items-center rounded-full text-ink-2 transition hover:bg-ink hover:text-bg"
                  >
                    <Play className="size-4" />
                  </Link>
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const MIXED_KEY = "lernwerk-mixed";

/**
 * Leiste am unteren Rand: Anzahl ausgewählter Aufgaben, Auswahl leeren, Reihenfolge (der Reihe nach oder gemischt),
 * Auswahl üben. Die Wahl der Reihenfolge bleibt in diesem Browser gespeichert.
 */
export function SelectionBar({ count, onClear, href }: { count: number; onClear: () => void; href: string }) {
  const [mixed, setMixed] = useState(() => typeof window !== "undefined" && localStorage.getItem(MIXED_KEY) === "1");
  const toggleMixed = () => {
    setMixed((m) => {
      localStorage.setItem(MIXED_KEY, m ? "0" : "1");
      return !m;
    });
  };
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-md">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <button
          type="button"
          onClick={onClear}
          className="inline-grid size-10 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink"
          aria-label="Auswahl leeren"
          title="Auswahl leeren"
        >
          <X className="size-5" />
        </button>
        <span className="min-w-0 flex-1 text-sm font-semibold">
          {count} {count === 1 ? "Aufgabe" : "Aufgaben"} ausgewählt
        </span>
        <button
          type="button"
          onClick={toggleMixed}
          aria-pressed={mixed}
          title={mixed ? "Gemischt: Aufgaben in zufälliger Reihenfolge" : "Der Reihe nach: Kapitel für Kapitel"}
          className={cn(
            "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition",
            mixed ? "border-accent/40 bg-accent/15 text-accent" : "border-line bg-surface text-ink-2 hover:bg-surface-2",
          )}
        >
          <Shuffle className="size-4" /> <span className="max-sm:sr-only">Gemischt</span>
        </button>
        <ButtonLink href={mixed ? `${href}&order=random` : href}>
          <Play className="size-4" /> Auswahl üben
        </ButtonLink>
      </div>
    </div>
  );
}

function StatusLabel({ color, label, seen }: { color: string; label: string; seen: number }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
      <span className={cn(seen ? "font-medium text-ink-2" : "text-muted")}>{label}</span>
      {seen > 1 && <span className="text-muted tabular-nums">· {seen}×</span>}
    </span>
  );
}

function Box({ checked, mixed, onClick, label }: { checked: boolean; mixed?: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={mixed ? "mixed" : checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-md border transition",
        checked || mixed ? "border-ink bg-ink text-bg" : "border-line-strong bg-surface hover:border-ink-2",
      )}
    >
      {checked ? <Check className="size-3.5" strokeWidth={3} /> : mixed ? <Minus className="size-3.5" strokeWidth={3} /> : null}
    </button>
  );
}

/** Kachel im Kapitelfilter: Kapitel, Fortschrittsbalken, bearbeitet / offen / zuletzt falsch. */
function ChapterTile({
  active,
  onClick,
  code,
  title,
  done,
  wrong,
  total,
  color,
}: {
  active: boolean;
  onClick: () => void;
  code: string;
  title?: string;
  done: number;
  /** Aufgaben, die zuletzt falsch beantwortet wurden */
  wrong: number;
  total: number;
  color: string;
}) {
  const open = total - done;
  return (
    <button
      type="button"
      onClick={onClick}
      title={title ? `${code} · ${title}` : undefined}
      aria-pressed={active}
      className={cn(
        "flex min-w-0 flex-col rounded-xl border p-2.5 text-left transition",
        active ? "border-ink bg-surface-2 ring-1 ring-ink" : "border-line bg-surface hover:bg-surface-2",
      )}
    >
      <span className="flex items-baseline justify-between gap-2">
        <span className="truncate text-xs font-semibold">{code}</span>
        <span className="shrink-0 text-xs tabular-nums text-muted">
          {done}/{total}
        </span>
      </span>
      {title && <span className="mt-0.5 truncate text-xs text-muted">{title}</span>}
      <Bar value={total ? done / total : 0} color={color} className="mt-2" />
      <span className="mt-1.5 text-xs text-muted">
        <span className={cn(done ? "font-semibold text-ink-2" : "")}>{done} bearbeitet</span> ·{" "}
        <span className={cn(open ? "" : "font-semibold")} style={open ? undefined : { color: "var(--good)" }}>
          {open} offen
        </span>
      </span>
      {/* Wie viele davon zuletzt falsch beantwortet – eigene Zeile, damit nichts mitten im Satz umbricht */}
      {done > 0 && (
        <span
          title="Aufgaben, die du zuletzt falsch beantwortet hast"
          className={cn("mt-0.5 inline-flex items-center gap-1 text-xs", wrong > 0 ? "font-semibold" : "text-muted")}
          style={wrong > 0 ? { color: "var(--bad)" } : undefined}
        >
          <X className="size-3 shrink-0" strokeWidth={3} />
          {wrong} zuletzt falsch
        </span>
      )}
    </button>
  );
}

function FilterChip({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition",
        active ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink-2 hover:bg-surface-2",
      )}
    >
      {children}
    </button>
  );
}
