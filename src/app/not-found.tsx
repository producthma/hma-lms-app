import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { uiTokens } from "@/lib/ui-tokens";

export default function NotFound() {
  return (
    <section className={`${uiTokens.page} mx-auto max-w-lg p-6`}>
      <h1 className={uiTokens.h1}>Page not found</h1>
      <EmptyState
        title="This page is not available"
        description="The link may be out of date, or you may not have access."
        action={
          <Button variant="primary" nativeButton={false} render={<Link href="/dashboard" />}>
            Go to dashboard
          </Button>
        }
      />
    </section>
  );
}
