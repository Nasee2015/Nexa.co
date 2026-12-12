import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { PageHeading, StatusBadge } from "@/components/common"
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
import { useDelivery } from "@/hooks/use-delivery"
import { useFinance } from "@/hooks/use-finance"
import { useReports } from "@/hooks/use-reports"
import { useTasks } from "@/hooks/use-tasks"
import { useToast } from "@/hooks/use-toast"
import { formatMoney } from "@/modules/finance/utils/formatters"
import { computeProjectServiceAnalytics } from "@/services/reports"
import type {
  ExportFormat,
  ProjectServiceAnalyticsRow,
} from "@/types/reports"
import { CompletionProgressChart } from "../components/AnalyticsCharts"
import { ReportFiltersBar } from "../components/ReportFiltersBar"
import { ReportsSubNav } from "../components/ReportsSubNav"
import { useCompanyAnalyticsFilters } from "../hooks/use-company-filters"

export const ProjectServiceAnalyticsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const { clients, projects, services, projectServices } = useDelivery()
  const { tasks, assignments, revisions } = useTasks()
  const { transactions, invoices } = useFinance()
  const { runExportJob } = useReports()
  const { success, error: toastError } = useToast()

  const [filters, setFilters] = useCompanyAnalyticsFilters(
    activeCompany.id,
    activeCompany.timezone ?? "UTC",
    "this_year"
  )

  const report = React.useMemo(
    () =>
      computeProjectServiceAnalytics({
        companyId: activeCompany.id,
        filters,
        clients,
        projects,
        services,
        projectServices,
        tasks,
        taskAssignments: assignments,
        taskRevisions: revisions,
        staff,
        transactions,
        invoices,
      }),
    [
      activeCompany.id,
      filters,
      clients,
      projects,
      services,
      projectServices,
      tasks,
      assignments,
      revisions,
      staff,
      transactions,
      invoices,
    ]
  )

  const companyClients = React.useMemo(
    () => clients.filter((c) => c.companyId === activeCompany.id),
    [clients, activeCompany.id]
  )
  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )
  const companyServices = React.useMemo(
    () => services.filter((s) => s.companyId === activeCompany.id),
    [services, activeCompany.id]
  )

  const handleExport = (format: ExportFormat) => {
    try {
      const job = runExportJob({
        companyId: activeCompany.id,
        companyName: activeCompany.name,
        scope: "Company",
        reportKey: "project_profitability",
        title: `${activeCompany.name} — Project & Service Profitability Report`,
        format,
        filters,
        headers: [
          "Project Code",
          "Project Name",
          "Client",
          "Budget",
          "Cash Revenue",
          "Cash Expenses",
          "Profitability",
          "Completion %",
          "Revision %",
        ],
        rows: report.projects.map((p) => [
          p.projectCode,
          p.projectName,
          p.clientName,
          p.budget,
          p.receivedRevenue,
          p.cashExpenses,
          p.profitability,
          p.completionRate,
          p.revisionRate,
        ]),
      })
      success("Project analytics exported", `Saved ${job.fileName}.`)
    } catch (err) {
      toastError(
        "Export blocked",
        err instanceof Error ? err.message : "Permission denied"
      )
    }
  }

  const columns: DataTableColumn<ProjectServiceAnalyticsRow>[] = [
    {
      id: "proj",
      header: "Project",
      accessorKey: "projectName",
      sortable: true,
      cell: (r) => (
        <div>
          <div className="font-semibold">
            {r.projectCode} — {r.projectName}
          </div>
          <div className="text-xs text-muted-foreground">{r.clientName}</div>
        </div>
      ),
    },
    {
      id: "budget",
      header: "Est. Budget",
      accessorKey: "budget",
      align: "right",
      cell: (r) => formatMoney(r.budget, activeCompany.currency),
    },
    {
      id: "rev",
      header: "Cash Revenue",
      accessorKey: "receivedRevenue",
      align: "right",
      cell: (r) => (
        <span className="text-emerald-700 dark:text-emerald-400">
          {formatMoney(r.receivedRevenue, activeCompany.currency)}
        </span>
      ),
    },
    {
      id: "exp",
      header: "Actual Cost",
      accessorKey: "cashExpenses",
      align: "right",
      cell: (r) => formatMoney(r.cashExpenses, activeCompany.currency),
    },
    {
      id: "profit",
      header: "Net Margin",
      accessorKey: "profitability",
      align: "right",
      cell: (r) => (
        <span className="font-semibold">
          {formatMoney(r.profitability, activeCompany.currency)}
        </span>
      ),
    },
    {
      id: "rate",
      header: "Tasks / Revisions",
      cell: (r) => (
        <span className="text-xs">
          {r.completionRate}% done · {r.revisionRate}% rev
        </span>
      ),
    },
    {
      id: "schedule",
      header: "Schedule",
      cell: (r) => (
        <StatusBadge
          status={r.isDelayed ? "Delayed" : r.status}
          variant={
            r.isDelayed
              ? "destructive"
              : r.status === "Completed"
                ? "success"
                : "info"
          }
          label={r.isDelayed ? "Delayed" : r.status}
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Project & Service Analytics"
        description={`Project profitability, budget vs actual cost, service revenue allocation, task completion & revision rates for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Reports", href: "/reports" },
          { label: "Projects & Services" },
        ]}
      />

      <ReportsSubNav />

      <ReportFiltersBar
        filters={filters}
        onChange={setFilters}
        clients={companyClients}
        projects={companyProjects}
        services={companyServices}
        statusOptions={["Draft", "Planned", "Active", "On Hold", "Completed"]}
        showClient
        showProject
        showService
        showStatus
        onExport={handleExport}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Project Completion Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {report.summary.overallCompletionRate}%
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {report.summary.delayedProjectsCount} delayed project(s)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Task Completion & Revision Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {report.summary.overallTaskCompletionRate}%
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Revision rate: {report.summary.overallRevisionRate}%
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Estimated Project Budgets
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatMoney(
                report.summary.totalEstimatedBudget,
                activeCompany.currency
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Actual Project Cash Cost
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-600">
              {formatMoney(
                report.summary.totalActualProjectExpenses,
                activeCompany.currency
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <DataTable
        data={report.projects}
        columns={columns}
        getRowId={(r) => r.projectId}
        searchPlaceholder="Search projects..."
        paginated
        pageSize={8}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <CompletionProgressChart projects={report.projects} />

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Service-wise Agreed & Realized Cash Revenue
            </CardTitle>
            <CardDescription>
              Proportional attribution prevents double-counting project cash
              receipts
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {report.serviceRevenue.map((svc) => (
              <div
                key={svc.serviceId}
                className="flex items-center justify-between rounded border border-border px-3 py-2"
              >
                <div>
                  <div className="font-medium">{svc.serviceName}</div>
                  <div className="text-muted-foreground">
                    {svc.activeContracts} active service contract(s)
                  </div>
                </div>
                <div className="text-right">
                  <div>
                    Contracted:{" "}
                    <strong>
                      {formatMoney(svc.agreedValue, activeCompany.currency)}
                    </strong>
                  </div>
                  <div className="text-emerald-700 dark:text-emerald-400">
                    Cash Share:{" "}
                    {formatMoney(svc.realizedCashShare, activeCompany.currency)}
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
