import * as React from "react"
import { useOutletContext } from "react-router-dom"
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
import { useFinance } from "@/hooks/use-finance"
import { useHr } from "@/hooks/use-hr"
import { useReports } from "@/hooks/use-reports"
import { useToast } from "@/hooks/use-toast"
import { formatMoney } from "@/modules/finance/utils/formatters"
import { computeHrAnalytics } from "@/services/reports"
import type { ExportFormat, HrAnalyticsReport } from "@/types/reports"
import { ReportFiltersBar } from "../components/ReportFiltersBar"
import { ReportsSubNav } from "../components/ReportsSubNav"
import { useCompanyAnalyticsFilters } from "../hooks/use-company-filters"

export const HrAnalyticsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const { attendanceRecords, leaveRequests } = useHr()
  const { salaryPayments } = useFinance()
  const { runExportJob } = useReports()
  const { success, error: toastError } = useToast()

  const [filters, setFilters] = useCompanyAnalyticsFilters(
    activeCompany.id,
    activeCompany.timezone ?? "UTC",
    "this_year"
  )

  const report = React.useMemo(
    () =>
      computeHrAnalytics({
        companyId: activeCompany.id,
        filters,
        staff,
        attendanceRecords,
        leaveRequests,
        salaryPayments,
      }),
    [
      activeCompany.id,
      filters,
      staff,
      attendanceRecords,
      leaveRequests,
      salaryPayments,
    ]
  )

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id),
    [staff, activeCompany.id]
  )

  const handleExport = (format: ExportFormat) => {
    try {
      const job = runExportJob({
        companyId: activeCompany.id,
        companyName: activeCompany.name,
        scope: "Company",
        reportKey: "hr_attendance_cost",
        title: `${activeCompany.name} — HR Attendance & Labor Cost Analysis`,
        format,
        filters,
        headers: [
          "Employee",
          "Working Hours",
          "Overtime Hours",
          "Paid Salary Cost",
          "Effective Cost / Hour",
        ],
        rows: report.employeeCostAnalysis.map((r) => [
          r.employeeName,
          r.totalWorkingHours,
          r.overtimeHours,
          r.paidSalaryCost,
          r.costPerHour,
        ]),
      })
      success("HR analytics exported", `Saved ${job.fileName}.`)
    } catch (err) {
      toastError(
        "Export blocked",
        err instanceof Error ? err.message : "Permission denied"
      )
    }
  }

  const costCols: DataTableColumn<
    HrAnalyticsReport["employeeCostAnalysis"][number]
  >[] = [
    { id: "emp", header: "Employee", accessorKey: "employeeName", sortable: true },
    { id: "hrs", header: "Working Hours", accessorKey: "totalWorkingHours", align: "right" },
    { id: "ot", header: "Overtime Hours", accessorKey: "overtimeHours", align: "right" },
    {
      id: "sal",
      header: "Paid Salary Cost",
      accessorKey: "paidSalaryCost",
      align: "right",
      cell: (r) => formatMoney(r.paidSalaryCost, activeCompany.currency),
    },
    {
      id: "cph",
      header: "Cost / Hour",
      accessorKey: "costPerHour",
      align: "right",
      cell: (r) => formatMoney(r.costPerHour, activeCompany.currency),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="HR, Attendance & Employee Cost Analytics"
        description={`Daily & monthly attendance, late arrivals, leave/absence summaries, working hours, and paid salary cost per hour for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Reports", href: "/reports" },
          { label: "HR & Cost" },
        ]}
      />

      <ReportsSubNav />

      <ReportFiltersBar
        filters={filters}
        onChange={setFilters}
        staff={companyStaff}
        showEmployee
        onExport={handleExport}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Daily & Monthly Attendance Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-muted-foreground">
                Monthly Breakdown
              </div>
              {report.monthlyAttendance.length === 0 ? (
                <p className="text-muted-foreground">
                  No attendance logs in window.
                </p>
              ) : (
                report.monthlyAttendance.map((m) => (
                  <div
                    key={m.month}
                    className="flex justify-between rounded border border-border px-3 py-1.5"
                  >
                    <span className="font-medium">{m.month}</span>
                    <span>
                      {m.presentDays} present · {m.leaveDays} leave ·{" "}
                      {m.lateCount} late · <strong>{m.totalHours}h</strong>
                    </span>
                  </div>
                ))
              )}
            </div>
            <div className="space-y-1.5 pt-2">
              <div className="font-semibold text-muted-foreground">
                Recent Daily Logs
              </div>
              {report.dailyAttendance.slice(0, 6).map((d) => (
                <div
                  key={d.date}
                  className="flex justify-between rounded border border-border px-3 py-1.5"
                >
                  <span>{d.date}</span>
                  <span>
                    P:{d.present} · H:{d.halfDay} · A:{d.absent} · L:{d.leave} ·
                    Late:{d.lateArrivals}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Late Arrivals, Absence & Leave Report
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {report.lateArrivals.map((la) => {
              const abs = report.absenceAndLeaveSummary.find(
                (x) => x.membershipId === la.membershipId
              )
              return (
                <div
                  key={la.membershipId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-3 py-2"
                >
                  <span className="font-medium">{la.employeeName}</span>
                  <span className="text-muted-foreground">
                    Late: <strong>{la.lateDays}</strong> · Missing Checkouts:{" "}
                    {la.missingCheckouts} · Absent: {abs?.absentDays ?? 0} ·
                    Approved Leave Days: {abs?.approvedLeaveDays ?? 0}
                  </span>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      <DataTable
        data={report.employeeCostAnalysis}
        columns={costCols}
        getRowId={(r) => r.membershipId}
        searchPlaceholder="Search employee working hours & cost..."
        paginated
        pageSize={8}
      />
    </div>
  )
}
