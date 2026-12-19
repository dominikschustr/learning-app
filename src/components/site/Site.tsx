"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { AuthScreen } from "../AuthScreen";
import { Landing } from "./Landing";
import { StartFlow } from "./StartFlow";
import type { SiteData } from "./data";

/**
 * Was jemand ohne Anmeldung sieht: die Website auf „/“, die Auswahl von Hochschule und Semester auf „/start“,
 * sonst die Anmeldung (auch bei Links tief in die App).
 */
export function Site(data: SiteData) {
  const path = usePathname().replace(/\/+$/, "") || "/";
  if (path === "/") return <Landing {...data} />;
  if (path === "/start") return <StartFlow {...data} />;
  return <AuthScreen />;
}

/** Für Seiten, die es nur ohne Anmeldung gibt (z. B. /login): angemeldet geht es zur Übersicht. */
export function GoHome() {
  const router = useRouter();
  useEffect(() => router.replace("/"), [router]);
  return null;
}
