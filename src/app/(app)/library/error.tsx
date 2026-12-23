"use client";

import { RouteError } from "@/components/shared/route-error";

export default function LibraryError({ reset }: { error: Error; reset: () => void }) {
  return <RouteError title="Library" message="Could not load the library." reset={reset} />;
}
