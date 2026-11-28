"use client";

import Link from "next/link";

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold">Unable to load this page</h1>
      <p role="alert">Try again, or return to the dashboard.</p>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          className="min-h-11 rounded-md bg-primary px-4 text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          onClick={reset}
        >
          Try again
        </button>
        <Link href="/dashboard" className="text-primary underline">
          Back to dashboard
        </Link>
      </div>
    </section>
  );
}
