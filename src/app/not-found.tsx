import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-10 sm:py-20">
      <p className="text-sm text-muted">Error 404</p>
      <h1 className="display mt-2 text-3xl sm:text-5xl">This page doesn’t exist</h1>
      <p className="mt-3 max-w-md text-ink-2">The link may be old, or the subject was renamed.</p>
      <Link href="/" className="mt-6 inline-flex h-11 items-center rounded-md bg-ink px-5 text-sm font-semibold text-bg hover:opacity-90">
        Go to your subjects
      </Link>
    </div>
  );
}
