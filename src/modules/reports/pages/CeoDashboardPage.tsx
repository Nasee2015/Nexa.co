import * as React from "react"
import { Link, useOutletContext } from "react-router-dom"
import {
  Activity,
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  Crown,
  DollarSign,
  Target,
  TrendingUp,
  Users,
} from "lucide-react"
import { PageHeading, StatusBadge } from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAuth } from "@/hooks/use-auth"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { useFinance } from "@/hooks/use-finance"
import { useHr } from "@/hooks/use-hr"
import { usePerformance } from "@/hooks/use-performance"
import { useReports } from "@/hooks/use-reports"
import { useTasks } from "@/hooks/use-tasks"
import { useToast } from "@/hooks/use-toast"
import { formatMoney } from "@/modules/finance/utils/formatters"
import {
  computeCompanyCeoMetrics,
  computeCrmAnalytics,
  computeFinancialAnalytics,
  computeProjectServiceAnalytics,
} from "@/services/reports"
import type { ExportFormat } from "@/types/reports"
import {
  CompletionProgressChart,
  MonthlyCashBarChart,
  PerformanceBarChart,
  PipelineFunnelChart,
} from "../components/AnalyticsCharts"
import { ReportFiltersBar } from "../components/ReportFiltersBar"
import { ReportsSubNav } from "../components/ReportsSubNav"
import { useCompanyAnalyticsFilters } from "../hooks/use-company-filters"

