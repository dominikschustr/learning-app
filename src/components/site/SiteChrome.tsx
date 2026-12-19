import Link from "next/link";
import { APP_NAME } from "@/config";
import type { Catalog } from "@/lib/schema";
import { Logo } from "../Logo";
import { ButtonLink } from "../ui";

/** Kopfleiste der öffentlichen Website (vor der Anmeldung). Die Abschnitte liegen alle auf der Startseite. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg pt-[env(safe-area-inset-top)]">
      <div className="safe-x mx-auto flex h-16 max-w-6xl items-center gap-3">
        <Link href="/" className="flex items-center gap-2">
          <Logo className="size-8" />
          <span className="display text-xl">{APP_NAME}</span>
        </Link>
        <nav aria-label="Website" className="ml-8 hidden gap-7 text-sm font-medium text-ink-2 md:flex">
          <Link href="/#courses" className="hover:text-ink">
            Courses
          </Link>
          <Link href="/#included" className="hover:text-ink">
            What you get
          </Link>
          <Link href="/#pricing" className="hover:text-ink">
            Pricing
          </Link>
          <Link href="/#faq" className="hover:text-ink">
            FAQ
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link href="/login" className="inline-flex h-10 items-center rounded-md px-3 text-sm font-semibold text-ink-2 hover:bg-surface-2">
            Log in
          </Link>
          <ButtonLink href="/start" className="h-10 px-4">
            Try for free
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ schools }: { schools: Catalog }) {
  const names = schools.map((s) => s.fullName ?? s.name);
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names[0];
  return (
    <footer className="border-t border-line">
      <div className="safe-x mx-auto grid max-w-6xl gap-8 py-12 pb-[calc(3rem+env(safe-area-inset-bottom))] sm:grid-cols-[1fr_auto]">
        <div className="max-w-md">
          <p className="flex items-center gap-2">
            <Logo className="size-7" />
            <span className="display text-lg">{APP_NAME}</span>
          </p>
          <p className="mt-3 text-sm text-muted">
            {APP_NAME} is an independent study platform. It is not affiliated with or endorsed by {list}.
          </p>
          <p className="mt-3 text-sm text-muted">© {new Date().getFullYear()} {APP_NAME}</p>
        </div>
        <nav aria-label="Footer" className="grid content-start gap-2 text-sm font-medium text-ink-2">
          <Link href="/#courses" className="hover:text-ink">
            Courses
          </Link>
          <Link href="/#pricing" className="hover:text-ink">
            Pricing
          </Link>
          <Link href="/#faq" className="hover:text-ink">
            FAQ
          </Link>
          <Link href="/login" className="hover:text-ink">
            Log in
          </Link>
        </nav>
      </div>
    </footer>
  );
}
