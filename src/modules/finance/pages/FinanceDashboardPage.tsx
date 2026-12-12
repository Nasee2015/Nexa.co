import * as React from "react"
import { Link, useOutletContext } from "react-router-dom"
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  FileText,
  Landmark,
  TrendingUp,
  Wallet,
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
import { useDelivery } from "@/hooks/use-delivery"
import { useFinance } from "@/hooks/use-finance"
import { computeCashBasisReport } from "@/services/finance"
import { FinanceSubNav } from "../components/FinanceSubNav"
import { formatMoney, getFinanceStatusVariant } from "../utils/formatters"

export const FinanceDashboardPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { clients, projects } = useDelivery()
  const {
    transactions,
    invoices,
    expenses,
    expenseCategories,
    paymentAccounts,
    payrollRuns,
  } = useFinance()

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

  const companyAccounts = React.useMemo(
    () => paymentAccounts.filter((a) => a.companyId === activeCompany.id),
    [paymentAccounts, activeCompany.id]
  )
  const totalLiquidity = companyAccounts.reduce(
    (sum, a) => sum + a.currentBalance,
    0
  )

  const recentTransactions = React.useMemo(
    () =>
      transactions
        .filter((tx) => tx.companyId === activeCompany.id)
        .slice(0, 8),
    [transactions, activeCompany.id]
  )

  const latestPayroll = React.useMemo(
    () => payrollRuns.find((r) => r.companyId === activeCompany.id) ?? null,
    [payrollRuns, activeCompany.id]
  )

  const pendingExpensesValue = React.useMemo(
    () =>
      expenses
        .filter(
          (e) =>
            e.companyId === activeCompany.id &&
            (e.status === "Pending Approval" ||
              e.status === "Approved" ||
              e.status === "Partially Paid")
        )
        .reduce((sum, e) => sum + e.remainingAmount, 0),
    [expenses, activeCompany.id]
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Finance Dashboard"
        description={`Cash-basis financial command center for ${activeCompany.name}. Income and expenses reflect posted ledger transactions only.`}
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Finance" },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/finance/invoices">Manage Invoices</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/finance/payments">Record Payment</Link>
            </Button>
          </div>
        }
      />

      <FinanceSubNav section="finance" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Cash Income
            </CardTitle>
            <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {formatMoney(report.totalCashIncome, activeCompany.currency)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Posted ledger receipts & client payments
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Cash Expenses
            </CardTitle>
            <ArrowUpRight className="h-4 w-4 text-rose-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {formatMoney(report.totalCashExpenses, activeCompany.currency)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Paid operating expenses & settled payroll
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Net Cash Profit
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div
              className={
                report.netCashProfit >= 0
                  ? "text-2xl font-bold text-emerald-700 dark:text-emerald-400"
                  : "text-2xl font-bold text-rose-700 dark:text-rose-400"
              }
            >
              {formatMoney(report.netCashProfit, activeCompany.currency)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Cash-basis profit ({companyAccounts.length} active account(s):{" "}
              {formatMoney(totalLiquidity, activeCompany.currency)})
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Pending Client Payments
            </CardTitle>
            <FileText className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatMoney(
                report.pendingClientReceivables,
                activeCompany.currency
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {report.outstandingInvoicesCount} outstanding invoice(s) —
              excluded from cash income
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Pending Expenses
            </CardTitle>
            <AlertCircle className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatMoney(pendingExpensesValue, activeCompany.currency)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {report.pendingApprovalExpensesCount} awaiting approval ·{" "}
              {formatMoney(
                report.approvedUnpaidExpenses,
                activeCompany.currency
              )}{" "}
              approved unpaid
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Employee Salary Overview
            </CardTitle>
            <Wallet className="h-4 w-4 text-indigo-600" />
          </CardHeader>
          <CardContent>
            {latestPayroll ? (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-bold">
                    {formatMoney(latestPayroll.totalNet, activeCompany.currency)}
                  </span>
                  <StatusBadge
                    status={latestPayroll.status}
                    variant={getFinanceStatusVariant(latestPayroll.status)}
                    label={latestPayroll.status}
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {latestPayroll.runCode} ({latestPayroll.periodMonth.slice(0, 7)})
                </p>
              </>
            ) : (
              <>
                <div className="text-2xl font-bold">
                  {formatMoney(0, activeCompany.currency)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  No payroll runs recorded yet
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Monthly Income vs Expenses</CardTitle>
            <CardDescription>
              Cash-basis monthly ledger summary derived from posted transactions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {report.monthlyComparison.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No posted financial transactions for this company yet.
              </p>
            ) : (
              report.monthlyComparison.map((row) => (
                <div
                  key={row.month}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"
                >
                  <div className="font-medium">{row.month}</div>
                  <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
                    <span className="text-emerald-700 dark:text-emerald-400">
                      +{formatMoney(row.income, activeCompany.currency)}
                    </span>
                    <span className="text-rose-700 dark:text-rose-400">
                      -{formatMoney(row.expenses, activeCompany.currency)}
                    </span>
                    <span className="font-semibold">
                      Net: {formatMoney(row.net, activeCompany.currency)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">
                Recent Financial Transactions
              </CardTitle>
              <CardDescription>
                Canonical cash ledger activity across all payment accounts
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/finance/accounts">View Ledger</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {recentTransactions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No transactions posted for {activeCompany.name}.
              </p>
            ) : (
              recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {tx.notes}
                      </span>
                      <StatusBadge
                        status={tx.status}
                        variant={getFinanceStatusVariant(tx.status)}
                        label={tx.status}
                      />
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      <span>{tx.transactionDate}</span>
                      <span>·</span>
                      <span>{tx.sourceType}</span>
                      <span>·</span>
                      <span>{tx.paymentMethod}</span>
                    </div>
                  </div>
                  <div
                    className={
                      tx.direction === "Credit"
                        ? "shrink-0 text-sm font-semibold text-emerald-700 dark:text-emerald-400"
                        : "shrink-0 text-sm font-semibold text-rose-700 dark:text-rose-400"
                    }
                  >
                    {tx.direction === "Credit" ? "+" : "-"}
                    {formatMoney(tx.amount, activeCompany.currency)}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Cash & Bank Accounts</CardTitle>
            <CardDescription>
              Live treasury balances for {activeCompany.name}
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/finance/accounts">
              <Landmark className="mr-1.5 h-3.5 w-3.5" />
              Manage Accounts
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {companyAccounts.map((acct) => (
            <div
              key={acct.id}
              className="rounded-lg border border-border p-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">
                  {acct.accountName}
                </span>
                <StatusBadge
                  status={acct.accountType}
                  variant="outline"
                  label={acct.accountType}
                  showDot={false}
                />
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {acct.accountNumberMasked}
              </p>
              <div className="mt-2 text-lg font-bold">
                {formatMoney(acct.currentBalance, acct.currency)}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
