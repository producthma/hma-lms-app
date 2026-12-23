import type { ReactNode } from "react";

import { uiTokens } from "@/lib/ui-tokens";

export function SectionHeading({
  children,
  id,
}: {
  children: ReactNode;
  id?: string;
}) {
  return (
    <h2 id={id} className={uiTokens.h2}>
      {children}
    </h2>
  );
}
