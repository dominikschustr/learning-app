import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SetTasks } from "@/components/SetTasks";
import { Skeleton } from "@/components/ui";
import { getAllContent, getSubjectContent } from "@/lib/content";

export const metadata = { title: "Aufgaben" };

export function generateStaticParams() {
  return getAllContent().map((c) => ({ id: c.subject.id }));
}

/** Aufgaben-Tabelle der Übungsaufgaben (?set=quiz) bzw. Übungsblätter (?set=tutorial) eines Fachs. */
export default async function TasksPage({ params }: PageProps<"/s/[id]/tasks">) {
  const { id } = await params;
  const content = getSubjectContent(id);
  if (!content) notFound();
  const questions = content.questions.filter((q) => (q.quiz && content.subject.quizTable) || q.tutorial);
  const used = new Set(questions.flatMap((q) => (q.case ? [q.case] : [])));
  const caseTitles = Object.fromEntries(content.cases.filter((c) => used.has(c.id)).map((c) => [c.id, c.title]));
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <SetTasks subject={content.subject} questions={questions} caseTitles={caseTitles} />
    </Suspense>
  );
}
