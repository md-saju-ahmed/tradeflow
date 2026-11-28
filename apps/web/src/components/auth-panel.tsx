import Link from "next/link";
import type { ReactNode } from "react";

export function AuthPanel({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-md content-center gap-6 px-6 py-12">
      <Link
        href="/"
        className="w-fit rounded text-lg font-semibold text-primary outline-offset-4 focus-visible:outline-2"
      >
        TradeFlow
      </Link>
      <section className="min-w-0 space-y-5 rounded-lg border bg-card p-6 sm:p-8">
        <h1 className="text-2xl font-semibold break-words">{title}</h1>
        {children}
      </section>
    </main>
  );
}
