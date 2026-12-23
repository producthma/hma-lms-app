import Link from "next/link";
import type { ReactNode } from "react";

import { uiTokens } from "@/lib/ui-tokens";

export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`inline-flex min-h-11 items-center text-sm md:min-h-8 ${uiTokens.link}`}>
      {children}
    </Link>
  );
}
