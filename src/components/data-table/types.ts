import type * as React from "react"
import type { LucideIcon } from "lucide-react"

export type SortDirection = "asc" | "desc"

export interface DataTableSortState {
  columnId: string
  direction: SortDirection
}

export interface DataTableColumn<T> {
  id: string
  header: string
  accessorKey?: keyof T
  accessorFn?: (row: T) => string | number | boolean | null | undefined
  cell?: (row: T) => React.ReactNode
  sortable?: boolean
  align?: "left" | "center" | "right"
  className?: string
  headerClassName?: string
}

export interface DataTableAction<T> {
  label: string
  icon?: LucideIcon
  onClick: (row: T) => void
  variant?: "default" | "destructive"
  disabled?: (row: T) => boolean
  separatorBefore?: boolean
}

export interface DataTableProps<T> {
  data: T[]
  columns: DataTableColumn<T>[]
  getRowId: (row: T) => string

  // Search
  searchable?: boolean
  searchValue?: string
  onSearchChange?: (value: string) => void
  searchPlaceholder?: string

  // Filters / Toolbar slot
  toolbarFilters?: React.ReactNode
  toolbarActions?: React.ReactNode

  // Sorting
  defaultSort?: DataTableSortState | null
  sortState?: DataTableSortState | null
  onSortChange?: (sort: DataTableSortState | null) => void

  // Pagination
  paginated?: boolean
  pageSize?: number
  pageSizeOptions?: number[]

  // Row selection
  selectable?: boolean
  selectedRowIds?: string[]
  onSelectionChange?: (selectedIds: string[]) => void
  bulkActions?: (selectedRows: T[], clearSelection: () => void) => React.ReactNode

  // Row actions & click
  actions?: DataTableAction<T>[]
  onRowClick?: (row: T) => void

  // States
  isLoading?: boolean
  error?: string | null
  onRetry?: () => void
  emptyTitle?: string
  emptyDescription?: string
  emptyActionLabel?: string
  onEmptyAction?: () => void
  className?: string
}
