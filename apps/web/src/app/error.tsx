"use client";

import { ErrorScreen } from "@/components/error-screen";

export default function ApplicationError({ retry }: { retry: () => void }) {
  return <ErrorScreen retry={retry} />;
}
