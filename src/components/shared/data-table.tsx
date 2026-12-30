import type { ReactNode } from "react";

import { EmptyState } from "@/components/shared/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { uiTokens } from "@/lib/ui-tokens";

export type DataTableColumn<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
};

export function DataTable<T extends { id: string }>({
  caption,
  columns,
  rows,
  emptyTitle,
  emptyDescription,
  error,
  loading = false,
  compact = false,
}: {
  caption: string;
  columns: DataTableColumn<T>[];
  rows: T[];
  emptyTitle: string;
  emptyDescription?: string;
  error?: string;
  loading?: boolean;
  compact?: boolean;
}) {
  if (loading) {
    return <TableSkeleton columns={columns.length} />;
  }
  if (error) {
    return (
      <p className={`${uiTokens.card} text-sm`} role="alert">
        {error}
      </p>
    );
  }
  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }
  return (
    <div className={`${uiTokens.radius} overflow-x-auto border bg-card shadow-[0_8px_24px_rgba(3,46,47,0.06)]`}>
      <table className={`w-full caption-bottom text-sm tabular-nums ${compact ? "min-w-0" : "min-w-[40rem]"}`}>
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 z-10 bg-tint">
          <tr className="border-b">
            {columns.map((column) => (
              <th key={column.key} scope="col" className={`${uiTokens.tableCell} text-left font-medium`}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className={`${uiTokens.tableRow} border-b last:border-0`}>
              {columns.map((column) => (
                <td key={column.key} className={uiTokens.tableCell}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TableSkeleton({ columns = 4, rows = 5 }: { columns?: number; rows?: number }) {
  return (
    <div className={`${uiTokens.radius} overflow-x-auto border bg-card`} aria-hidden="true">
      <div className="min-w-[40rem] space-y-0">
        <div className="flex h-12 items-center gap-3 border-b px-3">
          {Array.from({ length: columns }, (_, index) => (
            <Skeleton key={`head-${index}`} className="h-4 flex-1" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, rowIndex) => (
          <div key={`row-${rowIndex}`} className="flex h-12 items-center gap-3 border-b px-3 last:border-0">
            {Array.from({ length: columns }, (_, colIndex) => (
              <Skeleton key={`cell-${rowIndex}-${colIndex}`} className="h-4 flex-1" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardGridSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-hidden="true">
      {Array.from({ length: cards }, (_, index) => (
        <div key={index} className={`${uiTokens.card} space-y-3`}>
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      ))}
    </div>
  );
}
