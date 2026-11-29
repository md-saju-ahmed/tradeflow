import { Skeleton } from "@/components/ui/skeleton";

export function PageSkeleton({
  variant = "list",
}: {
  variant?: "list" | "form" | "detail" | "dashboard";
}) {
  return (
    <section
      role="status"
      aria-label="Loading page"
      aria-busy="true"
      className="space-y-7"
    >
      <span className="sr-only">Loading page, please wait.</span>
      <div aria-hidden="true" className="space-y-7">
        <div className="space-y-3">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-10 w-2/3 max-w-80" />
          <Skeleton className="h-4 w-3/4 max-w-lg" />
        </div>
        {variant === "dashboard" ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="space-y-4 rounded-2xl border bg-card p-6">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-32" />
                <Skeleton className="h-3 w-36" />
              </div>
            ))}
          </div>
        ) : variant === "form" ? (
          <div className="max-w-3xl space-y-6 rounded-2xl border bg-card p-6">
            <div className="grid gap-6 sm:grid-cols-2">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-11 w-full" />
                </div>
              ))}
            </div>
            <Skeleton className="h-11 w-40 rounded-full" />
          </div>
        ) : variant === "detail" ? (
          <div className="grid gap-5 rounded-2xl border bg-card p-6 sm:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="space-y-3">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-5 w-3/4" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 rounded-2xl border bg-card p-6 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        )}
        {variant !== "form" && (
          <div className="space-y-5 rounded-2xl border bg-card p-6">
            <Skeleton className="h-5 w-40" />
            {Array.from({ length: 6 }, (_, i) => (
              <div
                key={i}
                className="grid grid-cols-2 gap-6 border-t pt-5 sm:grid-cols-4"
              >
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="hidden h-4 w-full sm:block" />
                <Skeleton className="hidden h-4 w-3/4 sm:block" />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function ListLoading() {
  return <PageSkeleton />;
}
export function FormLoading() {
  return <PageSkeleton variant="form" />;
}
export function DetailLoading() {
  return <PageSkeleton variant="detail" />;
}
export function DashboardLoading() {
  return <PageSkeleton variant="dashboard" />;
}
