import type { MetadataRoute } from "next";
import { APP_NAME } from "@/config";

export const dynamic = "force-static";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Web-App-Manifest: nötig, damit die App vom Home-Bildschirm aus Mitteilungen (Web Push) bekommen kann. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: "Study the way you’ll be tested: flashcards, practice questions and mock exams.",
    start_url: `${base}/`,
    scope: `${base}/`,
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: `${base}/apple-icon.png`, sizes: "180x180", type: "image/png" },
      { src: `${base}/icon.svg`, sizes: "any", type: "image/svg+xml" },
    ],
  };
}
