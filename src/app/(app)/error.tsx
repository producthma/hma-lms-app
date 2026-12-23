"use client";

import { RouteError } from "@/components/shared/route-error";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return <RouteError title="Something went wrong" message="This page could not be loaded." reset={reset} />;
}
