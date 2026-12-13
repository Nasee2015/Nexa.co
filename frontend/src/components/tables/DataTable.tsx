import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Columns3,
  MoreHorizontal,
} from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ErrorState } from "@/components/common/ErrorState";
import { LoadingState } from "@/components/common/LoadingState";
import { Pagination } from "@/components/common/Pagination";
import { SearchInput } from "@/components/common/SearchInput";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn, paginateItems } from "@/utils";

export type SortDirection = "asc" | "desc";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  cell: (row: T) => React.ReactNode;
  className?: string;
  headerClassName?: string;
  hideable?: boolean;
  defaultVisible?: boolean;
}

export interface DataTableRowAction<T> {
  label: string;
  onClick: (row: T) => void;
  disabled?: boolean;
  destructive?: boolean;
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
  searchable?: boolean;
  searchQuery?: string;
  onSearchQueryChange?: (query: string) => void;
  searchPlaceholder?: string;
  getSearchableText?: (row: T) => string;
  selectable?: boolean;
  selectedRowKeys?: string[];
  onSelectedRowKeysChange?: (keys: string[]) => void;
  columnVisibilityToggle?: boolean;
  rowActions?: (row: T) => DataTableRowAction<T>[];
  pageSize?: number;
  toolbarActions?: React.ReactNode;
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
  searchable = false,
  searchQuery: controlledSearchQuery,
  onSearchQueryChange,
  searchPlaceholder = "Search table...",
  getSearchableText,
  selectable = false,
  selectedRowKeys: controlledSelectedKeys,
  onSelectedRowKeysChange,
  columnVisibilityToggle = false,
  rowActions,
  pageSize,
  toolbarActions,
  className,
}: DataTableProps<T>) {
  const [sortState, setSortState] = React.useState<{
    key: string;
    direction: SortDirection;
  } | null>(null);
  const [uncontrolledSearch, setUncontrolledSearch] = React.useState("");
  const [uncontrolledSelectedKeys, setUncontrolledSelectedKeys] = React.useState<string[]>([]);
  const [internalPage, setInternalPage] = React.useState(1);

  const [hiddenColumnKeys, setHiddenColumnKeys] = React.useState<Set<string>>(() => {
    const initialHidden = new Set<string>();
    for (const column of columns) {
      if (column.defaultVisible === false) {
        initialHidden.add(column.key);
      }
    }
    return initialHidden;
  });

  const activeSearchQuery =
    controlledSearchQuery !== undefined ? controlledSearchQuery : uncontrolledSearch;

  const handleSearchChange = (value: string) => {
    if (controlledSearchQuery === undefined) {
      setUncontrolledSearch(value);
    }
    setInternalPage(1);
    onSearchQueryChange?.(value);
  };

  const selectedKeys =
    controlledSelectedKeys !== undefined ? controlledSelectedKeys : uncontrolledSelectedKeys;

  const setSelectedKeys = (nextKeys: string[]) => {
    if (controlledSelectedKeys === undefined) {
      setUncontrolledSelectedKeys(nextKeys);
    }
    onSelectedRowKeysChange?.(nextKeys);
  };

  const visibleColumns = React.useMemo(
    () => columns.filter((col) => !hiddenColumnKeys.has(col.key)),
    [columns, hiddenColumnKeys],
  );

  const searchedData = React.useMemo(() => {
    if (!searchable || !activeSearchQuery.trim() || !getSearchableText) {
      return data;
    }
    const q = activeSearchQuery.trim().toLowerCase();
    return data.filter((row) => getSearchableText(row).toLowerCase().includes(q));
  }, [activeSearchQuery, data, getSearchableText, searchable]);

  const sortedData = React.useMemo(() => {
    if (!sortState) {
      return searchedData;
    }
    const col = columns.find((column) => column.key === sortState.key);
    if (!col?.sortValue) {
      return searchedData;
    }
    const extractor = col.sortValue;
    return [...searchedData].sort((a, b) => {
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
  }, [columns, searchedData, sortState]);

  const paginatedSlice = React.useMemo(() => {
    if (!pageSize) {
      return {
        items: sortedData,
        totalItems: sortedData.length,
        currentPage: 1,
        pageSize: sortedData.length || 1,
      };
    }
    return paginateItems(sortedData, internalPage, pageSize);
  }, [internalPage, pageSize, sortedData]);

  const visibleRowKeys = React.useMemo(
    () => paginatedSlice.items.map((row, idx) => getRowKey(row, idx)),
    [getRowKey, paginatedSlice.items],
  );

  const selectedKeySet = React.useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const allVisibleSelected =
    visibleRowKeys.length > 0 && visibleRowKeys.every((key) => selectedKeySet.has(key));
  const someVisibleSelected =
    !allVisibleSelected && visibleRowKeys.some((key) => selectedKeySet.has(key));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedKeys(selectedKeys.filter((key) => !visibleRowKeys.includes(key)));
      return;
    }
    const merged = new Set([...selectedKeys, ...visibleRowKeys]);
    setSelectedKeys(Array.from(merged));
  };

  const toggleSelectRow = (rowKey: string) => {
    if (selectedKeySet.has(rowKey)) {
      setSelectedKeys(selectedKeys.filter((key) => key !== rowKey));
      return;
    }
    setSelectedKeys([...selectedKeys, rowKey]);
  };

  const toggleColumnVisibility = (key: string) => {
    setHiddenColumnKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else if (visibleColumns.length > 1) {
        next.add(key);
      }
      return next;
    });
  };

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

  const showToolbar = searchable || columnVisibilityToggle || Boolean(toolbarActions);
  const hideableColumns = columns.filter((column) => column.hideable !== false);

  if (isLoading) {
    return <LoadingState rows={4} className={className} />;
  }

  if (errorMessage) {
    return (
      <ErrorState
        title="Unable to load table"
        description={errorMessage}
        onRetry={onRetry}
        className={className}
      />
    );
  }

  return (
    <div className={cn("space-y-3", className)}>
      {showToolbar ? (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            {searchable ? (
              <SearchInput
                value={activeSearchQuery}
                onValueChange={handleSearchChange}
                placeholder={searchPlaceholder}
                containerClassName="max-w-xs"
              />
            ) : null}
            {selectable && selectedKeys.length > 0 ? (
              <span className="text-xs font-medium text-primary">
                {selectedKeys.length} selected
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {toolbarActions}
            {columnVisibilityToggle && hideableColumns.length > 0 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="outline" size="sm" className="gap-1.5">
                    <Columns3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Columns</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {hideableColumns.map((column) => (
                    <DropdownMenuCheckboxItem
                      key={column.key}
                      checked={!hiddenColumnKeys.has(column.key)}
                      onCheckedChange={() => toggleColumnVisibility(column.key)}
                    >
                      {column.header}
                    </DropdownMenuCheckboxItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </div>
      ) : null}

      {paginatedSlice.items.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                {selectable ? (
                  <TableHead className="w-10 px-3">
                    <Checkbox
                      checked={allVisibleSelected}
                      indeterminate={someVisibleSelected}
                      onCheckedChange={toggleSelectAll}
                      aria-label="Select all rows on page"
                    />
                  </TableHead>
                ) : null}
                {visibleColumns.map((column) => {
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
                              <ArrowUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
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
                {rowActions ? (
                  <TableHead className="w-12 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>

            <TableBody>
              {paginatedSlice.items.map((row, rowIndex) => {
                const rowKey = getRowKey(row, rowIndex);
                const isSelected = selectedKeySet.has(rowKey);
                const actions = rowActions ? rowActions(row) : [];

                return (
                  <TableRow
                    key={rowKey}
                    data-state={isSelected ? "selected" : undefined}
                  >
                    {selectable ? (
                      <TableCell className="w-10 px-3">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectRow(rowKey)}
                          aria-label={`Select row ${rowKey}`}
                        />
                      </TableCell>
                    ) : null}
                    {visibleColumns.map((column) => (
                      <TableCell key={column.key} className={column.className}>
                        {column.cell(row)}
                      </TableCell>
                    ))}
                    {rowActions ? (
                      <TableCell className="w-12 text-right">
                        {actions.length > 0 ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                aria-label={`Row actions for ${rowKey}`}
                              >
                                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {actions.map((action) => (
                                <DropdownMenuItem
                                  key={action.label}
                                  disabled={action.disabled}
                                  onSelect={() => action.onClick(row)}
                                  className={
                                    action.destructive
                                      ? "text-destructive focus:text-destructive"
                                      : undefined
                                  }
                                >
                                  {action.label}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {pageSize && sortedData.length > 0 ? (
        <Pagination
          currentPage={paginatedSlice.currentPage}
          totalItems={paginatedSlice.totalItems}
          pageSize={paginatedSlice.pageSize}
          onPageChange={setInternalPage}
        />
      ) : null}
    </div>
  );
}
