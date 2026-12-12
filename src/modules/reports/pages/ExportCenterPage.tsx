import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAuth } from "@/hooks/use-auth"
import { useReports } from "@/hooks/use-reports"
import type { ExportJobRecord } from "@/types/reports"
import { ReportsSubNav } from "../components/ReportsSubNav"

export const ExportCenterPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { hasRole } = useAuth()
  const { exportJobs, activityLogs } = useReports()

  const visibleJobs = React.useMemo(
    () =>
      exportJobs.filter(
        (j) =>
          j.companyId === activeCompany.id ||
          (j.companyId === null && hasRole(["Super Admin"]))
      ),
    [exportJobs, activeCompany.id, hasRole]
  )

  const visibleLogs = React.useMemo(
    () =>
      activityLogs.filter(
        (l) =>
          l.companyId === activeCompany.id ||
          (l.companyId === null && hasRole(["Super Admin"]))
      ),
    [activityLogs, activeCompany.id, hasRole]
  )

  const columns: DataTableColumn<ExportJobRecord>[] = [
    {
      id: "file",
      header: "Generated File",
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
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Export Jobs & Report Activity Log"
        description={`Audited PDF, Excel, and CSV exports generated under active permissions and company isolation for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Reports", href: "/reports" },
          { label: "Export Jobs" },
        ]}
      />

      <ReportsSubNav />

      {visibleJobs.length === 0 ? (
        <EmptyState
          title="No exports generated in this session yet"
          description="Use the Export Report menu on any Financial, CEO, CRM, Project, Performance, or HR analytics tab to generate an audited PDF, Excel, or CSV file."
        />
      ) : (
        <DataTable
          data={visibleJobs}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search export jobs..."
          paginated
          pageSize={10}
        />
      )}

      {visibleLogs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Report Activity Audit Trail
            </CardTitle>
            <CardDescription>
              Mirrors PostgreSQL `report_activity_logs` records
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {visibleLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-3 py-2"
              >
                <span>
                  <strong>{log.userName}</strong> executed{" "}
                  <strong>{log.action}</strong> on {log.reportKey}
                  {log.format ? ` (${log.format})` : ""}
                </span>
                <span className="text-muted-foreground">
                  {log.createdAt.slice(0, 19).replace("T", " ")}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
