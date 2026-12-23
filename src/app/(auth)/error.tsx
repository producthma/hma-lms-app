"use client";

import { RouteError } from "@/components/shared/route-error";

export default function AuthError({ reset }: { error: Error; reset: () => void }) {
  return <RouteError title="Sign in" message="The sign-in page could not be loaded." reset={reset} />;
}
