import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <main
      className="mx-auto flex min-h-svh max-w-md flex-col justify-center gap-6 p-6"
      role="status"
      aria-label="Loading TradeFlow"
      aria-busy="true"
    >
      <span className="sr-only">Loading TradeFlow, please wait.</span>
      <div aria-hidden="true" className="space-y-6">
        <Skeleton className="h-8 w-40" />
        <div className="space-y-5 rounded-2xl border bg-card p-6">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full rounded-full" />
        </div>
      </div>
    </main>
  );
}
