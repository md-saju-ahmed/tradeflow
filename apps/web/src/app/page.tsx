import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold">TradeFlow</h1>
      <p className="mt-2 text-muted-foreground">
        Inventory and operations platform
      </p>
      <nav
        aria-label="Account"
        className="mt-6 flex flex-wrap gap-4 text-primary"
      >
        <Link href="/register">Create an account</Link>
        <Link href="/login">Log in</Link>
      </nav>
    </main>
  );
}
