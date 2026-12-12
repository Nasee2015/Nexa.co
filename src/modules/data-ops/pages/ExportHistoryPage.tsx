import * as React from "react"
import { Link, useOutletContext } from "react-router-dom"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/hooks/use-auth"
import { useReports } from "@/hooks/use-reports"
import type { ExportJobRecord } from "@/types/reports"
import { DataOpsSubNav } from "../components/DataOpsSubNav"

export const ExportHistoryPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { hasRole } = useAuth()
  const { exportJobs } = useReports()

  const companyJobs = React.useMemo(
    () =>
      exportJobs.filter(
        (j) =>
          j.companyId === activeCompany.id ||
          (j.companyId === null && hasRole(["Super Admin"]))
      ),
    [exportJobs, activeCompany.id, hasRole]
  )

  const columns: DataTableColumn<ExportJobRecord>[] = [
    {
      id: "file",
      header: "Exported File",
      accessorKey: "fileName",
      sortable: true,
      cell: (r) => (
        <div>
          <div className="font-semibold">{r.fileName}</div>
          <div className="text-xs text-muted-foreground">
            {r.reportKey} · {r.scope}
          </div>
        </div>
      ),
    },
    { id: "format", header: "Format", accessorKey: "format" },
    { id: "rows", header: "Rows", accessorKey: "rowCount", align: "right" },
    { id: "actor", header: "Requested By", accessorKey: "requestedByName" },
    {
      id: "status",
      header: "Status",
      cell: (r) => (
        <StatusBadge status={r.status} variant="success" label={r.status} />
      ),
    },
    {
      id: "date",
      header: "Timestamp",
      cell: (r) => r.createdAt.slice(0, 19).replace("T", " "),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Unified Export History"
        description={`Audited CSV, XLSX, and PDF export jobs for ${activeCompany.name} (reusing canonical export_jobs records).`}
        breadcrumbs={[
          { label: "Export Centre", href: "/data/export" },
          { label: "Export History" },
        ]}
        actions={
          <Button size="sm" asChild>
            <Link to="/data/export">New Export</Link>
          </Button>
        }
      />

      <DataOpsSubNav />

      {companyJobs.length === 0 ? (
        <EmptyState
          title="No exports recorded yet"
          description="Generate an export from Export Centre or any BI analytics view."
        />
      ) : (
        <DataTable
          data={companyJobs}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search export history..."
          paginated
          pageSize={10}
        />
      )}
    </div>
  )
}
