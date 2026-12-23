import type { ComponentProps } from "react";

import { uiTokens } from "@/lib/ui-tokens";

export function NativeSelect({ className = "", ...props }: ComponentProps<"select">) {
  return <select className={`${uiTokens.control} ${className}`.trim()} {...props} />;
}
