import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { PageHeading } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useCrm } from "@/hooks/use-crm"
import { useReports } from "@/hooks/use-reports"
import { useToast } from "@/hooks/use-toast"
import { computeCrmAnalytics } from "@/services/reports"
import type { ExportFormat } from "@/types/reports"
import { PipelineFunnelChart } from "../components/AnalyticsCharts"
import { ReportFiltersBar } from "../components/ReportFiltersBar"
import { ReportsSubNav } from "../components/ReportsSubNav"
import { useCompanyAnalyticsFilters } from "../hooks/use-company-filters"

export const CrmAnalyticsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff, leads, sources, pipelines, stages, followups } = useCrm()
  const { runExportJob } = useReports()
  const { success, error: toastError } = useToast()

  const [filters, setFilters] = useCompanyAnalyticsFilters(
    activeCompany.id,
    activeCompany.timezone ?? "UTC",
    "this_year"
  )

  const report = React.useMemo(
    () =>
      computeCrmAnalytics({
        companyId: activeCompany.id,
        filters,
        staff,
        leads,
        sources,
        pipelines,
        stages,
        followups,
      }),
    [
      activeCompany.id,
      filters,
      staff,
      leads,
      sources,
      pipelines,
      stages,
      followups,
    ]
  )

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id),
    [staff, activeCompany.id]
  )
  const companySources = React.useMemo(
    () => sources.filter((s) => s.companyId === activeCompany.id),
    [sources, activeCompany.id]
  )
  const companyPipelines = React.useMemo(
    () => pipelines.filter((p) => p.companyId === activeCompany.id),
    [pipelines, activeCompany.id]
  )

  const handleExport = (format: ExportFormat) => {
    try {
      const job = runExportJob({
        companyId: activeCompany.id,
        companyName: activeCompany.name,
        scope: "Company",
        reportKey: "crm_analytics",
        title: `${activeCompany.name} — CRM Conversion & Funnel Report`,
        format,
        filters,
        headers: ["Source", "Leads", "Converted", "Lost", "Conversion Rate %"],
        rows: report.leadSourceAnalysis.map((s) => [
          s.sourceName,
          s.leadsCount,
          s.convertedCount,
          s.lostCount,
          s.conversionRate,
        ]),
      })
      success("CRM analytics exported", `Saved ${job.fileName}.`)
    } catch (err) {
      toastError(
        "Export blocked",
        err instanceof Error ? err.message : "Permission denied"
      )
    }
  }

  const empColumns: DataTableColumn<
    (typeof report.employeeConversion)[number]
  >[] = [
    { id: "emp", header: "Sales Owner", accessorKey: "employeeName", sortable: true },
    { id: "assigned", header: "Assigned Leads", accessorKey: "assignedLeads", align: "right" },
    { id: "conv", header: "Converted", accessorKey: "convertedLeads", align: "right" },
    {
      id: "rate",
      header: "Conversion Rate",
      accessorKey: "conversionRate",
      align: "right",
      cell: (r) => <span className="font-semibold">{r.conversionRate}%</span>,
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="CRM & Conversion Analytics"
        description={`Lead source attribution, pipeline stage funnel, staff conversion rates, missed follow-ups, and lost lead reasons for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Reports", href: "/reports" },
          { label: "CRM Analytics" },
        ]}
      />

      <ReportsSubNav />

      <ReportFiltersBar
        filters={filters}
        onChange={setFilters}
        staff={companyStaff}
        sources={companySources}
        pipelines={companyPipelines}
        statusOptions={["Open", "Won", "Lost", "Converted", "Archived"]}
        showEmployee
        showLeadSource
        showPipeline
        showStatus
        onExport={handleExport}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Follow-up Efficiency
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {report.followupEfficiency.efficiencyRate}%
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {report.followupEfficiency.completedFollowups} completed /{" "}
              {report.followupEfficiency.totalFollowups} total follow-ups
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Missed Follow-ups
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-600">
              {report.followupEfficiency.missedFollowups}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {report.followupEfficiency.scheduledFollowups} upcoming scheduled
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Active Pipelines
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {report.pipelinePerformance.length}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {report.stageFunnel.length} configured pipeline stages
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Monthly Conversions Tracked
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-600">
              {report.monthlyConversions.reduce(
                (s, m) => s + m.convertedCount,
                0
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Across {report.monthlyConversions.length} active month(s)
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <PipelineFunnelChart stages={report.stageFunnel} />

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Lead Source & Lost Lead Analysis
            </CardTitle>
            <CardDescription>
              Conversion yield by acquisition channel and loss patterns
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="space-y-1.5">
              {report.leadSourceAnalysis.map((s) => (
                <div
                  key={s.sourceName}
                  className="flex items-center justify-between rounded border border-border px-3 py-1.5"
                >
                  <span className="font-medium">{s.sourceName}</span>
                  <span>
                    {s.leadsCount} leads · {s.convertedCount} won ·{" "}
                    <strong>{s.conversionRate}%</strong>
                  </span>
                </div>
              ))}
            </div>
            <div className="space-y-1.5 pt-2">
              <div className="font-semibold text-muted-foreground">
                Lost Lead Reasons
              </div>
              {report.lostReasons.length === 0 ? (
                <p className="text-muted-foreground">
                  No lost leads in active filter window.
                </p>
              ) : (
                report.lostReasons.map((lr) => (
                  <div
                    key={lr.reason}
                    className="flex items-center justify-between rounded border border-border px-3 py-1.5"
                  >
                    <span>{lr.reason}</span>
                    <span className="font-semibold text-rose-600">
                      {lr.count}
                    </span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <DataTable
        data={report.employeeConversion}
        columns={empColumns}
        getRowId={(r) => r.membershipId}
        searchPlaceholder="Filter staff conversion..."
        paginated
        pageSize={8}
      />
    </div>
  )
}
