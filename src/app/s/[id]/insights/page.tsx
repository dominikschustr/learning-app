import "katex/dist/katex.min.css";
import { notFound } from "next/navigation";
import { Insights } from "@/components/Insights";
import { getAllContent, getSubjectContent } from "@/lib/content";

export const metadata = { title: "Mistake analysis" };

export function generateStaticParams() {
  return getAllContent().map((c) => ({ id: c.subject.id }));
}

export default async function Page({ params }: PageProps<"/s/[id]/insights">) {
  const { id } = await params;
  const content = getSubjectContent(id);
  if (!content) notFound();
  return <Insights subject={content.subject} questions={content.questions} />;
}
