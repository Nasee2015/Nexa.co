import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { CheckCircle2, ShieldAlert, XCircle } from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { SelectInput, TextInput } from "@/components/forms"
import { useAuth } from "@/hooks/use-auth"
import { useCrm } from "@/hooks/use-crm"
import { useFinance } from "@/hooks/use-finance"
import { useToast } from "@/hooks/use-toast"
import { FinanceSubNav } from "../components/FinanceSubNav"
import { formatMoney, getFinanceStatusVariant } from "../utils/formatters"

export const ExpenseApprovalsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const { staff } = useCrm()
  const { expenses, expenseApprovals, expenseApprovalRules, reviewExpense } =
    useFinance()
  const { success, error: toastError } = useToast()

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )
  const [approverId, setApproverId] = React.useState("")
  const [comments, setComments] = React.useState("Approved per company policy")

  const effectiveApprover =
    companyStaff.find((s) => s.id === approverId) ??
    companyStaff[0] ?? {
      id: user?.id ?? "adm-01",
      name: user?.name ?? "Company CEO",
      role: "Company CEO",
    }

  const pendingExpenses = React.useMemo(
    () =>
      expenses.filter(
        (e) =>
          e.companyId === activeCompany.id && e.status === "Pending Approval"
      ),
    [expenses, activeCompany.id]
  )

  const approvalHistory = React.useMemo(
    () =>
      expenseApprovals.filter(
        (a) => a.companyId === activeCompany.id && a.decision !== "Pending"
      ),
    [expenseApprovals, activeCompany.id]
  )

  const companyRules = React.useMemo(
    () => expenseApprovalRules.filter((r) => r.companyId === activeCompany.id),
    [expenseApprovalRules, activeCompany.id]
  )

  const handleDecision = (
    expenseId: string,
    decision: "Approved" | "Rejected"
  ) => {
    try {
      reviewExpense({
        companyId: activeCompany.id,
        expenseId,
        decision,
        approverId: effectiveApprover.id,
        approverName: effectiveApprover.name,
        comments,
      })
      success(
        `Expense ${decision.toLowerCase()}`,
        `Reviewed by ${effectiveApprover.name}.`
      )
    } catch (err) {
      toastError(
        "Approval blocked",
        err instanceof Error ? err.message : "Failed"
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Expense Approvals"
        description={`Review pending expense requests for ${activeCompany.name} against configurable approval thresholds. Self-approval is strictly blocked.`}
        breadcrumbs={[
          { label: "Finance", href: "/finance" },
          { label: "Expense Approvals" },
        ]}
      />

      <FinanceSubNav section="finance" />

      <div className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
        <SelectInput
          label="Acting Reviewer (Role Simulation)"
          value={effectiveApprover.id}
          onChange={(e) => setApproverId(e.target.value)}
          options={
            companyStaff.length > 0
              ? companyStaff.map((s) => ({
                  value: s.id,
                  label: `${s.name} — ${s.role}`,
                }))
              : [
                  {
                    value: effectiveApprover.id,
                    label: `${effectiveApprover.name} — CEO`,
                  },
                ]
          }
        />
        <TextInput
          label="Review Note"
          value={comments}
          onChange={(e) => setComments(e.target.value)}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {companyRules.map((rule) => (
          <Card key={rule.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">{rule.name}</CardTitle>
                <StatusBadge
                  status={rule.requiresCeoApproval ? "CEO Gate" : "Manager"}
                  variant={rule.requiresCeoApproval ? "warning" : "info"}
                  label={
                    rule.requiresCeoApproval
                      ? "Requires CEO Approval"
                      : "Manager / Finance"
                  }
                />
              </div>
              <CardDescription>
                Threshold: {formatMoney(rule.minAmount, activeCompany.currency)}{" "}
                to{" "}
                {rule.maxAmount !== null
                  ? formatMoney(rule.maxAmount, activeCompany.currency)
                  : "Unlimited"}
              </CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pending Expense Queue</CardTitle>
          <CardDescription>
            {pendingExpenses.length} expense claim(s) awaiting approval
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {pendingExpenses.length === 0 ? (
            <EmptyState
              title="No pending expense approvals"
              description="All submitted expenses for this company have been reviewed."
            />
          ) : (
            pendingExpenses.map((exp) => {
              const isSelf = exp.submittedById === effectiveApprover.id
              return (
                <div
                  key={exp.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{exp.title}</span>
                      <StatusBadge
                        status={exp.status}
                        variant={getFinanceStatusVariant(exp.status)}
                        label={exp.status}
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Vendor: {exp.vendorName} · Submitted by{" "}
                      <strong>{exp.submittedByName}</strong> on {exp.expenseDate}{" "}
                      · Receipt: {exp.receiptFileName}
                    </p>
                    {isSelf && (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Self-approval blocked while acting as{" "}
                        {effectiveApprover.name}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-2 text-base font-bold">
                      {formatMoney(exp.amount, activeCompany.currency)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDecision(exp.id, "Rejected")}
                    >
                      <XCircle className="mr-1.5 h-3.5 w-3.5 text-rose-600" />
                      Reject
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => handleDecision(exp.id, "Approved")}
                    >
                      <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                      Approve
                    </Button>
                  </div>
                </div>
              )
            })
          )}
        </CardContent>
      </Card>

      {approvalHistory.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Approval Decisions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {approvalHistory.map((ap) => {
              const exp = expenses.find((e) => e.id === ap.expenseId)
              return (
                <div
                  key={ap.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-medium">
                      {exp?.title ?? ap.expenseId}
                    </span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      by {ap.approverName} — {ap.comments}
                    </span>
                  </div>
                  <StatusBadge
                    status={ap.decision}
                    variant={getFinanceStatusVariant(ap.decision)}
                    label={ap.decision}
                  />
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
