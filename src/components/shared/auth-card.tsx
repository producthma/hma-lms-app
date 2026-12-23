import type { ReactNode } from "react";

import { uiTokens } from "@/lib/ui-tokens";

export function AuthCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={`${uiTokens.card} space-y-4`}>
      <div className="space-y-1">
        <h1 className={uiTokens.h1}>{title}</h1>
        {description ? <div className="text-sm text-muted-foreground">{description}</div> : null}
      </div>
      {children}
    </section>
  );
}
