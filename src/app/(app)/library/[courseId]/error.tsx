"use client";

import { RouteError } from "@/components/shared/route-error";

export default function LibraryCourseError({ reset }: { error: Error; reset: () => void }) {
  return <RouteError title="Course" message="Could not load this course." reset={reset} />;
}
