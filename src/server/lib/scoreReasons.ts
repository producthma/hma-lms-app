export const REASON_PREVIEW_LENGTH = 80;

export type ReasonBoxItem = {
  key: string;
  reason: string | null;
};

export function savedReason(reason: string | null | undefined): string | null {
  const trimmed = reason?.trim() ?? "";
  return trimmed ? trimmed : null;
}

export function openReasonBoxes<T extends ReasonBoxItem>(items: T[]): T[] {
  return items.filter((item) => savedReason(item.reason) == null);
}

export function reasonProgress(items: ReasonBoxItem[]): { saved: number; total: number; label: string; complete: boolean } {
  const total = items.length;
  const saved = items.filter((item) => savedReason(item.reason) != null).length;
  return {
    saved,
    total,
    label: `${saved} of ${total} reasons added`,
    complete: total > 0 && saved === total,
  };
}

export function reasonPreview(reason: string, limit = REASON_PREVIEW_LENGTH): { text: string; truncated: boolean } {
  if (reason.length <= limit) {
    return { text: reason, truncated: false };
  }
  return { text: `${reason.slice(0, limit).trimEnd()}…`, truncated: true };
}
