"use client";

import { Eraser, Highlighter } from "lucide-react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "@/lib/store";
import { addSpans, overlaps, removeSpans, resolveSpans, splitAtSpans, trimRange, type TextSpan } from "@/lib/textmarks";
import { cn } from "@/lib/utils";
import { formulaParts, formulaPlain, renderPart } from "./FormulaText";

type Range0 = Omit<TextSpan, "q">;

/** Offene Leiste: zur aktuellen Textauswahl oder zu einer angetippten Markierung. */
type Pop = { kind: "select"; ranges: Range0[]; anchor: Range } | { kind: "mark"; span: number; anchor: HTMLElement };

type Pos = { x: number; y: number; below: boolean };

const EMPTY: TextSpan[] = [];

/** Position der Leiste: mit Maus über der Stelle, am Handy darunter (über der Auswahl liegt das Menü des Systems). */
function place(rect: DOMRect): Pos | null {
  if (rect.bottom < 0 || rect.top > window.innerHeight || (!rect.width && !rect.height)) return null;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const below = coarse || rect.top < 64;
  const x = Math.min(Math.max(rect.left + rect.width / 2, 90), window.innerWidth - 90);
  return { x, y: below ? rect.bottom + (coarse ? 30 : 10) : rect.top - 10, below };
}

/** Zeichenposition (im angezeigten Text des Absatzes) eines Auswahlrands. */
function offsetIn(el: HTMLElement, node: Node, offset: number): number {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.setEnd(node, offset);
  return r.toString().length;
}

/** Ausgewählte Bereiche je Absatz in box (nur Absätze mit data-para). */
function selectedRanges(box: HTMLElement): { ranges: Range0[]; anchor: Range } | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const ranges: Range0[] = [];
  for (const el of box.querySelectorAll<HTMLElement>("[data-para]")) {
    if (!range.intersectsNode(el)) continue;
    const len = (el.textContent ?? "").length;
    const s = el.contains(range.startContainer) ? offsetIn(el, range.startContainer, range.startOffset) : 0;
    const e = el.contains(range.endContainer) ? offsetIn(el, range.endContainer, range.endOffset) : len;
    if (e > s) ranges.push({ p: Number(el.dataset.para), s, e });
  }
  return ranges.length ? { ranges, anchor: range.cloneRange() } : null;
}

/**
 * Absätze einer Fallbeschreibung mit Textmarker: Text auswählen → „Markieren“; eine Markierung antippen → „Entfernen“.
 * Die Markierungen liegen im Lernstand (caseMarks) unter storeKey und werden mit dem Konto synchronisiert.
 */
