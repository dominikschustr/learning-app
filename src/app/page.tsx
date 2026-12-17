import { Dashboard } from "@/components/Dashboard";
import { getCalendar, getCatalog, getSummaries } from "@/lib/content";

export default function Home() {
  return <Dashboard summaries={getSummaries()} calendar={getCalendar()} catalog={getCatalog()} />;
}
