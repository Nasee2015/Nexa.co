import * as React from "react"
import {
  ReportsContext,
  type ReportsContextValue,
  type RunExportJobInput,
} from "@/context/reports-context"
import { useAuth } from "@/hooks/use-auth"
import {
  checkReportExportPermission,
  downloadCsvReport,
  downloadExcelReport,
  downloadPdfReport,
} from "@/services/reports"
import type { ExportJobRecord, ReportActivityLogRecord } from "@/types/reports"

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export const ReportsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user } = useAuth()
  const [exportJobs, setExportJobs] = React.useState<ExportJobRecord[]>([])
  const [activityLogs, setActivityLogs] = React.useState<
    ReportActivityLogRecord[]
  >([])

  const runExportJob = React.useCallback(
    (input: RunExportJobInput): ExportJobRecord => {
      const check = checkReportExportPermission(user, input.reportKey)
      if (!check.allowed) {
        throw new Error(check.reason ?? "Permission denied for report export.")
      }
      if (input.scope === "Platform" && user?.role !== "Super Admin") {
        throw new Error(
          "Platform-level exports are restricted to Super Admins."
        )
      }

      const now = new Date().toISOString()
      const slugBase = `${input.reportKey}-${now.slice(0, 10)}`
      const subtitle = `${input.companyName} · Filters: ${input.filters.startDate ?? "All"} to ${input.filters.endDate ?? "Today"} (${input.filters.timezone ?? "UTC"})`

      let fileName = `${slugBase}.csv`
      if (input.format === "CSV") {
        fileName = downloadCsvReport(slugBase, input.headers, input.rows)
      } else if (input.format === "Excel") {
        fileName = downloadExcelReport(
          slugBase,
          input.title,
          input.headers,
          input.rows
        )
      } else {
        fileName = downloadPdfReport(
          input.title,
          subtitle,
          input.headers,
          input.rows
        )
      }

      const job: ExportJobRecord = {
        id: createId("expjob"),
        companyId: input.companyId,
        scope: input.scope,
        reportKey: input.reportKey,
        format: input.format,
        filters: input.filters,
        rowCount: input.rows.length,
        status: "Completed",
        fileName,
        requestedById: user?.id ?? "usr-001",
        requestedByName: user?.name ?? "System User",
        createdAt: now,
        completedAt: now,
      }

      const log: ReportActivityLogRecord = {
        id: createId("rlog"),
        companyId: input.companyId,
        userId: user?.id ?? "usr-001",
        userName: user?.name ?? "System User",
        action: "EXPORT",
        reportKey: input.reportKey,
        format: input.format,
        exportJobId: job.id,
        createdAt: now,
      }

      setExportJobs((prev) => [job, ...prev])
      setActivityLogs((prev) => [log, ...prev])
      return job
    },
    [user]
  )

  const logReportView = React.useCallback(
    (companyId: string | null, reportKey: string) => {
      const log: ReportActivityLogRecord = {
        id: createId("rlog"),
        companyId,
        userId: user?.id ?? "usr-001",
        userName: user?.name ?? "System User",
        action: "VIEW",
        reportKey,
        format: null,
        exportJobId: null,
        createdAt: new Date().toISOString(),
      }
      setActivityLogs((prev) => [log, ...prev.slice(0, 99)])
    },
    [user]
  )

  const value = React.useMemo<ReportsContextValue>(
    () => ({
      exportJobs,
      activityLogs,
      runExportJob,
      logReportView,
    }),
    [exportJobs, activityLogs, runExportJob, logReportView]
  )

  return (
    <ReportsContext.Provider value={value}>{children}</ReportsContext.Provider>
  )
}
