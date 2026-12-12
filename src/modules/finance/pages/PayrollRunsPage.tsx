import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  CheckCircle2,
  CreditCard,
  Plus,
  ShieldCheck,
  XCircle,
} from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { FormDialog } from "@/components/dialogs"
import {
  CheckboxInput,
  DatePickerInput,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/forms"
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
import { useFinance } from "@/hooks/use-finance"
import { usePerformance } from "@/hooks/use-performance"
import { useToast } from "@/hooks/use-toast"
import type {
  FinancialPaymentMethod,
  PayrollItemRecord,
} from "@/types/finance"
import { FinanceSubNav } from "../components/FinanceSubNav"
import {
  formatMoney,
  getCompanyShortCode,
  getFinanceStatusVariant,
} from "../utils/formatters"

export const PayrollRunsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const { staff } = useCrm()
  const { commissionRecords, bonusRecords } = usePerformance()
  const {
    payrollRuns,
    payrollItems,
    paymentAccounts,
    prepareMonthlyPayroll,
    approvePayrollRun,
    processSalaryPayment,
  } = useFinance()
  const { success, error: toastError } = useToast()

  const companyStaff = React.useMemo(
    () =>
      staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )
  const companyRuns = React.useMemo(
    () => payrollRuns.filter((r) => r.companyId === activeCompany.id),
    [payrollRuns, activeCompany.id]
  )
  const accounts = React.useMemo(
    () =>
      paymentAccounts.filter(
        (a) => a.companyId === activeCompany.id && a.isActive
      ),
    [paymentAccounts, activeCompany.id]
  )

  const unlinkedApprovedCommissions = React.useMemo(
    () =>
      commissionRecords.filter(
        (c) =>
          c.companyId === activeCompany.id &&
          c.status === "Approved" &&
          !c.payrollRunId
      ),
    [commissionRecords, activeCompany.id]
  )
  const unlinkedApprovedBonuses = React.useMemo(
    () =>
      bonusRecords.filter(
        (b) =>
          b.companyId === activeCompany.id &&
          b.status === "Approved" &&
          !b.payrollRunId
      ),
    [bonusRecords, activeCompany.id]
  )

  // Acting Role Selector (to demonstrate Manager prepare -> CEO approve -> Finance Staff disburse)
  const [actorId, setActorId] = React.useState("")
  const actor =
    companyStaff.find((s) => s.id === actorId) ??
    companyStaff[0] ?? {
      id: user?.id ?? "adm-01",
      name: user?.name ?? "Alexander Vance",
      role: "Company CEO",
    }

  const [isPrepareOpen, setIsPrepareOpen] = React.useState(false)
  const [periodMonth, setPeriodMonth] = React.useState(() =>
    new Date().toISOString().slice(0, 7)
  )
  const [isAdjustmentRun, setIsAdjustmentRun] = React.useState(false)
  const [notes, setNotes] = React.useState("")

  const [payItemTarget, setPayItemTarget] =
    React.useState<PayrollItemRecord | null>(null)
  const [payAccountId, setPayAccountId] = React.useState("")
  const [payDate, setPayDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [payMethod, setPayMethod] =
    React.useState<FinancialPaymentMethod>("Bank Transfer")
  const [payRef, setPayRef] = React.useState("")

  const handlePrepare = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const created = prepareMonthlyPayroll({
        companyId: activeCompany.id,
        companyCode: getCompanyShortCode(activeCompany.code),
        periodMonth,
        isAdjustmentRun,
        preparedById: actor.id,
        preparedByName: actor.name,
        notes,
      })
      success(
        `Payroll ${created.runCode} prepared`,
        "Awaiting mandatory Company CEO approval before salary disbursement."
      )
      setIsPrepareOpen(false)
    } catch (err) {
      toastError(
        "Payroll preparation blocked",
        err instanceof Error ? err.message : "Validation error"
      )
    }
  }

  const handleCeoDecision = (
    runId: string,
    decision: "Approved" | "Rejected"
  ) => {
    try {
      approvePayrollRun({
        companyId: activeCompany.id,
        runId,
        decision,
        approverId: actor.id,
        approverName: actor.name,
      })
      success(
        `Payroll ${decision}`,
        decision === "Approved"
          ? "Finance Staff can now disburse individual salaries."
          : "Payroll run marked Rejected."
      )
    } catch (err) {
      toastError(
        "Approval blocked",
        err instanceof Error ? err.message : "Validation error"
      )
    }
  }

  const handleOpenPayItem = (item: PayrollItemRecord) => {
    setPayItemTarget(item)
    setPayAccountId(accounts[0]?.id ?? "")
    setPayRef(`SAL-${item.membershipId.toUpperCase()}`)
  }

  const handleSubmitSalaryPay = (e: React.FormEvent) => {
    e.preventDefault()
    if (!payItemTarget) return
    try {
      const payment = processSalaryPayment({
        companyId: activeCompany.id,
        payrollItemId: payItemTarget.id,
        accountId: payAccountId || accounts[0]?.id || "",
        paymentDate: payDate,
        paymentMethod: payMethod,
        referenceNo: payRef,
        paidByName: actor.name,
      })
      success(
        "Salary payment processed",
        `Recorded ${formatMoney(payment.amount, activeCompany.currency)} debit in cash ledger and marked linked incentives Paid.`
      )
      setPayItemTarget(null)
    } catch (err) {
      toastError(
        "Disbursement blocked",
        err instanceof Error ? err.message : "Validation error"
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Payroll Management"
        description={`Prepare monthly payroll for ${activeCompany.name}, integrate approved commissions & bonuses without double-counting, enforce CEO approval, and process salary payouts.`}
        breadcrumbs={[
          { label: "Payroll", href: "/payroll" },
          { label: "Payroll Runs" },
        ]}
        actions={
          <Button size="sm" onClick={() => setIsPrepareOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Prepare Monthly Payroll
          </Button>
        }
      />

      <FinanceSubNav section="payroll" />

      <div className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-3 sm:items-end">
        <SelectInput
          label="Acting Persona (Workflow & Anti-Self-Approval Check)"
          value={actor.id}
          onChange={(e) => setActorId(e.target.value)}
          options={[
            ...companyStaff.map((s) => ({
              value: s.id,
              label: `${s.name} — ${s.role}`,
            })),
            { value: "adm-01", label: "Alexander Vance — Company CEO" },
          ]}
        />
        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
          <div className="font-semibold">Unlinked Approved Commissions</div>
          <div className="text-muted-foreground">
            {unlinkedApprovedCommissions.length} record(s) ready for next run
          </div>
        </div>
        <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs">
          <div className="font-semibold">Unlinked Approved Bonuses</div>
          <div className="text-muted-foreground">
            {unlinkedApprovedBonuses.length} record(s) ready for next run
          </div>
        </div>
      </div>

      {companyRuns.length === 0 ? (
        <EmptyState
          title="No payroll runs for this company"
          description="Prepare a monthly payroll run to compute salaries, allowances, deductions, and approved incentives."
          actionLabel="Prepare Monthly Payroll"
          onAction={() => setIsPrepareOpen(true)}
        />
      ) : (
        <div className="space-y-4">
          {companyRuns.map((run) => {
            const runItems = payrollItems.filter(
              (pi) => pi.payrollRunId === run.id
            )
            const awaitingCeo = run.status === "Pending CEO Approval"
            const canDisburse =
              run.status === "Approved" || run.status === "Processing"

            return (
              <Card key={run.id}>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">{run.runCode}</CardTitle>
                      <StatusBadge
                        status={run.status}
                        variant={getFinanceStatusVariant(run.status)}
                        label={run.status}
                      />
                      {run.isAdjustmentRun && (
                        <StatusBadge
                          status="Adjustment"
                          variant="info"
                          label="Adjustment Run"
                        />
                      )}
                    </div>
                    <CardDescription className="mt-1">
                      Period: {run.periodMonth.slice(0, 7)} · Prepared by{" "}
                      {run.preparedByName}
                      {run.approvedByName
                        ? ` · CEO Approved by ${run.approvedByName}`
                        : ""}
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-2 text-base font-bold">
                      Net: {formatMoney(run.totalNet, activeCompany.currency)}
                    </span>
                    {awaitingCeo && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleCeoDecision(run.id, "Rejected")}
                        >
                          <XCircle className="mr-1.5 h-3.5 w-3.5 text-rose-600" />
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => handleCeoDecision(run.id, "Approved")}
                        >
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                          CEO Approve
                        </Button>
                      </>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  {runItems.map((item) => {
                    const member = companyStaff.find(
                      (s) => s.id === item.membershipId
                    )
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-2 rounded-lg border border-border p-3 text-sm sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="flex items-center gap-2 font-medium">
                            <span>{member?.name ?? item.membershipId}</span>
                            <StatusBadge
                              status={item.status}
                              variant={getFinanceStatusVariant(item.status)}
                              label={item.status}
                            />
                          </div>
                          <div className="mt-0.5 text-xs text-muted-foreground">
                            Basic:{" "}
                            {formatMoney(
                              item.basicSalary,
                              activeCompany.currency
                            )}{" "}
                            · Allowances:{" "}
                            {formatMoney(
                              item.allowances,
                              activeCompany.currency
                            )}{" "}
                            · Comm:{" "}
                            {formatMoney(
                              item.commissionAmount,
                              activeCompany.currency
                            )}{" "}
                            · Bonus:{" "}
                            {formatMoney(
                              item.bonusAmount,
                              activeCompany.currency
                            )}{" "}
                            · Deductions:{" "}
                            {formatMoney(
                              item.deductions,
                              activeCompany.currency
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-bold">
                            {formatMoney(item.netPay, activeCompany.currency)}
                          </span>
                          {item.status !== "Paid" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={!canDisburse}
                              onClick={() => handleOpenPayItem(item)}
                            >
                              <CreditCard className="mr-1.5 h-3.5 w-3.5" />
                              {canDisburse ? "Disburse Salary" : "CEO Locked"}
                            </Button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  {awaitingCeo && (
                    <p className="flex items-center gap-1.5 pt-1 text-xs text-amber-700 dark:text-amber-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      CEO approval is mandatory before Finance Staff can mark
                      payroll items as Paid. Switch persona if preparer matches
                      approver.
                    </p>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <FormDialog
        open={isPrepareOpen}
        onOpenChange={setIsPrepareOpen}
        title="Prepare Monthly Payroll Run"
        description="Calculates salary structures, allowances, deductions, and links unlinked Approved commissions & bonuses."
        submitLabel="Generate Payroll Run"
        size="md"
        onSubmit={handlePrepare}
      >
        <TextInput
          label="Payroll Month (YYYY-MM)"
          value={periodMonth}
          onChange={(e) => setPeriodMonth(e.target.value)}
          placeholder="2026-12"
          required
        />
        <CheckboxInput
          label="Authorize as off-cycle Adjustment Run (allows second run in same period)"
          checked={isAdjustmentRun}
          onChange={(e) => setIsAdjustmentRun(e.target.checked)}
        />
        <TextareaInput
          label="Run Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Monthly salary & Q4 incentive settlement"
        />
      </FormDialog>

      <FormDialog
        open={Boolean(payItemTarget)}
        onOpenChange={(open) => !open && setPayItemTarget(null)}
        title="Process Salary Payment"
        description={
          payItemTarget
            ? `Disbursing ${formatMoney(payItemTarget.netPay, activeCompany.currency)} posts a canonical Debit SalaryPayment transaction and settles linked incentives.`
            : undefined
        }
        submitLabel="Record Salary Payout"
        size="md"
        onSubmit={handleSubmitSalaryPay}
      >
        <SelectInput
          label="Disbursement Account"
          value={payAccountId}
          onChange={(e) => setPayAccountId(e.target.value)}
          options={accounts.map((a) => ({
            value: a.id,
            label: `${a.accountName} (${formatMoney(a.currentBalance, a.currency)})`,
          }))}
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <DatePickerInput
            label="Payment Date"
            value={payDate}
            onChange={(e) => setPayDate(e.target.value)}
            required
          />
          <SelectInput
            label="Payment Method"
            value={payMethod}
            onChange={(e) =>
              setPayMethod(e.target.value as FinancialPaymentMethod)
            }
            options={["Bank Transfer", "Cash", "Cheque", "UPI"].map((m) => ({
              value: m,
              label: m,
            }))}
          />
        </div>
        <TextInput
          label="Payment Reference"
          value={payRef}
          onChange={(e) => setPayRef(e.target.value)}
          required
        />
      </FormDialog>
    </div>
  )
}
