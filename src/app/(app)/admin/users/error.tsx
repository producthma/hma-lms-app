"use client";

import { RouteError } from "@/components/shared/route-error";

export default function UsersError({ reset }: { error: Error; reset: () => void }) {
  return <RouteError title="Users" message="Could not load users." reset={reset} />;
}
