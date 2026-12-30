import type { ReactNode } from "react";

import { uiTokens } from "@/lib/ui-tokens";

export function CardGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 md:grid-cols-2">{children}</div>;
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <article className={`${uiTokens.card} min-w-0 space-y-2 ${className}`.trim()}>{children}</article>;
}

export function CardTitle({ children }: { children: ReactNode }) {
  return <h3 className={uiTokens.h3}>{children}</h3>;
}
