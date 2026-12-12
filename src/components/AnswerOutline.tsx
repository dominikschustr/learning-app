import { ArrowDown, Check, ChevronDown, Lightbulb, Minus, Plus, X } from "lucide-react";
import { forceOf, type Outline, type OutlineBlock, type OutlineItem } from "@/lib/schema";
import { cn } from "@/lib/utils";
import { FormulaText } from "./FormulaText";

type Tone = OutlineItem["tone"];

const CHIP: Record<Tone, string> = {
  none: "bg-accent/10 text-accent",
  good: "bg-good-soft text-good",
  bad: "bg-bad-soft text-bad",
  warn: "bg-warn-soft text-warn",
};

const DOT: Record<Tone, string> = { none: "bg-accent", good: "bg-good", bad: "bg-bad", warn: "bg-warn" };

const FRAME: Record<Tone, string> = {
  none: "border-line",
  good: "border-good/35",
  bad: "border-bad/35",
  warn: "border-warn/35",
};

/** Text mit **fett** hervorgehobenen Schlüsselbegriffen. */
function Rich({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className}>
      {text.replace(/ %/g, "\u00a0%").split("**").map((t, i) =>
        i % 2 ? (
          <strong key={i} className="font-semibold text-ink">
            <FormulaText text={t} />
          </strong>
        ) : (
          t && <FormulaText key={i} text={t} />
        ),
      )}
    </span>
  );
}

function Tag({ item, className }: { item: Pick<OutlineItem, "tag" | "tone">; className?: string }) {
  if (!item.tag) return null;
  return (
    <span className={cn("inline-block rounded-full px-2 py-0.5 text-xs font-semibold leading-snug", CHIP[item.tone], className)}>
      {item.tag}
    </span>
  );
}

/** Stichpunkte, danach Vor- und Nachteile eines Bausteins. */
function Body({ item, className }: { item: OutlineItem; className?: string }) {
  const { points, pros, cons, tone } = item;
  if (!points.length && !pros.length && !cons.length) return null;
  return (
    <div className={cn("space-y-2.5 leading-relaxed text-ink-2", className)}>
      {points.length === 1 ? (
        <p>
          <Rich text={points[0]} />
        </p>
      ) : (
        points.length > 1 && (
          <ul className="space-y-1">
            {points.map((p, i) => (
              <li key={i} className="flex gap-2">
                <span className={cn("mt-[0.6em] size-1.5 shrink-0 rounded-full opacity-60", DOT[tone])} aria-hidden />
                <Rich text={p} className="min-w-0" />
              </li>
            ))}
          </ul>
        )
      )}
      {(pros.length > 0 || cons.length > 0) && (
        <div className={cn("grid gap-2", pros.length > 0 && cons.length > 0 && "sm:grid-cols-2")}>
          <Signed list={pros} good />
          <Signed list={cons} />
        </div>
      )}
    </div>
  );
}

function Signed({ list, good }: { list: string[]; good?: boolean }) {
  if (!list.length) return null;
  const Icon = good ? Plus : Minus;
  return (
    <ul aria-label={good ? "Vorteile" : "Nachteile"} className={cn("space-y-1 rounded-lg px-3 py-2", good ? "bg-good-soft" : "bg-bad-soft")}>
      {list.map((p, i) => (
        <li key={i} className="flex gap-2">
          <Icon className={cn("mt-1 size-3.5 shrink-0", good ? "text-good" : "text-bad")} strokeWidth={3} aria-hidden />
          <Rich text={p} className="min-w-0" />
        </li>
      ))}
    </ul>
  );
}

function Head({ item }: { item: OutlineItem }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="font-semibold leading-snug text-ink">
        <FormulaText text={item.label} />
      </span>
      <Tag item={item} />
    </div>
  );
}

function Cards({ items, className }: { items: OutlineItem[]; className?: string }) {
  // Vor-/Nachteile brauchen die volle Breite; eine einzelne letzte Kachel füllt die Zeile
  const wide = items.length === 1 || items.some((i) => i.pros.length > 0 && i.cons.length > 0);
  return (
    <div className={cn("grid gap-2.5", !wide && (items.length === 3 ? "md:grid-cols-3" : "sm:grid-cols-2"), className)}>
      {items.map((item, i) => (
        <div
          key={i}
          className={cn(
            "rounded-xl border bg-surface p-3",
            FRAME[item.tone],
            !wide && items.length > 3 && items.length % 2 === 1 && i === items.length - 1 && "sm:col-span-2",
          )}
        >
          <Head item={item} />
          <Body item={item} className="mt-1.5" />
        </div>
      ))}
    </div>
  );
}

