import { GoHome } from "@/components/site/Site";

export const metadata = { title: "Log in" };

/** Ohne Anmeldung zeigt Providers hier die Anmeldung; angemeldet geht es zur Übersicht. */
export default function LoginPage() {
  return <GoHome />;
}
