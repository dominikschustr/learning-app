import { AccessGate } from "@/components/Paywall";
import { getSubjectContent } from "@/lib/content";

export default async function SubjectLayout({ children, params }: LayoutProps<"/s/[id]">) {
  const { id } = await params;
  const subject = getSubjectContent(id)?.subject;
  if (!subject) return children;
  return (
    <AccessGate subjectId={id} subjectName={subject.name} firstLecture={subject.lectures[0].id}>
      {children}
    </AccessGate>
  );
}
