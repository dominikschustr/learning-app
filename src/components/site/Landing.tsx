"use client";

import { ArrowRight, BarChart3, Check, ChevronDown, FileText, Layers, ListChecks, RotateCcw, Smartphone, Target, Trophy } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { APP_NAME, PAYWALL } from "@/config";
import { cn, tint } from "@/lib/utils";
import { SampleQuestion } from "../AuthScreen";
import { Icon } from "../Icon";
import { ButtonLink } from "../ui";
import { SiteFooter, SiteHeader } from "./SiteChrome";
import { schoolLabel, semesterFigures, startHref, type SiteData } from "./data";

/** Öffentliche Startseite: wofür Mockbird da ist, welche Hochschulen und Semester es gibt, was es kostet. */
export function Landing({ schools, subjects }: SiteData) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="flex-1">
        <Hero schools={schools} subjects={subjects} />
        <Why />
        <Included />
        <Courses schools={schools} subjects={subjects} />
        <Pricing />
        <Faq schools={schools} />
        <FinalCall />
      </main>
      <SiteFooter schools={schools} />
    </div>
  );
}

const fmt = (n: number) => n.toLocaleString("en-GB");

function Hero({ schools, subjects }: SiteData) {
  const router = useRouter();
  const [school, setSchool] = useState("");
  // Kennzahlen über alle Hochschulen mit Kursen: echte Zahlen aus den Inhalten
  const live = schools.flatMap((s) => s.semesters.map((sem) => semesterFigures(sem, subjects)));
  const total = {
    subjects: new Set(schools.flatMap((s) => s.semesters.flatMap((sem) => sem.subjects))).size,
    questions: live.reduce((a, f) => a + f.questions, 0),
    exams: live.reduce((a, f) => a + f.exams, 0),
  };

  return (
    <section className="safe-x mx-auto grid max-w-6xl gap-12 pb-16 pt-10 sm:pt-16 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16 lg:pb-24">
      <div>
        <p className="eyebrow">For students at {schools.map((s) => s.name).join(", ").replace(/, ([^,]*)$/, " and $1")}</p>
        <h1 className="display mt-3 text-4xl sm:text-6xl">
          Exam prep for <span className="marker">your</span> school
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-2">
          Summaries, flashcards and past exams with worked solutions, matched to the lectures and exams of your programme.
        </p>

        <form
          className="card mt-8 max-w-xl p-5 sm:p-6"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(startHref(school || undefined));
          }}
        >
          <label htmlFor="hero-school" className="font-semibold">
            Where do you study?
          </label>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <select
                id="hero-school"
                value={school}
                onChange={(e) => setSchool(e.target.value)}
                className="h-12 w-full appearance-none rounded-md border border-line-strong bg-surface pl-4 pr-10 text-[15px] outline-none transition focus:border-accent"
              >
                <option value="">Choose your school</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {schoolLabel(s)}
                    {s.semesters.length ? "" : " (coming soon)"}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            </div>
            <button
              type="submit"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-ink px-5 text-sm font-semibold text-bg transition hover:opacity-90"
            >
              Show courses <ArrowRight className="size-4" />
            </button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {schools.map((s) => (
              <Link
                key={s.id}
                href={startHref(s.id)}
                className="inline-flex h-8 items-center rounded-md border border-line px-3 text-sm text-ink-2 transition hover:border-line-strong hover:text-ink"
              >
                {s.name}
              </Link>
            ))}
          </div>
        </form>
        <p className="mt-4 flex items-center gap-2 text-sm text-muted">
          <Check className="size-4 text-good" strokeWidth={3} /> First chapter of every subject free, no payment details needed
        </p>
      </div>

      <div className="flex flex-col gap-4 lg:pt-6">
        <SampleQuestion className="sm:p-7" />
        <dl className="grid grid-cols-3 divide-x divide-line rounded-lg border border-line">
          {[
            [total.subjects, "subjects"],
            [total.questions, "practice questions"],
            [total.exams, "exams with solutions"],
          ].map(([n, label]) => (
            <div key={label} className="px-4 py-4">
              <dt className="sr-only">{label}</dt>
              <dd>
                <span className="display block text-2xl tabular-nums sm:text-3xl">{fmt(n as number)}</span>
                <span className="text-sm text-muted">{label}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

const WHY = [
  {
    icon: Target,
    title: "Specific to your programme",
    text: "Chapters follow your lectures. Questions come from your past exams or are modelled on them.",
  },
  {
    icon: FileText,
    title: "Past exams, worked through",
    text: "Sit past exams and mock exams in the original format, with a step-by-step solution for every task.",
  },
  {
    icon: RotateCcw,
    title: "Mistakes come back",
    text: "Whatever you get wrong returns at the right time, until you get it right.",
  },
  {
    icon: BarChart3,
    title: "Know where you stand",
    text: "Set your exam date and see how ready you are, chapter by chapter.",
  },
];

function Why() {
  return (
    <section className="border-t border-line bg-surface-2">
      <div className="safe-x mx-auto max-w-6xl py-16 sm:py-24">
        <div className="max-w-2xl">
          <h2 className="display text-3xl sm:text-4xl">Why {APP_NAME}?</h2>
          <p className="mt-3 text-lg text-ink-2">Made for the exams you actually sit, not for a textbook.</p>
        </div>
        <ul className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {WHY.map(({ icon: I, title, text }) => (
            <li key={title}>
              <I className="size-6 text-accent" strokeWidth={1.75} />
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-2 leading-relaxed text-ink-2">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const INCLUDED = {
  Material: [
    { icon: Layers, title: "Chapter summaries", text: "The theory of each lecture in short, with the methods and frameworks the exam asks for." },
    { icon: ListChecks, title: "Formula and framework sheets", text: "Everything you need to look up, on one page per subject." },
    { icon: RotateCcw, title: "Flashcards", text: "Definitions and concepts to test yourself on, scheduled so they stick." },
  ],
  Practice: [
    { icon: Target, title: "Practice questions", text: "Multiple choice, true or false, calculations and short answers, each with a worked solution." },
    { icon: FileText, title: "Past exams", text: "Timed and scored like the real thing, then reviewed task by task." },
    { icon: FileText, title: "Original exam papers", text: "Download the original papers as PDFs with the full semester." },
  ],
  Platform: [
    { icon: BarChart3, title: "Progress and exam countdown", text: "Your readiness per subject and a daily plan up to the exam." },
    { icon: Trophy, title: "Leaderboard", text: "Study alongside your cohort in the Uni League or in private leagues with friends." },
    { icon: Smartphone, title: "On every device", text: "Phone, tablet or laptop. Your progress syncs automatically." },
  ],
};

function Included() {
  const tabs = Object.keys(INCLUDED) as (keyof typeof INCLUDED)[];
  const [tab, setTab] = useState<keyof typeof INCLUDED>("Material");
  return (
    <section id="included" className="scroll-mt-16 border-t border-line">
      <div className="safe-x mx-auto max-w-6xl py-16 sm:py-24">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="display text-3xl sm:text-4xl">What you get</h2>
          <div role="tablist" aria-label="What you get" className="inline-flex w-fit rounded-lg border border-line p-1">
            {tabs.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn("h-9 rounded-md px-4 text-sm font-semibold transition", tab === t ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-2")}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <ul role="tabpanel" className="mt-10 grid gap-4 md:grid-cols-3">
          {INCLUDED[tab].map(({ icon: I, title, text }) => (
            <li key={title} className="card p-6">
              <I className="size-5 text-accent" strokeWidth={1.75} />
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="mt-2 leading-relaxed text-ink-2">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Courses({ schools, subjects }: SiteData) {
  const first = schools.find((s) => s.semesters.length) ?? schools[0];
  const [id, setId] = useState(first.id);
  const school = schools.find((s) => s.id === id) ?? first;
  const byId = new Map(subjects.map((s) => [s.id, s]));

  return (
    <section id="courses" className="scroll-mt-16 border-t border-line bg-surface-2">
      <div className="safe-x mx-auto max-w-6xl py-16 sm:py-24">
        <h2 className="display text-3xl sm:text-4xl">Courses by school</h2>
        <p className="mt-3 max-w-2xl text-lg text-ink-2">Pick your school to see the semesters and subjects.</p>
        <div role="tablist" aria-label="School" className="mt-8 flex flex-wrap gap-1 rounded-lg border border-line bg-surface p-1 sm:inline-flex">
          {schools.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={s.id === school.id}
              onClick={() => setId(s.id)}
              className={cn(
                "h-9 rounded-md px-4 text-sm font-semibold transition",
                s.id === school.id ? "bg-ink text-bg" : "text-ink-2 hover:bg-surface-2",
              )}
            >
              {s.name}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="mt-8">
          {school.semesters.length === 0 ? (
            <div className="card max-w-xl p-6 sm:p-8">
              <p className="eyebrow">{schoolLabel(school)}</p>
              <h3 className="display mt-1 text-2xl">Coming soon</h3>
              <p className="mt-2 text-ink-2">We’re preparing the courses for {schoolLabel(school)}. Until then you can try the other courses for free.</p>
            </div>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {school.semesters.map((sem) => {
                const f = semesterFigures(sem, subjects);
                return (
                  <li key={sem.id} className="card flex flex-col p-6 sm:p-7">
                    <div className="border-b border-line pb-4">
                      <p className="eyebrow">{[schoolLabel(school), school.programme].filter(Boolean).join(" · ")}</p>
                      <h3 className="display mt-1 text-2xl">{sem.name}</h3>
                      <p className="mt-1 text-sm text-muted tabular-nums">
                        {fmt(f.chapters)} chapters · {fmt(f.questions)} questions · {fmt(f.exams)} exams
                      </p>
                    </div>
                    <ul className="mt-4 grid flex-1 content-start gap-3">
                      {sem.subjects.map((sid) => {
                        const s = byId.get(sid);
                        if (!s) return null;
                        return (
                          <li key={sid} className="flex items-center gap-3">
                            <Icon name={s.icon} className="size-5 shrink-0" strokeWidth={1.75} style={{ color: tint(s.color) }} />
                            <span className="flex-1">{s.name}</span>
                            <span className="text-sm text-muted tabular-nums">{s.chapters} chapters</span>
                          </li>
                        );
                      })}
                    </ul>
                    <ButtonLink href={startHref(school.id, sem.id)} variant="secondary" className="mt-6 w-full sm:w-fit">
                      Try {sem.name} for free <ArrowRight className="size-4" />
                    </ButtonLink>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section id="pricing" className="scroll-mt-16 border-t border-line">
      <div className="safe-x mx-auto max-w-6xl py-16 sm:py-24">
        <h2 className="display text-3xl sm:text-4xl">Pricing</h2>
        <p className="mt-3 max-w-2xl text-lg text-ink-2">Start for free. Unlock your semester when you’re ready.</p>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          <Plan
            name="Free trial"
            price="€0"
            note="No payment details needed"
            items={["First chapter of every subject", "Summary, flashcards and practice questions for it", "The chapter test"]}
            cta={{ label: "Start for free", href: "/start", variant: "secondary" }}
          />
          <Plan
            name="Full semester"
            price={`€${PAYWALL.price}`}
            note="One-off payment, no subscription"
            items={[
              "Every chapter of every subject in your semester",
              "All past exams and mock exams with worked solutions",
              "Original exam papers as PDF downloads",
              "Mistake analysis and scheduled reviews",
            ]}
            cta={{ label: "Choose your semester", href: "/start", variant: "primary" }}
            highlight
          />
        </div>
      </div>
    </section>
  );
}

function Plan({
  name,
  price,
  note,
  items,
  cta,
  highlight,
}: {
  name: string;
  price: string;
  note: string;
  items: string[];
  cta: { label: string; href: string; variant: "primary" | "secondary" };
  highlight?: boolean;
}) {
  return (
    <div className={cn("card flex flex-col p-6 sm:p-8", highlight && "border-ink")}>
      <h3 className="font-semibold">{name}</h3>
      <p className="mt-3 flex items-baseline gap-2">
        <span className="display text-5xl tabular-nums">{price}</span>
      </p>
      <p className="mt-1 text-sm text-muted">{note}</p>
      <ul className="mt-6 grid flex-1 content-start gap-3">
        {items.map((t) => (
          <li key={t} className="flex items-start gap-2.5">
            <Check className="mt-1 size-4 shrink-0 text-good" strokeWidth={3} /> {t}
          </li>
        ))}
      </ul>
      <ButtonLink href={cta.href} variant={cta.variant} className="mt-8 w-full">
        {cta.label} <ArrowRight className="size-4" />
      </ButtonLink>
    </div>
  );
}

function Faq({ schools }: Pick<SiteData, "schools">) {
  const live = schools.filter((s) => s.semesters.length);
  const soon = schools.filter((s) => !s.semesters.length);
  const join = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : (xs[0] ?? ""));
  const items = [
    {
      q: "Which schools and semesters do you cover?",
      a: `Right now: ${join(live.map((s) => `${schoolLabel(s)}${s.programme ? ` (${s.programme}, ${s.semesters.map((x) => x.name).join(" and ")})` : ""}`))}.${
        soon.length ? ` Courses for ${join(soon.map(schoolLabel))} are in preparation.` : ""
      }`,
    },
    {
      q: "Can I try it before I pay?",
      a: "Yes. With a free account you get the first chapter of every subject in your semester: summary, flashcards, practice questions and the chapter test.",
    },
    {
      q: `What do I get for €${PAYWALL.price}?`,
      a: "Every chapter of every subject in one semester, all past exams and mock exams with worked solutions, and the original exam papers as PDFs. It’s a one-off payment, not a subscription.",
    },
    {
      q: `Is ${APP_NAME} part of my school?`,
      a: `No. ${APP_NAME} is an independent platform and isn’t affiliated with or endorsed by any of these schools.`,
    },
    {
      q: "Do I still need to go to the lectures?",
      a: `${APP_NAME} is built for revising and practising what is examined. It works best alongside your lectures, not instead of them.`,
    },
    {
      q: "Does it work on my phone?",
      a: "Yes, in any browser. You can add it to your home screen like an app. Your progress syncs between devices.",
    },
    {
      q: "Can I change my semester later?",
      a: "Yes, you can switch semesters on the overview at any time.",
    },
  ];
  return (
    <section id="faq" className="scroll-mt-16 border-t border-line bg-surface-2">
      <div className="safe-x mx-auto grid max-w-6xl gap-10 py-16 sm:py-24 lg:grid-cols-[1fr_2fr]">
        <h2 className="display text-3xl sm:text-4xl">Frequently asked questions</h2>
        <div className="card divide-y divide-line px-6">
          {items.map(({ q, a }) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                {q}
                <ChevronDown className="size-5 shrink-0 text-muted transition group-open:rotate-180" />
              </summary>
              <p className="mt-3 leading-relaxed text-ink-2">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCall() {
  return (
    <section className="border-t border-line">
      <div className="safe-x mx-auto flex max-w-6xl flex-col items-start gap-6 py-16 sm:py-24 md:flex-row md:items-center md:justify-between">
        <div className="max-w-xl">
          <h2 className="display text-3xl sm:text-4xl">
            Less time, <span className="marker">better</span> grades.
          </h2>
          <p className="mt-3 text-lg text-ink-2">Spend your revision on what’s examined. Try the first chapter of every subject for free.</p>
        </div>
        <ButtonLink href="/start" className="h-12 px-6">
          Start for free <ArrowRight className="size-4" />
        </ButtonLink>
      </div>
    </section>
  );
}
