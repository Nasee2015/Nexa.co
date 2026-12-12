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
import { computeCashBasisReport } from "@/services/finance"
import { FinanceSubNav } from "../components/FinanceSubNav"
import { formatMoney, getFinanceStatusVariant } from "../utils/formatters"

export const FinanceReportsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { clients, projects } = useDelivery()
  const { transactions, invoices, expenses, expenseCategories } = useFinance()

  const report = React.useMemo(
    () =>
      computeCashBasisReport({
        companyId: activeCompany.id,
        transactions,
        invoices,
        expenses,
        expenseCategories,
        clients,
        projects,
      }),
    [
      activeCompany.id,
      transactions,
      invoices,
      expenses,
      expenseCategories,
      clients,
      projects,
    ]
  )

  const dailyIncome = React.useMemo(() => {
    const map = new Map<string, number>()
    for (const tx of transactions) {
      if (
        tx.companyId !== activeCompany.id ||
        tx.status === "Reversed" ||
        tx.transactionType === "Reversal" ||
        tx.direction !== "Credit"
      ) {
        continue
      }
      map.set(
        tx.transactionDate,
        (map.get(tx.transactionDate) ?? 0) + tx.amount
      )
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  }, [transactions, activeCompany.id])

  const companyExpenses = React.useMemo(
    () => expenses.filter((e) => e.companyId === activeCompany.id),
    [expenses, activeCompany.id]
  )

  const outstandingInvoices = React.useMemo(
    () =>
      invoices.filter(
        (i) =>
          i.companyId === activeCompany.id &&
          i.balanceDue > 0 &&
          (i.status === "Unpaid" ||
            i.status === "Partially Paid" ||
            i.status === "Overdue")
      ),
    [invoices, activeCompany.id]
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Cash Basis Finance Reports"
        description={`Cash-basis Profit & Loss, Daily & Monthly Income, Expense Category Analysis, Client/Project Revenue, and Outstanding Receivables for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Finance", href: "/finance" },
          { label: "Reports" },
        ]}
      />

      <FinanceSubNav section="finance" />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Cash Basis Profit & Loss Statement
          </CardTitle>
          <CardDescription>
            Income recognized when cash is received; expenses recognized when
            paid. Unpaid invoices and unpaid expenses are tracked separately.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-lg border border-border p-3">
            <div className="text-xs text-muted-foreground">
              Cash Income Recognized
            </div>
            <div className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-400">
              {formatMoney(report.totalCashIncome, activeCompany.currency)}
            </div>
          </div>
          <div className="rounded-lg border border-border p-3">
            <div className="text-xs text-muted-foreground">
              Cash Expenses & Payroll Paid
            </div>
            <div className="mt-1 text-lg font-bold text-rose-700 dark:text-rose-400">
              {formatMoney(report.totalCashExpenses, activeCompany.currency)}
            </div>
          </div>
          <div className="rounded-lg border border-border p-3">
            <div className="text-xs text-muted-foreground">
              Net Cash Profit
            </div>
            <div className="mt-1 text-lg font-bold">
              {formatMoney(report.netCashProfit, activeCompany.currency)}
            </div>
          </div>
          <div className="rounded-lg border border-border p-3">
            <div className="text-xs text-muted-foreground">
              Outstanding Receivables (Non-Cash)
            </div>
            <div className="mt-1 text-lg font-bold text-sky-700 dark:text-sky-400">
              {formatMoney(
                report.pendingClientReceivables,
                activeCompany.currency
              )}
            </div>
          </div>
          <div className="rounded-lg border border-border p-3">
            <div className="text-xs text-muted-foreground">
              Approved Unpaid Expenses
            </div>
            <div className="mt-1 text-lg font-bold text-amber-700 dark:text-amber-400">
              {formatMoney(
                report.approvedUnpaidExpenses,
                activeCompany.currency
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Monthly Income & Comparison
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {report.monthlyComparison.length === 0 ? (
              <p className="text-muted-foreground">No monthly activity yet.</p>
            ) : (
              report.monthlyComparison.map((m) => (
                <div
                  key={m.month}
                  className="flex items-center justify-between rounded border border-border px-3 py-2"
                >
                  <span className="font-medium">{m.month}</span>
                  <div className="flex gap-4 text-xs sm:text-sm">
                    <span>
                      In: {formatMoney(m.income, activeCompany.currency)}
                    </span>
                    <span>
                      Out: {formatMoney(m.expenses, activeCompany.currency)}
                    </span>
                    <span className="font-semibold">
                      Net: {formatMoney(m.net, activeCompany.currency)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily Income Log</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {dailyIncome.length === 0 ? (
              <p className="text-muted-foreground">No cash receipts posted.</p>
            ) : (
              dailyIncome.map(([day, total]) => (
                <div
                  key={day}
                  className="flex items-center justify-between rounded border border-border px-3 py-2"
                >
                  <span>{day}</span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatMoney(total, activeCompany.currency)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Client-wise Revenue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {report.clientRevenue.length === 0 ? (
              <p className="text-muted-foreground">No client cash receipts.</p>
            ) : (
              report.clientRevenue.map((c) => (
                <div
                  key={c.clientName}
                  className="flex items-center justify-between rounded border border-border px-3 py-2"
                >
                  <span>{c.clientName}</span>
                  <span className="font-semibold">
                    {formatMoney(c.receivedAmount, activeCompany.currency)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Project-wise Revenue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {report.projectRevenue.length === 0 ? (
              <p className="text-muted-foreground">
                No project-linked receipts.
              </p>
            ) : (
              report.projectRevenue.map((p) => (
                <div
                  key={p.projectName}
                  className="flex items-center justify-between rounded border border-border px-3 py-2"
                >
                  <span>{p.projectName}</span>
                  <span className="font-semibold">
                    {formatMoney(p.receivedAmount, activeCompany.currency)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Expense Report & Category Analysis
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {report.expenseByCategory.map((cat) => (
              <div
                key={cat.categoryName}
                className="flex items-center justify-between rounded border border-border px-3 py-2"
              >
                <span>{cat.categoryName} (Cash Paid)</span>
                <span className="font-semibold">
                  {formatMoney(cat.amount, activeCompany.currency)}
                </span>
              </div>
            ))}
            {companyExpenses.length > 0 && (
              <div className="pt-2 text-xs text-muted-foreground">
                Total submitted bills: {companyExpenses.length}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Outstanding Client Payments
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {outstandingInvoices.length === 0 ? (
              <p className="text-muted-foreground">
                All issued invoices are settled.
              </p>
            ) : (
              outstandingInvoices.map((inv) => {
                const client = clients.find((c) => c.id === inv.clientId)
                return (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between rounded border border-border px-3 py-2"
                  >
                    <div>
                      <span className="font-medium">{inv.invoiceNumber}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {client?.clientName} · Due {inv.dueDate}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        status={inv.status}
                        variant={getFinanceStatusVariant(inv.status)}
                        label={inv.status}
                      />
                      <span className="font-semibold">
                        {formatMoney(inv.balanceDue, activeCompany.currency)}
                      </span>
                    </div>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
