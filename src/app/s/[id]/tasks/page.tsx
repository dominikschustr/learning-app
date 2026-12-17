import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SetTasks } from "@/components/SetTasks";
import { Skeleton } from "@/components/ui";
import { getAllContent, getSubjectContent, practiceContent } from "@/lib/content";
import { pastExamIds } from "@/lib/tasksets";

export const metadata = { title: "Questions" };

export function generateStaticParams() {
  return getAllContent().map((c) => ({ id: c.subject.id }));
}

/** Aufgaben-Tabelle der Übungen eines Fachs: alle (?set=all), Online-Tests (quiz), Übungsblätter (tutorial), Vorlesungsfragen (own). */
export default async function TasksPage({ params }: PageProps<"/s/[id]/tasks">) {
  const { id } = await params;
  const content = getSubjectContent(id);
  if (!content) notFound();
  const { questions } = practiceContent(content);
  const used = new Set(questions.flatMap((q) => (q.case ? [q.case] : [])));
  const caseTitles = Object.fromEntries(content.cases.filter((c) => used.has(c.id)).map((c) => [c.id, c.title]));
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <SetTasks subject={content.subject} questions={questions} caseTitles={caseTitles} pastExamIds={pastExamIds(content.papers)} />
    </Suspense>
  );
}
