import * as React from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { cn } from "@/utils";

export type SortDirection = "asc" | "desc";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  cell: (row: T) => React.ReactNode;
  className?: string;
  headerClassName?: string;
}

export interface DataTableProps<T> {
  data: T[];
  columns: DataTableColumn<T>[];
  getRowKey: (row: T, index: number) => string;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

export function DataTable<T>({
  data,
  columns,
  getRowKey,
  isLoading = false,
  errorMessage = null,
  onRetry,
  emptyTitle = "No records to display",
  emptyDescription = "This table currently has no matching entries.",
  className,
}: DataTableProps<T>) {
  const [sortState, setSortState] = React.useState<{
    key: string;
    direction: SortDirection;
  } | null>(null);

  const sortedData = React.useMemo(() => {
    if (!sortState) {
      return data;
    }

    const col = columns.find((column) => column.key === sortState.key);
    if (!col?.sortValue) {
      return data;
    }

    const extractor = col.sortValue;
    return [...data].sort((a, b) => {
      const valueA = extractor(a);
      const valueB = extractor(b);
      if (valueA < valueB) {
        return sortState.direction === "asc" ? -1 : 1;
      }
      if (valueA > valueB) {
        return sortState.direction === "asc" ? 1 : -1;
      }
      return 0;
    });
  }, [columns, data, sortState]);

  const toggleSort = (key: string) => {
    setSortState((prev) => {
      if (!prev || prev.key !== key) {
        return { key, direction: "asc" };
      }
      if (prev.direction === "asc") {
        return { key, direction: "desc" };
      }
      return null;
    });
  };

  if (isLoading) {
    return <LoadingState rows={4} className={className} />;
  }

  if (errorMessage) {
    return <ErrorState title="Unable to load table" description={errorMessage} onRetry={onRetry} className={className} />;
  }

  if (sortedData.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} className={className} />;
  }

  return (
    <div className={cn("overflow-hidden rounded-lg border border-border bg-card shadow-xs", className)}>
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((column) => {
              const isSorted = sortState?.key === column.key;
              return (
                <TableHead key={column.key} className={column.headerClassName}>
                  {column.sortable && column.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(column.key)}
                      className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:underline"
                    >
                      <span>{column.header}</span>
                      {isSorted ? (
                        sortState?.direction === "asc" ? (
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortedData.map((row, rowIndex) => (
            <TableRow key={getRowKey(row, rowIndex)}>
              {columns.map((column) => (
                <TableCell key={column.key} className={column.className}>
                  {column.cell(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
