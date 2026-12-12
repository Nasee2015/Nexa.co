import * as React from "react"
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  MoreHorizontal,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select } from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  EmptyState,
  ErrorState,
  SearchBar,
  TableSkeleton,
} from "@/components/common"
import { cn } from "@/lib/utils"
import type {
  DataTableColumn,
  DataTableProps,
  DataTableSortState,
} from "./types"

function getSortValue<T>(row: T, column: DataTableColumn<T>): string | number {
  if (column.accessorFn) {
    const val = column.accessorFn(row)
    return val === null || val === undefined ? "" : typeof val === "boolean" ? Number(val) : val
  }
  if (column.accessorKey) {
    const val = row[column.accessorKey]
    if (typeof val === "number") return val
    if (typeof val === "boolean") return Number(val)
    if (val === null || val === undefined) return ""
    return String(val)
  }
  return ""
}

export function DataTable<T>({
  data,
  columns,
  getRowId,
  searchable = true,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search records...",
  toolbarFilters,
  toolbarActions,
  defaultSort = null,
  sortState,
  onSortChange,
  paginated = true,
  pageSize: initialPageSize = 8,
  pageSizeOptions = [5, 8, 10, 20],
  selectable = false,
  selectedRowIds,
  onSelectionChange,
  bulkActions,
  actions,
  onRowClick,
  isLoading = false,
  error = null,
  onRetry,
  emptyTitle = "No records found",
  emptyDescription = "Try adjusting your search query or active filters.",
  emptyActionLabel,
  onEmptyAction,
  className,
}: DataTableProps<T>) {
  // Search state (controlled or uncontrolled)
  const [internalSearch, setInternalSearch] = React.useState("")
  const isSearchControlled = searchValue !== undefined
  const activeSearch = isSearchControlled ? searchValue : internalSearch

  const handleSearchChange = (next: string) => {
    if (!isSearchControlled) {
      setInternalSearch(next)
    }
    onSearchChange?.(next)
    setCurrentPage(1)
  }

  // Sort state (controlled or uncontrolled)
  const [internalSort, setInternalSort] = React.useState<DataTableSortState | null>(
    defaultSort
  )
  const isSortControlled = sortState !== undefined
  const activeSort = isSortControlled ? sortState : internalSort

  const handleToggleSort = (column: DataTableColumn<T>) => {
    if (!column.sortable) return
    let nextSort: DataTableSortState | null = null
    if (!activeSort || activeSort.columnId !== column.id) {
      nextSort = { columnId: column.id, direction: "asc" }
    } else if (activeSort.direction === "asc") {
      nextSort = { columnId: column.id, direction: "desc" }
    } else {
      nextSort = null
    }

    if (!isSortControlled) {
      setInternalSort(nextSort)
    }
    onSortChange?.(nextSort)
    setCurrentPage(1)
  }

  // Selection state (controlled or uncontrolled)
  const [internalSelectedIds, setInternalSelectedIds] = React.useState<string[]>([])
  const isSelectionControlled = selectedRowIds !== undefined
  const activeSelectedIds = isSelectionControlled
    ? selectedRowIds
    : internalSelectedIds

  const updateSelection = (nextIds: string[]) => {
    if (!isSelectionControlled) {
      setInternalSelectedIds(nextIds)
    }
    onSelectionChange?.(nextIds)
  }

  // Pagination state
  const [currentPage, setCurrentPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(initialPageSize)

  // Local search filtering (when search is uncontrolled)
  const searchedData = React.useMemo(() => {
    if (isSearchControlled || !activeSearch.trim()) return data
    const q = activeSearch.toLowerCase().trim()
    return data.filter((row) =>
      columns.some((col) => {
        const val = getSortValue(row, col)
        return String(val).toLowerCase().includes(q)
      })
    )
  }, [data, columns, activeSearch, isSearchControlled])

  // Sorting
  const sortedData = React.useMemo(() => {
    if (!activeSort) return searchedData
    const targetCol = columns.find((c) => c.id === activeSort.columnId)
    if (!targetCol) return searchedData

    const copy = [...searchedData]
    copy.sort((a, b) => {
      const valA = getSortValue(a, targetCol)
      const valB = getSortValue(b, targetCol)

      if (typeof valA === "number" && typeof valB === "number") {
        return activeSort.direction === "asc" ? valA - valB : valB - valA
      }
      const comparison = String(valA).localeCompare(String(valB), undefined, {
        numeric: true,
        sensitivity: "base",
      })
      return activeSort.direction === "asc" ? comparison : -comparison
    })
    return copy
  }, [searchedData, activeSort, columns])

  // Pagination slice
  const totalItems = sortedData.length
  const totalPages = paginated ? Math.max(1, Math.ceil(totalItems / pageSize)) : 1
  const safePage = Math.min(currentPage, totalPages)

  React.useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages)
    }
  }, [currentPage, totalPages])

  const visibleRows = React.useMemo(() => {
    if (!paginated) return sortedData
    const start = (safePage - 1) * pageSize
    return sortedData.slice(start, start + pageSize)
  }, [sortedData, paginated, safePage, pageSize])

  // Selection helpers for visible rows
  const visibleRowIds = React.useMemo(
    () => visibleRows.map((row) => getRowId(row)),
    [visibleRows, getRowId]
  )

  const selectedOnPageCount = visibleRowIds.filter((id) =>
    activeSelectedIds.includes(id)
  ).length
  const isAllPageSelected =
    visibleRowIds.length > 0 && selectedOnPageCount === visibleRowIds.length
  const isSomePageSelected =
    selectedOnPageCount > 0 && selectedOnPageCount < visibleRowIds.length

  const toggleSelectAllOnPage = (checked: boolean) => {
    if (checked) {
      const merged = Array.from(new Set([...activeSelectedIds, ...visibleRowIds]))
      updateSelection(merged)
    } else {
      updateSelection(
        activeSelectedIds.filter((id) => !visibleRowIds.includes(id))
      )
    }
  }

  const toggleRowSelection = (rowId: string, checked: boolean) => {
    if (checked) {
      updateSelection([...activeSelectedIds, rowId])
    } else {
      updateSelection(activeSelectedIds.filter((id) => id !== rowId))
    }
  }

  const selectedRows = React.useMemo(
    () => data.filter((row) => activeSelectedIds.includes(getRowId(row))),
    [data, activeSelectedIds, getRowId]
  )

  const startItem = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1
  const endItem = Math.min(safePage * pageSize, totalItems)
  const hasToolbar = searchable || Boolean(toolbarFilters) || Boolean(toolbarActions)

  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card text-card-foreground shadow-xs overflow-hidden",
        className
      )}
    >
      {/* Toolbar */}
      {hasToolbar && (
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            {searchable && (
              <SearchBar
                value={activeSearch}
                onValueChange={handleSearchChange}
                placeholder={searchPlaceholder}
                containerClassName="w-full sm:w-64"
              />
            )}
            {toolbarFilters}
          </div>

          {toolbarActions && (
            <div className="flex flex-wrap items-center gap-2">
              {toolbarActions}
            </div>
          )}
        </div>
      )}

      {/* Bulk selection bar */}
      {selectable && activeSelectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-primary/5 px-4 py-2 text-xs">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <span>
              {activeSelectedIds.length}{" "}
              {activeSelectedIds.length === 1 ? "row" : "rows"} selected
            </span>
            <button
              type="button"
              onClick={() => updateSelection([])}
              className="text-primary hover:underline cursor-pointer"
            >
              Clear selection
            </button>
          </div>
          {bulkActions && (
            <div className="flex items-center gap-2">
              {bulkActions(selectedRows, () => updateSelection([]))}
            </div>
          )}
        </div>
      )}

      {/* Content Area: Loading / Error / Empty / Table */}
      {isLoading ? (
        <TableSkeleton
          rows={Math.min(pageSize, 6)}
          columns={columns.length + (selectable ? 1 : 0) + (actions ? 1 : 0)}
        />
      ) : error ? (
        <div className="p-6">
          <ErrorState message={error} onRetry={onRetry} />
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="p-6">
          <EmptyState
            title={emptyTitle}
            description={emptyDescription}
            actionLabel={emptyActionLabel}
            onAction={onEmptyAction}
          />
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {selectable && (
                <TableHead className="w-10">
                  <Checkbox
                    checked={isAllPageSelected}
                    indeterminate={isSomePageSelected}
                    onCheckedChange={toggleSelectAllOnPage}
                    aria-label="Select all rows on current page"
                  />
                </TableHead>
              )}

              {columns.map((col) => {
                const isSorted = activeSort?.columnId === col.id
                const alignClass =
                  col.align === "right"
                    ? "text-right"
                    : col.align === "center"
                    ? "text-center"
                    : "text-left"

                return (
                  <TableHead
                    key={col.id}
                    className={cn(alignClass, col.headerClassName)}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => handleToggleSort(col)}
                        className={cn(
                          "inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider hover:text-foreground transition-colors cursor-pointer",
                          isSorted && "text-foreground"
                        )}
                      >
                        <span>{col.header}</span>
                        {isSorted ? (
                          activeSort.direction === "asc" ? (
                            <ArrowUp className="h-3.5 w-3.5 text-primary" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 text-primary" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </TableHead>
                )
              })}

              {actions && actions.length > 0 && (
                <TableHead className="w-14 text-right">Actions</TableHead>
              )}
            </TableRow>
          </TableHeader>

          <TableBody>
            {visibleRows.map((row) => {
              const rowId = getRowId(row)
              const isSelected = activeSelectedIds.includes(rowId)

              return (
                <TableRow
                  key={rowId}
                  data-state={isSelected ? "selected" : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={cn(onRowClick && "cursor-pointer")}
                >
                  {selectable && (
                    <TableCell
                      onClick={(e) => e.stopPropagation()}
                      className="w-10"
                    >
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={(checked) =>
                          toggleRowSelection(rowId, checked)
                        }
                        aria-label={`Select row ${rowId}`}
                      />
                    </TableCell>
                  )}

                  {columns.map((col) => {
                    const alignClass =
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                        ? "text-center"
                        : "text-left"

                    let content: React.ReactNode = null
                    if (col.cell) {
                      content = col.cell(row)
                    } else if (col.accessorFn) {
                      content = col.accessorFn(row)
                    } else if (col.accessorKey) {
                      const raw = row[col.accessorKey]
                      content =
                        raw === null || raw === undefined ? "—" : String(raw)
                    }

                    return (
                      <TableCell
                        key={col.id}
                        className={cn(alignClass, col.className)}
                      >
                        {content}
                      </TableCell>
                    )
                  })}

                  {actions && actions.length > 0 && (
                    <TableCell
                      className="text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            aria-label="Open row actions"
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          {actions.map((action, idx) => {
                            const ActionIcon = action.icon
                            const isDisabled = action.disabled?.(row) ?? false
                            return (
                              <React.Fragment key={`${action.label}-${idx}`}>
                                {action.separatorBefore && (
                                  <DropdownMenuSeparator />
                                )}
                                <DropdownMenuItem
                                  disabled={isDisabled}
                                  onClick={() => action.onClick(row)}
                                  className={cn(
                                    action.variant === "destructive" &&
                                      "text-destructive focus:text-destructive"
                                  )}
                                >
                                  {ActionIcon && (
                                    <ActionIcon className="h-3.5 w-3.5" />
                                  )}
                                  <span>{action.label}</span>
                                </DropdownMenuItem>
                              </React.Fragment>
                            )
                          })}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  )}
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}

      {/* Pagination Footer */}
      {paginated && !isLoading && !error && totalItems > 0 && (
        <div className="flex flex-col gap-3 border-t border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Showing <strong className="text-foreground">{startItem}</strong>–
              <strong className="text-foreground">{endItem}</strong> of{" "}
              <strong className="text-foreground">{totalItems}</strong> results
            </span>
            <div className="flex items-center gap-1.5">
              <span>Rows:</span>
              <div className="w-20">
                <Select
                  aria-label="Rows per page"
                  value={String(pageSize)}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value))
                    setCurrentPage(1)
                  }}
                  className="h-7 text-xs py-0"
                  options={pageSizeOptions.map((size) => ({
                    label: String(size),
                    value: String(size),
                  }))}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="mr-2">
              Page <strong className="text-foreground">{safePage}</strong> of{" "}
              <strong className="text-foreground">{totalPages}</strong>
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(1)}
              aria-label="First page"
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-7 w-7"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(totalPages)}
              aria-label="Last page"
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
