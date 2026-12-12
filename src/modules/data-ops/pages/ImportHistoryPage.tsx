import * as React from "react"
import { Link, useOutletContext } from "react-router-dom"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import { useDataOps } from "@/hooks/use-data-ops"
import type { ImportJobRecord } from "@/types/data-ops"
import { DataOpsSubNav } from "../components/DataOpsSubNav"

export const ImportHistoryPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { importJobs } = useDataOps()

  const companyJobs = React.useMemo(
    () => importJobs.filter((j) => j.companyId === activeCompany.id),
    [importJobs, activeCompany.id]
  )

  const columns: DataTableColumn<ImportJobRecord>[] = [
    {
      id: "file",
      header: "File / Module",
      accessorKey: "fileName",
      sortable: true,
      cell: (r) => (
        <div>
          <div className="font-semibold">{r.fileName}</div>
          <div className="text-xs text-muted-foreground">
            {r.entityType} · {r.fileFormat} · By {r.importedByName}
          </div>
        </div>
      ),
    },
    { id: "total", header: "Total", accessorKey: "totalRecords", align: "right" },
    { id: "ok", header: "Succeeded", accessorKey: "successfulRecords", align: "right" },
    { id: "fail", header: "Failed", accessorKey: "failedRecords", align: "right" },
    { id: "dup", header: "Duplicates", accessorKey: "duplicateRecords", align: "right" },
    {
      id: "status",
      header: "Status",
      cell: (r) => (
        <StatusBadge
          status={r.status}
          variant={
            r.status === "Completed"
              ? "success"
              : r.status === "Rolled Back" || r.status === "Failed"
                ? "destructive"
                : "warning"
          }
          label={r.status}
        />
      ),
    },
    {
      id: "date",
      header: "Date",
      cell: (r) => r.createdAt.slice(0, 19).replace("T", " "),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Import History"
        description={`Audit log of CSV and XLSX bulk import batches processed for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Import Centre", href: "/data/import" },
          { label: "Import History" },
        ]}
        actions={
          <Button size="sm" asChild>
            <Link to="/data/import">New Import</Link>
          </Button>
        }
      />

      <DataOpsSubNav />

      {companyJobs.length === 0 ? (
        <EmptyState
          title="No import jobs recorded yet"
          description="Upload and process a CSV or XLSX spreadsheet from Import Centre."
        />
      ) : (
        <DataTable
          data={companyJobs}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search import jobs..."
          paginated
          pageSize={10}
        />
      )}
    </div>
  )
}
