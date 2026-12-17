import Link from "next/link";
import { cn, tint } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost" | "good" | "bad" | "mark";

const variants: Record<Variant, string> = {
  primary: "bg-ink text-bg hover:opacity-90",
  secondary: "border border-line-strong bg-surface text-ink hover:bg-surface-2",
  /** Textmarker-Gelb, nur für die Fokus-Stunde */
  mark: "bg-mark text-mark-ink hover:opacity-85",
  ghost: "text-ink-2 hover:bg-surface-2",
  good: "bg-good text-white dark:text-bg hover:opacity-90",
  bad: "bg-bad text-white dark:text-bg hover:opacity-90",
};

const base =
  "inline-flex items-center justify-center gap-2 rounded-md px-5 h-11 text-sm font-semibold transition [&_svg]:shrink-0 " +
  "active:translate-y-px disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" className={cn(base, variants[variant], className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: React.ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cn(base, variants[variant], className)} {...props} />;
}

export function ProgressRing({
  value,
  size = 120,
  stroke = 10,
  color = "var(--accent)",
  children,
}: {
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          style={{ transition: "stroke-dashoffset 0.9s cubic-bezier(0.2,0.7,0.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export function Bar({ value, color = "var(--accent)", className }: { value: number; color?: string; className?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-line", className)}>
      <div
        className="h-full rounded-full"
        style={{
          width: `${Math.max(0, Math.min(1, value)) * 100}%`,
          background: color,
          transition: "width 0.7s cubic-bezier(0.2,0.7,0.2,1)",
        }}
      />
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-2xl bg-surface-2", className)} />;
}

export function Chip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink-2",
        className,
      )}
    >
      {children}
    </span>
  );
}

type LinkItem = {
  href: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  label: string;
};

/** Schmale Linkleiste für Nebenwege (Nachschlagen, Lesezeichen) unter den großen Kacheln. */
export function LinkRow({ links, color, className }: { links: LinkItem[]; color: string; className?: string }) {
  if (!links.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {links.map(({ href, icon: I, label }) => (
        <Link
          key={href}
          href={href}
          className="inline-flex h-10 items-center gap-2 rounded-md border border-line bg-surface px-4 text-sm font-semibold text-ink-2 transition hover:bg-surface-2"
        >
          <I className="size-4" style={{ color: tint(color) }} /> {label}
        </Link>
      ))}
    </div>
  );
}

/** Ein/Aus-Schalter für Einstellungen. */
export function Switch({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-50",
        checked ? "bg-accent" : "bg-line-strong",
      )}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white shadow transition", checked ? "translate-x-6" : "translate-x-1")} />
    </button>
  );
}
