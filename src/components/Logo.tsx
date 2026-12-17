import { cn } from "@/lib/utils";

/** Bildmarke: Spottdrossel (mockingbird) mit hochgestelltem Schwanz – gleiche Form wie src/app/icon.svg. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 66 64" aria-hidden className={cn("shrink-0", className)}>
      <path d={BIRD} fill="currentColor" />
      <circle cx="46" cy="18.5" r="3.4" fill="var(--mark)" />
    </svg>
  );
}

const BIRD =
  "M4 8 L14 6 L22 27 C26 29 30 27 31 22 C32.5 13 38 8 45 8 C51 8 55 11.5 56 17 L63 20.5 L56 24 C56 41 46 52 31 52 L31 60 L26.5 60 L26.5 51.5 C15 49.5 9 41 9 31 Z";
