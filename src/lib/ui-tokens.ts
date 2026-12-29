/** Shared UI tokens. Pages should use these class strings. */

export const uiTokens = {
  page: "space-y-6",
  h1: "font-heading text-3xl font-semibold tracking-normal text-primary",
  h2: "text-lg font-semibold tracking-normal text-primary",
  h3: "text-base font-medium tracking-normal",
  stat: "font-heading text-3xl font-semibold tabular-nums tracking-normal text-primary",
  radius: "rounded-[18px]",
  cardPadding: "p-5",
  card: "rounded-[18px] border border-border bg-card p-5 text-card-foreground shadow-[0_8px_24px_rgba(3,46,47,0.06)] transition duration-150 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(3,46,47,0.10)] motion-reduce:transition-none motion-reduce:hover:translate-y-0",
  control:
    "h-11 w-full rounded-full border border-input bg-background px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9",
  tableRow: "h-12",
  tableCell: "h-12 px-3 align-middle tabular-nums",
  link: "font-medium text-brand-text underline-offset-4 hover:underline focus-visible:rounded-lg focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
  navLink:
    "rounded-full px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
} as const;

export type ListView = "table" | "cards";

export function parseListView(value: string | null | undefined): ListView | null {
  return value === "table" || value === "cards" ? value : null;
}

export function listViewStorageKey(listId: string): string {
  return `hma.listView.${listId}`;
}

export function readStoredListView(listId: string): ListView | null {
  try {
    return parseListView(window.localStorage.getItem(listViewStorageKey(listId)));
  } catch {
    return null;
  }
}

export function writeStoredListView(listId: string, view: ListView): void {
  try {
    window.localStorage.setItem(listViewStorageKey(listId), view);
  } catch {
    // Private mode and blocked storage should not break the list.
  }
}
