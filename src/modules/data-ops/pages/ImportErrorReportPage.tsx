import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Check, GitMerge, X } from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useDataOps } from "@/hooks/use-data-ops"
import { useToast } from "@/hooks/use-toast"
import type { ImportErrorRecord } from "@/types/data-ops"
import { DataOpsSubNav } from "../components/DataOpsSubNav"

export const ImportErrorReportPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { importErrors, resolveImportError } = useDataOps()
  const { success } = useToast()

  const companyErrors = React.useMemo(
    () => importErrors.filter((e) => e.companyId === activeCompany.id),
    [importErrors, activeCompany.id]
  )

  const columns: DataTableColumn<ImportErrorRecord>[] = [
    {
      id: "row",
      header: "Row #",
      accessorKey: "rowNumber",
      align: "right",
    },
    {
      id: "type",
      header: "Error / Duplicate",
      cell: (r) => (
        <div>
          <StatusBadge
            status={r.errorType}
            variant={r.errorType === "Duplicate" ? "warning" : "destructive"}
            label={r.errorType}
          />
          <p className="mt-1 text-xs text-muted-foreground">{r.errorMessage}</p>
        </div>
      ),
    },
    {
      id: "raw",
      header: "Raw Spreadsheet Data",
      cell: (r) => (
        <code className="block max-w-md truncate text-[11px] text-muted-foreground">
          {JSON.stringify(r.rawRow)}
        </code>
      ),
    },
    {
      id: "resolution",
      header: "Resolution",
      cell: (r) => (
        <StatusBadge
          status={r.resolutionStatus}
          variant={r.resolutionStatus === "Unresolved" ? "warning" : "success"}
          label={r.resolutionStatus}
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Import Error & Duplicate Review Report"
        description={`Every invalid or potential duplicate row is preserved for safe inspection and manual resolution in ${activeCompany.name} — never silently dropped.`}
        breadcrumbs={[
          { label: "Import Centre", href: "/data/import" },
          { label: "Error Report" },
        ]}
      />

      <DataOpsSubNav />

      {companyErrors.length === 0 ? (
        <EmptyState
          title="No unresolved import errors"
          description="Validation errors and possible duplicates captured during CSV/XLSX imports appear here."
        />
      ) : (
        <DataTable
          data={companyErrors}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search error message or row..."
          paginated
          pageSize={10}
          actions={[
            {
              label: "Mark Skipped",
              icon: X,
              onClick: (row) => {
                resolveImportError(activeCompany.id, row.id, "Skipped")
                success("Row marked skipped")
              },
            },
            {
              label: "Safe Merge Reviewed",
              icon: GitMerge,
              disabled: (row) => row.errorType !== "Duplicate",
              onClick: (row) => {
                resolveImportError(activeCompany.id, row.id, "Merged")
                success("Duplicate marked safely merged")
              },
            },
            {
              label: "Mark Imported Separately",
              icon: Check,
              disabled: (row) => row.errorType !== "Duplicate",
              onClick: (row) => {
                resolveImportError(activeCompany.id, row.id, "Imported")
                success("Row approved as separate record")
              },
            },
          ]}
        />
      )}
    </div>
  )
}