export const CeoDashboardPage: React.FC<{ isRootHome?: boolean }> = ({
  isRootHome = false,
}) => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { hasRole } = useAuth()
  const { staff, leads, sources, pipelines, stages, followups } = useCrm()
  const { clients, projects, services, projectServices } = useDelivery()
  const { tasks, assignments, approvals, revisions } = useTasks()
  const { pointTransactions } = usePerformance()
  const { leaveRequests } = useHr()
  const { transactions, invoices, expenses, expenseCategories } = useFinance()
  const { runExportJob } = useReports()
  const { success, error: toastError } = useToast()

  const [filters, setFilters] = useCompanyAnalyticsFilters(
    activeCompany.id,
    activeCompany.timezone ?? "UTC",
    "this_year"
  )

  const ceo = React.useMemo(
    () =>
      computeCompanyCeoMetrics({
        companyId: activeCompany.id,
        filters,
        staff,
        leads,
        sources,
        clients,
        projects,
        tasks,
        taskAssignments: assignments,
        taskApprovals: approvals,
        pointTransactions,
        transactions,
        invoices,
        expenses,
        leaveRequests,
      }),
    [
      activeCompany.id,
      filters,
      staff,
      leads,
      sources,
      clients,
      projects,
      tasks,
      assignments,
      approvals,
      pointTransactions,
      transactions,
      invoices,
      expenses,
      leaveRequests,
    ]
  )

  const finReport = React.useMemo(
    () =>
      computeFinancialAnalytics({
        companyId: activeCompany.id,
        filters,
        transactions,
        invoices,
        expenses,
        expenseCategories,
        clients,
        projects,
      }),
    [
      activeCompany.id,
      filters,
      transactions,
      invoices,
      expenses,
      expenseCategories,
      clients,
      projects,
    ]
  )

  const crmReport = React.useMemo(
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

  const projReport = React.useMemo(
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

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id),
    [staff, activeCompany.id]
  )
  const companyClients = React.useMemo(
    () => clients.filter((c) => c.companyId === activeCompany.id),
    [clients, activeCompany.id]
  )
  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )
  const companySources = React.useMemo(
    () => sources.filter((s) => s.companyId === activeCompany.id),
    [sources, activeCompany.id]
  )

  const handleExport = (format: ExportFormat) => {
    try {
      const job = runExportJob({
        companyId: activeCompany.id,
        companyName: activeCompany.name,
        scope: "Company",
        reportKey: "ceo_overview",
        title: `${activeCompany.name} — CEO Executive Overview`,
        format,
        filters,
        headers: ["Section", "Metric", "Value"],
        rows: [
          ["Business", "Total Cash Revenue", ceo.business.totalRevenue],
          ["Business", "Total Cash Expenses", ceo.business.totalExpenses],
          ["Business", "Net Profit", ceo.business.netProfit],
          ["Business", "Outstanding Payments", ceo.business.outstandingPayments],
          ["Business", "Active Clients", ceo.business.activeClients],
          ["Business", "Active Projects", ceo.business.activeProjects],
          ["Business", "Total Employees", ceo.business.totalEmployees],
          ["Sales", "Total Leads", ceo.sales.totalLeads],
          ["Sales", "New Leads", ceo.sales.newLeads],
          ["Sales", "Converted Leads", ceo.sales.convertedLeads],
          ["Sales", "Conversion Rate %", ceo.sales.conversionRate],
          ["Sales", "Lost Leads", ceo.sales.lostLeads],
          ["Operations", "Completed Projects", ceo.operations.completedProjects],
          ["Operations", "Delayed Projects", ceo.operations.delayedProjects],
          ["Operations", "Pending Tasks", ceo.operations.pendingTasks],
          ["Operations", "Overdue Tasks", ceo.operations.overdueTasks],
          ["Finance", "Salary Expenses", ceo.finance.salaryExpenses],
        ],
      })
      success("CEO summary exported", `Saved ${job.fileName} to Export Jobs.`)
    } catch (err) {
      toastError(
        "Export blocked",
        err instanceof Error ? err.message : "Permission denied"
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title={isRootHome ? `${activeCompany.name} — Executive Overview` : "Company CEO Dashboard"}
        description={`Real-time aggregated executive metrics for ${activeCompany.name} derived strictly from canonical ledger, CRM, delivery, task, and HR records.`}
        breadcrumbs={
          isRootHome
            ? [{ label: "Dashboard" }]
            : [
                { label: "Reports", href: "/reports" },
                { label: "CEO Dashboard" },
              ]
        }
        badge={
          <StatusBadge
            status="CEO"
            variant="info"
            label={`${activeCompany.code} · ${ceo.timezone}`}
          />
        }
        actions={
          <div className="flex flex-wrap gap-2">
            {hasRole(["Super Admin"]) && (
              <Button size="sm" variant="outline" asChild>
                <Link to="/admin/overview">
                  <Building2 className="mr-1.5 h-3.5 w-3.5" />
                  Super Admin Overview
                </Link>
              </Button>
            )}
            <Button size="sm" asChild>
              <Link to="/reports">Full BI & Exports</Link>
            </Button>
          </div>
        }
      />

      {!isRootHome && <ReportsSubNav />}

      <ReportFiltersBar
        filters={filters}
        onChange={setFilters}
        staff={companyStaff}
        clients={companyClients}
        projects={companyProjects}
        sources={companySources}
        showEmployee
        showClient
        showProject
        showLeadSource
        onExport={handleExport}
      />

      {/* 1. Business Overview */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Crown className="h-4 w-4 text-primary" />
          <span>Business Overview</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">
                Total Cash Revenue
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                {formatMoney(ceo.business.totalRevenue, activeCompany.currency)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Cash receipts in active period
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">
                Total Cash Expenses
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-rose-700 dark:text-rose-400">
                {formatMoney(ceo.business.totalExpenses, activeCompany.currency)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Paid vendor expenses + salaries
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">
                Net Cash Profit
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatMoney(ceo.business.netProfit, activeCompany.currency)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Outstanding receivables:{" "}
                {formatMoney(
                  ceo.business.outstandingPayments,
                  activeCompany.currency
                )}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs text-muted-foreground">
                Clients, Projects & Staff
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-lg font-bold">
                {ceo.business.activeClients} Clients ·{" "}
                {ceo.business.activeProjects} Projects
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {ceo.business.totalEmployees} active employees
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 2. Sales, Operations, Employee & Finance Pillars */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Target className="h-4 w-4 text-primary" />
              Sales Overview
            </CardTitle>
            <CardDescription>
              CRM conversion funnel & source performance
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-center">
              <div className="rounded border border-border p-2">
                <div className="text-lg font-bold">{ceo.sales.totalLeads}</div>
                <div className="text-[11px] text-muted-foreground">Total Leads</div>
              </div>
              <div className="rounded border border-border p-2">
                <div className="text-lg font-bold">{ceo.sales.newLeads}</div>
                <div className="text-[11px] text-muted-foreground">New Leads</div>
              </div>
              <div className="rounded border border-border p-2">
                <div className="text-lg font-bold text-emerald-600">
                  {ceo.sales.convertedLeads}
                </div>
                <div className="text-[11px] text-muted-foreground">Converted</div>
              </div>
              <div className="rounded border border-border p-2">
                <div className="text-lg font-bold">{ceo.sales.conversionRate}%</div>
                <div className="text-[11px] text-muted-foreground">Conv. Rate</div>
              </div>
              <div className="rounded border border-border p-2">
                <div className="text-lg font-bold text-rose-600">
                  {ceo.sales.lostLeads}
                </div>
                <div className="text-[11px] text-muted-foreground">Lost Leads</div>
              </div>
            </div>
            <div className="space-y-1.5 text-xs">
              {ceo.sales.leadSourcePerformance.map((src) => (
                <div
                  key={src.sourceName}
                  className="flex items-center justify-between rounded border border-border px-3 py-1.5"
                >
                  <span className="font-medium">{src.sourceName}</span>
                  <span>
                    {src.convertedLeads}/{src.totalLeads} ({src.conversionRate}%)
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Briefcase className="h-4 w-4 text-primary" />
              Operations Overview
            </CardTitle>
            <CardDescription>
              Delivery schedules, delayed projects, and task backlog
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded border border-border p-3">
              <div className="text-xs text-muted-foreground">Active Projects</div>
              <div className="mt-1 text-xl font-bold">
                {ceo.operations.activeProjects}
              </div>
            </div>
            <div className="rounded border border-border p-3">
              <div className="text-xs text-muted-foreground">Completed Projects</div>
              <div className="mt-1 text-xl font-bold text-emerald-600">
                {ceo.operations.completedProjects}
              </div>
            </div>
            <div className="rounded border border-border p-3">
              <div className="text-xs text-muted-foreground">Delayed Projects</div>
              <div className="mt-1 text-xl font-bold text-rose-600">
                {ceo.operations.delayedProjects}
              </div>
            </div>
            <div className="rounded border border-border p-3">
              <div className="text-xs text-muted-foreground">Pending Tasks</div>
              <div className="mt-1 text-xl font-bold">
                {ceo.operations.pendingTasks}
              </div>
            </div>
            <div className="rounded border border-border p-3">
              <div className="text-xs text-muted-foreground">Overdue Tasks</div>
              <div className="mt-1 text-xl font-bold text-amber-600">
                {ceo.operations.overdueTasks}
              </div>
            </div>
            <div className="rounded border border-border p-3">
              <div className="text-xs text-muted-foreground">Project Completion</div>
              <div className="mt-1 text-xl font-bold">
                {ceo.operations.projectCompletionRate}%
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-primary" />
              Employee Overview & Points Leaderboard
            </CardTitle>
            <CardDescription>
              Approved points only; attendance remains separate
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
              <div className="rounded border border-border p-2.5">
                <div className="text-muted-foreground">Active Staff</div>
                <div className="text-lg font-bold">
                  {ceo.employee.activeEmployees}
                </div>
              </div>
              <div className="rounded border border-border p-2.5">
                <div className="text-muted-foreground">Avg Points</div>
                <div className="text-lg font-bold">
                  {ceo.employee.averagePoints}
                </div>
              </div>
              <div className="rounded border border-border p-2.5">
                <div className="text-muted-foreground">Task Completion</div>
                <div className="text-lg font-bold">
                  {ceo.employee.taskCompletionRate}%
                </div>
              </div>
              <div className="rounded border border-border p-2.5">
                <div className="text-muted-foreground">Pending Approvals</div>
                <div className="text-lg font-bold text-amber-600">
                  {ceo.employee.pendingApprovals}
                </div>
              </div>
            </div>
            <div className="space-y-1.5 text-xs">
              {ceo.employee.topLeaderboard.map((row, idx) => (
                <div
                  key={row.membershipId}
                  className="flex items-center justify-between rounded border border-border px-3 py-1.5"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Award className="h-3.5 w-3.5 text-amber-500" />#{idx + 1}{" "}
                    {row.name}
                  </span>
                  <span>
                    <strong>{row.approvedPoints} pts</strong> ({row.completionRate}%
                    tasks)
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <DollarSign className="h-4 w-4 text-primary" />
              Finance Cash Basis Overview
            </CardTitle>
            <CardDescription>
              Recognizes income on cash receipt & tracks receivables separately
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            <div className="flex justify-between rounded border border-border px-3 py-2">
              <span className="text-muted-foreground">Period Cash Income</span>
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {formatMoney(ceo.finance.monthlyIncome, activeCompany.currency)}
              </span>
            </div>
            <div className="flex justify-between rounded border border-border px-3 py-2">
              <span className="text-muted-foreground">Period Cash Expenses</span>
              <span className="font-semibold text-rose-700 dark:text-rose-400">
                {formatMoney(ceo.finance.monthlyExpenses, activeCompany.currency)}
              </span>
            </div>
            <div className="flex justify-between rounded border border-border px-3 py-2">
              <span className="text-muted-foreground">Cash Basis P&amp;L</span>
              <span className="font-bold">
                {formatMoney(
                  ceo.finance.cashBasisNetProfit,
                  activeCompany.currency
                )}
              </span>
            </div>
            <div className="flex justify-between rounded border border-border px-3 py-2">
              <span className="text-muted-foreground">
                Pending Client Payments (Receivables)
              </span>
              <span className="font-semibold text-sky-700 dark:text-sky-400">
                {formatMoney(
                  ceo.finance.pendingClientPayments,
                  activeCompany.currency
                )}
              </span>
            </div>
            <div className="flex justify-between rounded border border-border px-3 py-2">
              <span className="text-muted-foreground">Salary Expenses Paid</span>
              <span className="font-semibold">
                {formatMoney(ceo.finance.salaryExpenses, activeCompany.currency)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 3. Live Visual Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <MonthlyCashBarChart
          data={finReport.monthlyComparison}
          currency={activeCompany.currency}
        />
        <PipelineFunnelChart stages={crmReport.stageFunnel} />
        <PerformanceBarChart rows={ceo.employee.topLeaderboard} />
        <CompletionProgressChart projects={projReport.projects} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          Zero hardcoded dashboard KPIs — every figure reflects active company
          state in timezone <strong>{ceo.timezone}</strong>.
        </span>
        <span className="inline-flex items-center gap-3">
          <Link to="/reports/crm" className="inline-flex items-center gap-1 hover:text-foreground">
            <TrendingUp className="h-3.5 w-3.5" />
            CRM Analytics
          </Link>
          <Link to="/reports/projects" className="inline-flex items-center gap-1 hover:text-foreground">
            <Activity className="h-3.5 w-3.5" />
            Project Profitability
          </Link>
        </span>
      </div>
    </div>
  )
}
