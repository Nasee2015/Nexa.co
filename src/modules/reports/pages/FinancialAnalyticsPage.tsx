import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { PageHeading, StatusBadge } from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useDelivery } from "@/hooks/use-delivery"
import { useFinance } from "@/hooks/use-finance"
import { useReports } from "@/hooks/use-reports"
import { useToast } from "@/hooks/use-toast"
import {
  formatMoney,
  getFinanceStatusVariant,
} from "@/modules/finance/utils/formatters"
import { computeFinancialAnalytics } from "@/services/reports"
import type { ExportFormat } from "@/types/reports"
import {
  CategoryDonutChart,
  MonthlyCashBarChart,
  RevenueGrowthLineChart,
} from "../components/AnalyticsCharts"
import { ReportFiltersBar } from "../components/ReportFiltersBar"
import { ReportsSubNav } from "../components/ReportsSubNav"
import { useCompanyAnalyticsFilters } from "../hooks/use-company-filters"

export const FinancialAnalyticsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { clients, projects } = useDelivery()
  const { transactions, invoices, expenses, expenseCategories } = useFinance()
  const { runExportJob } = useReports()
  const { success, error: toastError } = useToast()

  const [filters, setFilters] = useCompanyAnalyticsFilters(
    activeCompany.id,
    activeCompany.timezone ?? "UTC",
    "this_year"
  )

  const report = React.useMemo(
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

  const companyClients = React.useMemo(
    () => clients.filter((c) => c.companyId === activeCompany.id),
    [clients, activeCompany.id]
  )
  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )

  const handleExport = (format: ExportFormat) => {
    try {
      const job = runExportJob({
        companyId: activeCompany.id,
        companyName: activeCompany.name,
        scope: "Company",
        reportKey: "financial_pl",
        title: `${activeCompany.name} — Cash Basis Financial Report`,
        format,
        filters,
        headers: ["Month", "Cash Income", "Cash Expenses", "Salary Expenses", "Net Profit"],
        rows: report.monthlyComparison.map((m) => [
          m.month,
          m.income,
          m.expenses,
          m.salaryExpenses,
          m.netProfit,
        ]),
      })
      success("Financial report exported", `Saved ${job.fileName}.`)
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
        title="Financial Analytics & Cash Basis BI"
        description={`Canonical ledger BI for ${activeCompany.name}: Daily & Monthly Income, Expense Categories, Salary Expenses, Growth Trends, and Cash Basis P&L.`}
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Financial Analytics" },
        ]}
      />

      <ReportsSubNav />

      <ReportFiltersBar
        filters={filters}
        onChange={setFilters}
        clients={companyClients}
        projects={companyProjects}
        statusOptions={["Pending Approval", "Approved", "Partially Paid", "Paid"]}
        showClient
        showProject
        showStatus
        onExport={handleExport}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Cash Basis Income & Growth
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {formatMoney(report.kpis.totalCashIncome, activeCompany.currency)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              MoM Revenue Growth:{" "}
              {report.kpis.revenueGrowthPct !== null
                ? `${report.kpis.revenueGrowthPct}%`
                : "Baseline period"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Cash Expenses & Growth
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-700 dark:text-rose-400">
              {formatMoney(report.kpis.totalCashExpenses, activeCompany.currency)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              MoM Expense Growth:{" "}
              {report.kpis.expenseGrowthPct !== null
                ? `${report.kpis.expenseGrowthPct}%`
                : "Baseline period"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Cash Basis P&amp;L & Payroll
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatMoney(report.kpis.netCashProfit, activeCompany.currency)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Salary Expenses:{" "}
              {formatMoney(report.kpis.salaryExpenses, activeCompany.currency)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Non-Cash Receivables & Payables
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-lg font-bold text-sky-700 dark:text-sky-400">
              AR: {formatMoney(report.kpis.outstandingReceivables, activeCompany.currency)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Approved Unpaid Expenses:{" "}
              {formatMoney(
                report.kpis.approvedUnpaidExpenses,
                activeCompany.currency
              )}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <RevenueGrowthLineChart
          data={report.monthlyComparison.map((m) => ({
            label: m.month,
            value: m.income,
          }))}
          currency={activeCompany.currency}
        />
        <MonthlyCashBarChart
          data={report.monthlyComparison}
          currency={activeCompany.currency}
        />
        <CategoryDonutChart
          data={report.expenseByCategory}
          currency={activeCompany.currency}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Daily Income & Client / Project Cash Revenue
            </CardTitle>
            <CardDescription>
              Recognized strictly on posted receipt transactions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-muted-foreground">
                Daily Receipts
              </div>
              {report.dailyIncome.length === 0 ? (
                <p className="text-muted-foreground">No cash receipts in window.</p>
              ) : (
                report.dailyIncome.map((d) => (
                  <div
                    key={d.date}
                    className="flex justify-between rounded border border-border px-3 py-1.5"
                  >
                    <span>{d.date}</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {formatMoney(d.amount, activeCompany.currency)}
                    </span>
                  </div>
                ))
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <div className="font-semibold text-muted-foreground">
                  Client-wise Cash Revenue
                </div>
                {report.clientRevenue.map((c) => (
                  <div
                    key={c.clientName}
                    className="flex justify-between rounded border border-border px-2.5 py-1.5"
                  >
                    <span>{c.clientName}</span>
                    <strong>
                      {formatMoney(c.receivedAmount, activeCompany.currency)}
                    </strong>
                  </div>
                ))}
              </div>
              <div className="space-y-1">
                <div className="font-semibold text-muted-foreground">
                  Project-wise Cash Revenue
                </div>
                {report.projectRevenue.map((p) => (
                  <div
                    key={p.projectName}
                    className="flex justify-between rounded border border-border px-2.5 py-1.5"
                  >
                    <span>{p.projectName}</span>
                    <strong>
                      {formatMoney(p.receivedAmount, activeCompany.currency)}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Outstanding Invoices & Pending Expenses
            </CardTitle>
            <CardDescription>
              Excluded from Cash Basis Profit & Loss until settled
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-muted-foreground">
                Outstanding Invoices ({report.outstandingInvoices.length})
              </div>
              {report.outstandingInvoices.map((inv) => (
                <div
                  key={inv.invoiceId}
                  className="flex items-center justify-between rounded border border-border px-3 py-1.5"
                >
                  <div>
                    <span className="font-medium">{inv.invoiceNumber}</span> ·{" "}
                    {inv.clientName} (Due {inv.dueDate})
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      status={inv.status}
                      variant={getFinanceStatusVariant(inv.status)}
                      label={inv.status}
                    />
                    <strong>
                      {formatMoney(inv.balanceDue, activeCompany.currency)}
                    </strong>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-muted-foreground">
                Pending & Unpaid Expenses ({report.pendingExpenses.length})
              </div>
              {report.pendingExpenses.map((exp) => (
                <div
                  key={exp.expenseId}
                  className="flex items-center justify-between rounded border border-border px-3 py-1.5"
                >
                  <div>
                    <span className="font-medium">{exp.title}</span> ·{" "}
                    {exp.vendorName}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      status={exp.status}
                      variant={getFinanceStatusVariant(exp.status)}
                      label={exp.status}
                    />
                    <strong>
                      {formatMoney(exp.remainingAmount, activeCompany.currency)}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
