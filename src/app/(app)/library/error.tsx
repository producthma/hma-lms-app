"use client";

import { Button } from "@/components/ui/button";
import { uiTokens } from "@/lib/ui-tokens";

export default function LibraryError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className={uiTokens.page}>
      <h1 className={uiTokens.h1}>Library</h1>
      <p role="alert">Could not load the library.</p>
      <Button type="button" variant="primary" onClick={() => reset()}>
        Try again
      </Button>
    </section>
  );
}