function Rows({ items, letters }: { items: OutlineItem[]; letters?: boolean }) {
  return (
    <div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {items.map((item, i) => (
        <div key={i} className="gap-4 p-3 sm:grid sm:grid-cols-[10.5rem_minmax(0,1fr)]">
          <div className="flex items-start gap-2.5">
            {letters && (
              <span
                className={cn("grid size-7 shrink-0 place-items-center rounded-lg text-sm font-bold", CHIP[item.tone])}
                aria-hidden
              >
                {item.label[0]}
              </span>
            )}
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 sm:flex-col sm:items-start">
              <span className="font-semibold leading-snug text-ink">
                <FormulaText text={item.label} />
              </span>
              <Tag item={item} />
            </div>
          </div>
          <Body item={item} className="mt-1.5 sm:mt-0.5" />
        </div>
      ))}
    </div>
  );
}

function Flow({ items }: { items: OutlineItem[] }) {
  return (
    <ol>
      {items.map((item, i) => (
        <li key={i}>
          {i > 0 && <ArrowDown className="mx-auto my-1 size-4 text-muted" aria-hidden />}
          <div className={cn("flex gap-2.5 rounded-xl border bg-surface p-3", FRAME[item.tone])}>
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold", CHIP[item.tone])}>{i + 1}</span>
            <div className="min-w-0 flex-1 pt-0.5">
              <Head item={item} />
              <Body item={item} className="mt-1" />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

function Quad({ block }: { block: OutlineBlock }) {
  const { x, y, items } = block;
  const cell = (item: OutlineItem, i: number) => (
    <div key={i} className={cn("rounded-xl border bg-surface p-3", FRAME[item.tone])}>
      <Head item={item} />
      <Body item={item} className="mt-1.5" />
    </div>
  );
  if (!x || !y) return <div className="grid gap-2.5 sm:grid-cols-2">{items.map(cell)}</div>;
  const head = "text-center text-xs font-semibold text-muted max-sm:hidden";
  return (
    <div className="grid gap-2.5 sm:grid-cols-[1.25rem_minmax(0,1fr)_minmax(0,1fr)]">
      <span className="max-sm:hidden" />
      <span className={head}>{x[0]}</span>
      <span className={head}>{x[1]}</span>
      {[0, 1].map((r) => (
        <div key={r} className="contents">
          <span className={cn(head, "rotate-180 [writing-mode:vertical-rl]")}>{y[r]}</span>
          {items.slice(r * 2, r * 2 + 2).map(cell)}
        </div>
      ))}
    </div>
  );
}

const LEVEL_TONE: Tone[] = ["none", "good", "warn", "bad"];

/** Balken für die Stärke einer Kraft (1 = schwach, 3 = stark). */
function Meter({ level, tone }: { level: number; tone: Tone }) {
  return (
    <span className="inline-flex gap-0.5" aria-hidden>
      {[1, 2, 3].map((n) => (
        <span key={n} className={cn("h-1.5 w-4 rounded-full", n <= level ? DOT[tone] : "bg-line-strong/60")} />
      ))}
    </span>
  );
}

const FORCES = [
  { id: "entry", name: "New entrants", pos: "col-start-2 row-start-1" },
  { id: "suppliers", name: "Suppliers", pos: "col-start-1 row-start-2" },
  { id: "rivalry", name: "Rivalry", pos: "col-start-2 row-start-2" },
  { id: "buyers", name: "Buyers", pos: "col-start-3 row-start-2" },
  { id: "substitutes", name: "Substitutes", pos: "col-start-2 row-start-3" },
] as const;

function Forces({ items }: { items: OutlineItem[] }) {
  const toned = items.map((i) => ({ ...i, tone: LEVEL_TONE[i.level ?? 0] ?? "none" }));
  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-line bg-surface-2/50 p-3">
        <div className="mx-auto grid max-w-md grid-cols-3 gap-2 text-center">
          {FORCES.map((f) => {
            const item = toned.find((i) => forceOf(i.label) === f.id);
            if (!item) return null;
            return (
              <div
                key={f.id}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 rounded-lg border bg-surface px-1 py-2",
                  f.pos,
                  FRAME[item.tone],
                  f.id === "rivalry" && "border-2",
                )}
              >
                <span className="text-xs font-semibold leading-tight text-ink sm:text-[13px]">{f.name}</span>
                <Meter level={item.level ?? 0} tone={item.tone} />
                <span className="text-[11px] leading-tight text-muted">{item.tag}</span>
              </div>
            );
          })}
        </div>
      </div>
      <Rows items={toned} />
    </div>
  );
}

const VRIO = ["Valuable", "Rare", "Inimitable", "Organized"];
const VRIO_MARK = {
  y: { Icon: Check, cls: "bg-good-soft text-good", label: "ja" },
  p: { Icon: Minus, cls: "bg-warn-soft text-warn", label: "teilweise" },
  n: { Icon: X, cls: "bg-bad-soft text-bad", label: "nein" },
} as const;

function Vrio({ items }: { items: OutlineItem[] }) {
  const details = items.filter((i) => i.points.length || i.pros.length || i.cons.length);
  return (
    <div className="space-y-2.5">
      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <table className="w-full table-fixed text-left">
          <thead className="bg-accent/10 text-ink">
            <tr>
              <th className="w-[46%] px-2.5 py-2 font-semibold sm:w-[30%] sm:px-3">Resource</th>
              {VRIO.map((v) => (
                <th key={v} className="px-0.5 py-2 text-center text-xs font-semibold">
                  <span className="sm:hidden">{v[0]}</span>
                  <span className="max-sm:hidden">{v}</span>
                </th>
              ))}
              <th className="w-[26%] px-3 py-2 font-semibold max-sm:hidden">Outcome</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <tr key={i} className="border-t border-line align-middle">
                <td className="px-2.5 py-2 font-medium leading-snug text-ink sm:px-3">
                  {item.label}
                  {/* Handy: Ergebnis unter dem Namen statt in einer eigenen Spalte */}
                  <Tag item={item} className="mt-1 block w-fit rounded-lg sm:hidden" />
                </td>
                {[...(item.vrio ?? "----")].map((c, j) => {
                  const m = VRIO_MARK[c as keyof typeof VRIO_MARK];
                  return (
                    <td key={j} className="px-0.5 py-2 text-center">
                      {m ? (
                        <span title={`${VRIO[j]}: ${m.label}`} className={cn("inline-grid size-6 place-items-center rounded-full", m.cls)}>
                          <m.Icon className="size-3.5" strokeWidth={3} />
                          <span className="sr-only">{m.label}</span>
                        </span>
                      ) : (
                        <span className="text-muted" title="nicht geprüft">·</span>
                      )}
                    </td>
                  );
                })}
                <td className="px-3 py-2 max-sm:hidden">
                  <Tag item={item} className="rounded-lg" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {details.length > 0 && <Rows items={details.map((i) => ({ ...i, tag: "" }))} />}
    </div>
  );
}

const STAGES = ["Introduction", "Growth", "Shakeout", "Maturity", "Decline"];
/** Punkte der Kurve in der Mitte jeder Phase (viewBox 500 × 130). */
const STAGE_POINT = [
  [50, 106],
  [150, 66],
  [250, 30],
  [350, 22],
  [450, 60],
];

function Lifecycle({ items }: { items: OutlineItem[] }) {
  const marked = items.filter((i) => i.level);
  const active = new Set(marked.map((i) => i.level));
  const details = items.filter((i) => i.points.length || i.pros.length || i.cons.length);
  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-line bg-surface-2/50 px-2 pb-2 pt-3">
        <svg viewBox="0 0 500 130" className="block w-full" role="img" aria-label={`Lebenszyklus: ${marked.map((i) => `${i.label} – ${STAGES[i.level! - 1]}`).join(", ")}`}>
          {[100, 200, 300, 400].map((x) => (
            <line key={x} x1={x} x2={x} y1={4} y2={126} className="stroke-line-strong" strokeDasharray="3 4" />
          ))}
          <path
            d="M0 118 C 30 116, 35 112, 50 106 S 115 92, 150 66 S 215 36, 250 30 S 315 20, 350 22 S 425 40, 450 60 S 490 92, 500 98"
            fill="none"
            className="stroke-accent"
            strokeWidth={3}
            strokeLinecap="round"
          />
          {[...active].map((l) => {
            const [x, y] = STAGE_POINT[l! - 1];
            return (
              <g key={l}>
                <circle cx={x} cy={y} r={13} className="fill-accent" opacity={0.18} />
                <circle cx={x} cy={y} r={6.5} className="fill-accent stroke-surface" strokeWidth={2} />
              </g>
            );
          })}
        </svg>
        <div className="mt-1 grid grid-cols-5 text-center text-[10px] leading-tight sm:text-xs">
          {STAGES.map((s, i) => (
            <div key={s} className={cn("px-0.5", active.has(i + 1) ? "font-bold text-accent" : "text-muted")}>
              {s === "Introduction" ? (
                <>
                  <span className="sm:hidden">Intro</span>
                  <span className="max-sm:hidden">{s}</span>
                </>
              ) : (
                s
              )}
              {marked
                .filter((m) => m.level === i + 1 && marked.length > 1)
                .map((m) => (
                  <span key={m.label} className="mt-0.5 block font-medium text-ink">
                    {m.label}
                  </span>
                ))}
            </div>
          ))}
        </div>
      </div>
      {details.length > 0 && <Rows items={details} />}
    </div>
  );
}

function PositionMap({ block }: { block: OutlineBlock }) {
  const [xName, xLow, xHigh] = block.x!;
  const [yName, yLow, yHigh] = block.y!;
  const details = block.items.filter((i) => i.points.length || i.pros.length || i.cons.length);
  return (
    <div className="space-y-2.5">
      <div className="rounded-xl border border-line bg-surface-2/50 p-3">
        <div className="mx-auto max-w-lg text-[11px] leading-tight text-muted sm:text-xs">
          <p className="mb-1.5">
            <span className="font-semibold text-ink">↑ {yName}</span> ({yLow} → {yHigh})
          </p>
          <div className="relative h-60 border-b-2 border-l-2 border-line-strong sm:h-64">
            <span className="absolute inset-x-0 top-1/2 border-t border-dashed border-line-strong" aria-hidden />
            <span className="absolute inset-y-0 left-1/2 border-l border-dashed border-line-strong" aria-hidden />
            {block.items.map((item, i) => {
              const [x, y] = item.at!;
              return (
                <div
                  key={i}
                  className="absolute flex w-24 -translate-x-1/2 translate-y-[calc(100%-0.4375rem)] flex-col items-center gap-1 text-center sm:w-32"
                  style={{ left: `${x}%`, bottom: `${y}%` }}
                >
                  <span className={cn("size-3.5 rounded-full ring-4 ring-surface", DOT[item.tone])} aria-hidden />
                  <span className="rounded bg-surface px-1 py-0.5 font-semibold text-ink">{item.label}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-1.5 text-right">
            <span className="font-semibold text-ink">{xName} →</span> ({xLow} → {xHigh})
          </p>
        </div>
      </div>
      {details.length > 0 && <Rows items={details} />}
    </div>
  );
}

function BlockView({ block }: { block: OutlineBlock }) {
  switch (block.layout) {
    case "cards":
      return <Cards items={block.items} />;
    case "rows":
      return <Rows items={block.items} />;
    case "letters":
      return <Rows items={block.items} letters />;
    case "flow":
      return <Flow items={block.items} />;
    case "quad":
      return <Quad block={block} />;
    case "forces":
      return <Forces items={block.items} />;
    case "vrio":
      return <Vrio items={block.items} />;
    case "lifecycle":
      return <Lifecycle items={block.items} />;
    case "map":
      return <PositionMap block={block} />;
  }
}

/** Gegliederte Musterlösung: Abschnitte mit passender Grafik, Fazit und der ausformulierte Text zum Aufklappen. */
export function AnswerOutline({ outline, prose }: { outline: Outline; prose: string }) {
  return (
    <div className="mt-3 space-y-5 text-sm">
      {outline.blocks.map((b, i) => (
        <section key={i}>
          {b.title && <h3 className="mb-2 text-[15px] font-semibold leading-snug text-ink">{b.title}</h3>}
          {b.intro && (
            <p className="mb-2.5 leading-relaxed text-ink-2">
              <Rich text={b.intro} />
            </p>
          )}
          <BlockView block={b} />
        </section>
      ))}
      {outline.conclusion && (
        <div className="rounded-xl bg-accent/10 p-3 leading-relaxed text-ink">
          <p className="mb-0.5 flex items-center gap-1.5 font-semibold text-accent">
            <Lightbulb className="size-4" aria-hidden /> Conclusion
          </p>
          <Rich text={outline.conclusion} />
        </div>
      )}
      {outline.note && (
        <p className="leading-relaxed text-muted">
          <Rich text={outline.note} />
        </p>
      )}
      <details className="group/prose border-t border-line pt-3">
        <summary className="flex cursor-pointer list-none items-center gap-1.5 font-semibold text-ink-2">
          <ChevronDown className="size-4 transition group-open/prose:rotate-180" aria-hidden />
          Als Fließtext, wie in der Klausur
        </summary>
        <p className="mt-2 whitespace-pre-line leading-relaxed text-ink-2">
          <FormulaText text={prose} />
        </p>
      </details>
    </div>
  );
}
