import Link from "next/link";

/**
 * Marketing / landing page.
 * In a full build this would be a polished homepage;
 * for now it acts as a navigation hub during development.
 */
export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-4xl font-bold tracking-tight">AppointFlow</h1>
      <p className="text-muted-foreground text-center max-w-md">
        Multi-tenant client appointment &amp; tracking portal.
      </p>
      <div className="flex gap-4 flex-wrap justify-center">
        <Link
          href="/login"
          className="rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 transition-opacity"
        >
          Sign In
        </Link>
        <Link
          href="/admin"
          className="rounded-md border border-border px-5 py-2.5 text-sm font-medium hover:bg-secondary transition-colors"
        >
          Super Admin
        </Link>
      </div>
    </main>
  );
}
