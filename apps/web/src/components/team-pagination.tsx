import Link from "next/link";

export function teamPage(value: string | string[] | undefined): number {
  const page = typeof value === "string" ? Number(value) : 1;
  return Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1;
}

export function TeamPagination({
  path,
  page,
  hasMore,
}: {
  path: string;
  page: number;
  hasMore: boolean;
}) {
  if (page === 1 && !hasMore) return null;
  return (
    <nav aria-label="Pagination" className="flex items-center gap-4 text-sm">
      {page > 1 && (
        <Link
          className="text-primary underline"
          href={`${path}?page=${page - 1}`}
        >
          Previous page
        </Link>
      )}
      <span>Page {page}</span>
      {hasMore && (
        <Link
          className="text-primary underline"
          href={`${path}?page=${page + 1}`}
        >
          Next page
        </Link>
      )}
    </nav>
  );
}
