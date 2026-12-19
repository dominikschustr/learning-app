import { StartFlow } from "@/components/site/StartFlow";
import { getSchools, getSiteSubjects } from "@/lib/content";

export const metadata = { title: "Choose your course" };

/** Ohne Anmeldung zeigt Providers die Auswahl der Website; angemeldet übernimmt diese Seite die Wahl. */
export default function StartPage() {
  return <StartFlow schools={getSchools()} subjects={getSiteSubjects()} inApp />;
}
