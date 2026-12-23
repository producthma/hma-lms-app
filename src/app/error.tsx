"use client";

import { RouteError } from "@/components/shared/route-error";

export default function RootError({ reset }: { error: Error; reset: () => void }) {
  return <RouteError title="Something went wrong" message="The page could not be loaded." reset={reset} />;
}
