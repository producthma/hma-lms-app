"use client";

import { Button } from "@/components/ui/button";
import { uiTokens } from "@/lib/ui-tokens";

export default function TrainingError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className={uiTokens.page}>
      <h1 className={uiTokens.h1}>My Training</h1>
      <p role="alert">Could not load training.</p>
      <Button type="button" variant="primary" onClick={() => reset()}>
        Try again
      </Button>
    </section>
  );
}
