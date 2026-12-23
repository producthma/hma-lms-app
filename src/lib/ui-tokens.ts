/** Shared UI tokens. Pages should use these class strings. */

export const uiTokens = {
  page: "space-y-4",
  h1: "text-2xl font-semibold tracking-normal",
  h2: "text-lg font-semibold tracking-normal",
  h3: "text-base font-medium tracking-normal",
  radius: "rounded-lg",
  cardPadding: "p-4",
  card: "rounded-lg border bg-card p-4 text-card-foreground",
  control:
    "h-11 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-8",
  tableRow: "h-12",
  tableCell: "h-12 px-3 align-middle tabular-nums",
  link: "font-medium text-primary underline-offset-4 hover:underline focus-visible:rounded-lg focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
  navLink:
    "rounded-lg px-2 py-1.5 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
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
