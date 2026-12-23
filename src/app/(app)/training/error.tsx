"use client";

import { RouteError } from "@/components/shared/route-error";

export default function TrainingError({ reset }: { error: Error; reset: () => void }) {
  return <RouteError title="My Training" message="Could not load training." reset={reset} />;
}
