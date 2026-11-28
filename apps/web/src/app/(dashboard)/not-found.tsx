import Link from "next/link";

export default function WorkspaceNotFound() {
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p>This resource is unavailable in your current organization.</p>
      <Link href="/dashboard" className="text-primary underline">
        Back to dashboard
      </Link>
    </section>
  );
}