export function MarkableText({
  storeKey,
  paragraphs,
  children,
}: {
  storeKey: string;
  paragraphs: string[];
  /** steht zwischen Text und Hinweiszeile (z. B. die Tabellen des Falls) */
  children?: React.ReactNode;
}) {
  const stored = useApp((s) => s.caseMarks?.[storeKey]?.spans ?? EMPTY);
  const setCaseMarks = useApp((s) => s.setCaseMarks);
  const parts = useMemo(() => paragraphs.map(formulaParts), [paragraphs]);
  const plains = useMemo(() => paragraphs.map(formulaPlain), [paragraphs]);
  const spans = useMemo(() => resolveSpans(stored, plains), [stored, plains]);

  const box = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  /** Finger/Maus gerade auf der Leiste: Die Auswahl darf dabei verschwinden, ohne dass die Leiste schließt. */
  const pressing = useRef(false);
  const [pop, setPop] = useState<Pop | null>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const [undo, setUndo] = useState<TextSpan[] | null>(null);

  // Auswahl verfolgen (Maus: erst nach dem Loslassen; Touch: kurz nach der letzten Änderung der Auswahl)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let mouseDown = false;
    const evaluate = () => {
      const el = box.current;
      if (!el) return;
      const found = selectedRanges(el);
      if (found) {
        setPop({ kind: "select", ...found });
        setPos(place(found.anchor.getBoundingClientRect()));
      } else if (!pressing.current) {
        setPop((p) => (p?.kind === "select" ? null : p));
      }
    };
    const onChange = () => {
      clearTimeout(timer);
      if (!mouseDown) timer = setTimeout(evaluate, 220);
    };
    const onDown = (e: MouseEvent) => {
      if (e.button === 0) mouseDown = true;
    };
    const onUp = () => {
      if (!mouseDown) return;
      mouseDown = false;
      clearTimeout(timer);
      timer = setTimeout(evaluate, 10);
    };
    document.addEventListener("selectionchange", onChange);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("mouseup", onUp);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("mouseup", onUp);
    };
  }, []);

  // Offene Leiste: mitscrollen, bei Klick daneben oder Escape schließen
  useEffect(() => {
    if (!pop) return;
    const follow = () => setPos(place(pop.anchor.getBoundingClientRect()));
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      const onOwnMark = !!t?.closest?.("mark[data-span]") && !!box.current?.contains(t);
      if (pop.kind === "mark" && !bar.current?.contains(t) && !onOwnMark) setPop(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPop(null);
    window.addEventListener("scroll", follow, { capture: true, passive: true });
    window.addEventListener("resize", follow);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", follow, { capture: true });
      window.removeEventListener("resize", follow);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [pop]);

  const save = (next: TextSpan[]) => {
    setCaseMarks(storeKey, next);
    setUndo(null);
    setPop(null);
    pressing.current = false;
    window.getSelection()?.removeAllRanges();
  };

  const clearAll = () => {
    const before = spans;
    save([]);
    setUndo(before);
    setTimeout(() => setUndo((u) => (u === before ? null : u)), 8000);
  };

  const onMark = (e: React.MouseEvent<HTMLElement>, i: number) => {
    if (!window.getSelection()?.isCollapsed) return;
    const anchor = e.currentTarget;
    setPop({ kind: "mark", span: i, anchor });
    setPos(place(anchor.getBoundingClientRect()));
  };

  const canAdd = pop?.kind === "select" && pop.ranges.some((r) => plains[r.p] !== undefined && trimRange(plains[r.p], r.s, r.e));
  const canRemove = pop?.kind === "mark" || (pop?.kind === "select" && overlaps(spans, pop.ranges));

  return (
    <div ref={box} className="space-y-3 sm:space-y-4">
      {paragraphs.map((_, p) => {
        const mine = spans.map((sp, i) => ({ ...sp, i })).filter((sp) => sp.p === p);
        const groups: { mark: number; nodes: React.ReactNode[] }[] = [];
        splitAtSpans(parts[p], mine).forEach((pc, j) => {
          const node = renderPart(pc.part, pc.t, j);
          const last = groups.at(-1);
          if (last && last.mark === pc.mark) last.nodes.push(node);
          else groups.push({ mark: pc.mark, nodes: [node] });
        });
        return (
          <p key={p} data-para={p} className="whitespace-pre-line">
            {groups.map((g, k) =>
              g.mark < 0 ? (
                <Fragment key={k}>{g.nodes}</Fragment>
              ) : (
                <mark
                  key={k}
                  data-span={mine[g.mark].i}
                  title="Markierung – antippen zum Entfernen"
                  onClick={(e) => onMark(e, mine[g.mark].i)}
                  className={cn(
                    "cursor-pointer rounded-[3px] text-ink [box-decoration-break:clone] [-webkit-box-decoration-break:clone]",
                    pop?.kind === "mark" && pop.span === mine[g.mark].i
                      ? "bg-flame/40 dark:bg-flame/45"
                      : "bg-flame/25 dark:bg-flame/30",
                  )}
                >
                  {g.nodes}
                </mark>
              ),
            )}
          </p>
        );
      })}

      {children}

      {paragraphs.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
          <Highlighter className="size-3.5 shrink-0 text-flame" />
          {undo ? (
            <>
              Markierungen entfernt ·
              <button type="button" onClick={() => save(undo)} className="font-semibold text-accent hover:underline">
                Rückgängig
              </button>
            </>
          ) : spans.length ? (
            <>
              {spans.length === 1 ? "1 Markierung" : `${spans.length} Markierungen`} ·
              <button type="button" onClick={clearAll} className="font-medium hover:text-ink hover:underline">
                alle entfernen
              </button>
            </>
          ) : (
            "Text auswählen, um ihn zu markieren"
          )}
        </p>
      )}

      {pop &&
        pos &&
        (canAdd || canRemove) &&
        createPortal(
          <div
            ref={bar}
            role="toolbar"
            aria-label="Textmarker"
            onPointerDown={() => {
              pressing.current = true;
              setTimeout(() => (pressing.current = false), 1000);
            }}
            // Auswahl beim Klick auf die Leiste behalten (Maus)
            onMouseDown={(e) => e.preventDefault()}
            style={{ left: pos.x, top: pos.y }}
            className={cn(
              "fixed z-[70] flex -translate-x-1/2 select-none items-center gap-0.5 rounded-full bg-ink p-1 text-[13px] font-semibold text-bg shadow-soft",
              !pos.below && "-translate-y-full",
            )}
          >
            {canAdd && (
              <button
                type="button"
                onClick={() => pop.kind === "select" && save(addSpans(spans, pop.ranges, plains))}
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5 hover:bg-bg/15"
              >
                <Highlighter className="size-4 text-flame" />
                Markieren
              </button>
            )}
            {canRemove && (
              <button
                type="button"
                onClick={() =>
                  save(pop.kind === "mark" ? spans.filter((_, i) => i !== pop.span) : removeSpans(spans, pop.ranges, plains))
                }
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5 hover:bg-bg/15"
              >
                <Eraser className="size-4" />
                Entfernen
              </button>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}
