"use client";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { uiTokens } from "@/lib/ui-tokens";

export function RouteError({
  title,
  message,
  reset,
}: {
  title: string;
  message: string;
  reset: () => void;
}) {
  return (
    <section className={uiTokens.page}>
      <h1 className={uiTokens.h1}>{title}</h1>
      <EmptyState
        role="alert"
        title="Could not load this page"
        description={message}
        action={
          <Button type="button" variant="primary" onClick={() => reset()}>
            Try again
          </Button>
        }
      />
    </section>
  );
}
