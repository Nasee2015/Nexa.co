import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { ShieldCheck } from "lucide-react"
import { PageHeading } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { usePerformance } from "@/hooks/use-performance"
import { useReports } from "@/hooks/use-reports"
import { useTasks } from "@/hooks/use-tasks"
import { useToast } from "@/hooks/use-toast"
import { formatMoney } from "@/modules/finance/utils/formatters"
import { computeEmployeePerformanceAnalytics } from "@/services/reports"
import type {
  DateRangePreset,
  EmployeePerformanceAnalyticsRow,
  ExportFormat,
} from "@/types/reports"
import { PerformanceBarChart } from "../components/AnalyticsCharts"
import { ReportFiltersBar } from "../components/ReportFiltersBar"
import { ReportsSubNav } from "../components/ReportsSubNav"
import { useCompanyAnalyticsFilters } from "../hooks/use-company-filters"

export const PerformanceAnalyticsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const { projects } = useDelivery()
  const { tasks, assignments, revisions } = useTasks()
  const { pointTransactions, commissionRecords, bonusRecords } = usePerformance()
  const { runExportJob } = useReports()
  const { success, error: toastError } = useToast()

  const [filters, setFilters] = useCompanyAnalyticsFilters(
    activeCompany.id,
    activeCompany.timezone ?? "UTC",
    "this_month"
  )

  const rows = React.useMemo(
    () =>
      computeEmployeePerformanceAnalytics({
        companyId: activeCompany.id,
        filters,
        staff,
        tasks,
        taskAssignments: assignments,
        taskRevisions: revisions,
        pointTransactions,
        commissionRecords,
        bonusRecords,
      }),
    [
      activeCompany.id,
      filters,
      staff,
      tasks,
      assignments,
      revisions,
      pointTransactions,
      commissionRecords,
      bonusRecords,
    ]
  )

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id),
    [staff, activeCompany.id]
  )
  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )

  const switchLeaderboardWindow = (preset: DateRangePreset) => {
    setFilters({ ...filters, preset })
  }

  const handleExport = (format: ExportFormat) => {
    try {
      const job = runExportJob({
        companyId: activeCompany.id,
        companyName: activeCompany.name,
        scope: "Company",
        reportKey: "performance_analytics",
        title: `${activeCompany.name} — Employee Performance & Incentives`,
        format,
        filters,
        headers: [
          "Employee",
          "Tasks Assigned",
          "Completed",
          "Completion %",
          "On-Time %",
          "Revision %",
          "Approved Points",
          "Pending Points",
          "Approved Commission",
          "Approved Bonus",
        ],
        rows: rows.map((r) => [
          r.employeeName,
          r.tasksAssigned,
          r.tasksCompleted,
          r.completionRate,
          r.deadlinePerformance,
          r.revisionRate,
          r.approvedPoints,
          r.pendingPoints,
          r.approvedCommission,
          r.approvedBonus,
        ]),
      })
      success("Performance analytics exported", `Saved ${job.fileName}.`)
    } catch (err) {
      toastError(
        "Export blocked",
        err instanceof Error ? err.message : "Permission denied"
      )
    }
  }

  const columns: DataTableColumn<EmployeePerformanceAnalyticsRow>[] = [
    {
      id: "emp",
      header: "Employee",
      accessorKey: "employeeName",
      sortable: true,
      cell: (r) => (
        <div>
          <div className="font-semibold">{r.employeeName}</div>
          <div className="text-xs text-muted-foreground">{r.role}</div>
        </div>
      ),
    },
    {
      id: "tasks",
      header: "Task Completion",
      cell: (r) => `${r.tasksCompleted}/${r.tasksAssigned} (${r.completionRate}%)`,
    },
    {
      id: "deadline",
      header: "Deadline On-Time",
      accessorKey: "deadlinePerformance",
      align: "right",
      cell: (r) => `${r.deadlinePerformance}%`,
    },
    {
      id: "rev",
      header: "Revision Rate",
      accessorKey: "revisionRate",
      align: "right",
      cell: (r) => `${r.revisionRate}%`,
    },
    {
      id: "points",
      header: "Approved / Pending Pts",
      align: "right",
      cell: (r) => (
        <span className="font-semibold">
          {r.approvedPoints} /{" "}
          <span className="text-muted-foreground">{r.pendingPoints}</span>
        </span>
      ),
    },
    {
      id: "incentives",
      header: "Approved Comm. & Bonus",
      align: "right",
      cell: (r) =>
        formatMoney(
          r.approvedCommission + r.approvedBonus,
          activeCompany.currency
        ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Employee Performance & Points Analytics"
        description={`Approved point leaderboards (Daily / Weekly / Monthly), task completion, deadline & revision metrics, and commissions/bonuses for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Reports", href: "/reports" },
          { label: "Performance" },
        ]}
      />

      <ReportsSubNav />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-4 py-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <ShieldCheck className="h-4 w-4 text-primary" />
          Attendance & working hours are tracked separately and excluded from
          point leaderboard rankings.
        </span>
        <div className="flex gap-1.5">
          {(
            [
              { p: "today", label: "Daily" },
              { p: "this_week", label: "Weekly" },
              { p: "this_month", label: "Monthly" },
            ] as const
          ).map((item) => (
            <button
              key={item.p}
              type="button"
              onClick={() => switchLeaderboardWindow(item.p)}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                filters.preset === item.p
                  ? "bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label} Leaderboard
            </button>
          ))}
        </div>
      </div>

      <ReportFiltersBar
        filters={filters}
        onChange={setFilters}
        staff={companyStaff}
        projects={companyProjects}
        showEmployee
        showProject
        onExport={handleExport}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Total Approved Points
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {rows.reduce((s, r) => s + r.approvedPoints, 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Pending Verification Points
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-amber-600">
            {rows.reduce((s, r) => s + r.pendingPoints, 0)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Approved Commissions + Bonuses
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatMoney(
              rows.reduce(
                (s, r) => s + r.approvedCommission + r.approvedBonus,
                0
              ),
              activeCompany.currency
            )}
          </CardContent>
        </Card>
      </div>

      <PerformanceBarChart
        rows={rows.map((r) => ({
          name: r.employeeName,
          approvedPoints: r.approvedPoints,
          completionRate: r.completionRate,
        }))}
      />

      <DataTable
        data={rows}
        columns={columns}
        getRowId={(r) => r.membershipId}
        searchPlaceholder="Search employee performance..."
        paginated
        pageSize={8}
      />
    </div>
  )
}
