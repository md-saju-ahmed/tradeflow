"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Download, FileSpreadsheet } from "lucide-react";
import { identityRequest } from "@/lib/identity";
import { purchaseDate } from "@/lib/purchases";

const endpoint = "/api/v1/report-exports";

type ExportJob = {
  id: string;
  status: "processing" | "ready" | "failed" | "expired";
  error: string | null;
  expires_at: string;
};

export function ReportExport({ query }: { query: string }) {
  const requestKey = useRef<string | null>(null);
  const [job, setJob] = useState<ExportJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState("");
  const id = job?.id;
  const status = job?.status;
  const expiresAt = job?.expires_at;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`${endpoint}?${query}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unable to load the latest export.");
        const { export: latest }: { export: ExportJob | null } =
          await response.json();
        if (!controller.signal.aborted) setJob(latest);
      } catch {
        if (!controller.signal.aborted)
          setError("Unable to load the latest export.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [query]);

  useEffect(() => {
    if (!id || status !== "processing") return;
    const controller = new AbortController();
    let timer = window.setTimeout(poll, 1500);
    async function poll() {
      try {
        const response = await fetch(`${endpoint}/${id}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (response.status === 404) {
          setJob((current) =>
            current ? { ...current, status: "expired" } : null,
          );
          setError("");
          return;
        }
        if (response.status === 401 || response.status === 403) {
          setJob(null);
          setError("This export is no longer accessible.");
          return;
        }
        if (!response.ok) throw new Error();
        const latest: ExportJob = await response.json();
        if (controller.signal.aborted) return;
        setJob(latest);
        setError("");
        if (latest.status !== "processing") return;
      } catch {
        if (controller.signal.aborted) return;
        setError("Unable to check export status. Retrying…");
      }
      timer = window.setTimeout(poll, 1500);
    }
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [id, status]);

  useEffect(() => {
    if (status !== "ready" || !expiresAt) return;
    const timer = window.setTimeout(
      () =>
        setJob((current) =>
          current ? { ...current, status: "expired" } : null,
        ),
      Math.max(0, Date.parse(expiresAt) - Date.now()),
    );
    return () => window.clearTimeout(timer);
  }, [status, expiresAt]);

  async function requestExport() {
    requestKey.current ??= crypto.randomUUID();
    setRequesting(true);
    setError("");
    try {
      const result: ExportJob = await identityRequest(
        "/report-exports",
        "POST",
        Object.fromEntries(new URLSearchParams(query)),
        { "Idempotency-Key": requestKey.current },
      );
      setJob(result);
      requestKey.current = null;
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to request an export.",
      );
    } finally {
      setRequesting(false);
    }
  }

  const message =
    status === "processing"
      ? "Preparing CSV export…"
      : status === "ready" && expiresAt
        ? `Ready until ${purchaseDate.format(new Date(expiresAt))} UTC.`
        : status === "failed"
          ? (job?.error ?? "The export failed.")
          : status === "expired"
            ? "The export has expired."
            : "";

  if (loading)
    return (
      <section
        className="report-export transaction-panel space-y-3"
        aria-label="Report export"
      >
        <div
          role="status"
          aria-label="Loading report export"
          aria-busy="true"
          className="space-y-3"
        >
          <span className="sr-only">Loading report export, please wait.</span>
          <Skeleton aria-hidden="true" className="h-11 w-40 rounded-full" />
          <Skeleton aria-hidden="true" className="h-4 w-2/3 max-w-60" />
        </div>
      </section>
    );

  return (
    <section
      className="report-export transaction-panel space-y-3"
      aria-label="Report export"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={requestExport}
          disabled={loading || requesting || status === "processing"}
          className="transaction-button"
        >
          <FileSpreadsheet aria-hidden="true" />
          {requesting ? "Requesting export…" : "Export CSV"}
        </Button>
        {status === "ready" && (
          <a
            href={`${endpoint}/${id}/download`}
            download
            className="transaction-button border bg-white"
          >
            <Download size={16} aria-hidden="true" />
            Download CSV
          </a>
        )}
      </div>
      <p role="status" className="text-sm text-muted-foreground empty:hidden">
        {message}
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
