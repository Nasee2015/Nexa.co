import * as React from "react"
import type {
  AnalyticsFilterState,
  ExportFormat,
  ExportJobRecord,
  ReportActivityLogRecord,
} from "@/types/reports"

export interface RunExportJobInput {
  companyId: string | null
  companyName: string
  scope: "Company" | "Platform"
  reportKey: string
  title: string
  format: ExportFormat
  filters: Partial<AnalyticsFilterState>
  headers: string[]
  rows: Array<Array<string | number | null | undefined>>
}

export interface ReportsContextValue {
  exportJobs: ExportJobRecord[]
  activityLogs: ReportActivityLogRecord[]
  runExportJob: (input: RunExportJobInput) => ExportJobRecord
  logReportView: (
    companyId: string | null,
    reportKey: string
  ) => void
}

export const ReportsContext = React.createContext<
  ReportsContextValue | undefined
>(undefined)
ReportsContext.displayName = "ReportsContext"
