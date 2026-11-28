import Link from "next/link";

export function ContactDenied() {
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold">Permission denied</h1>
      <p>Your role does not have access to these contacts.</p>
      <Link href="/dashboard" className="text-primary underline">
        Back to dashboard
      </Link>
    </section>
  );
}
