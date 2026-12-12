import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Printer } from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useCrm } from "@/hooks/use-crm"
import { useFinance } from "@/hooks/use-finance"
import { openPrintableDocumentPdf } from "@/services/finance"
import { FinanceSubNav } from "../components/FinanceSubNav"
import { formatMoney, getFinanceStatusVariant } from "../utils/formatters"

export const PayslipsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const { payrollRuns, payrollItems, salaryPayments } = useFinance()

  const companyStaff = React.useMemo(
    () =>
      staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )
  const [selectedEmpId, setSelectedEmpId] = React.useState("")
  const selectedEmp =
    companyStaff.find((s) => s.id === selectedEmpId) ?? companyStaff[0] ?? null

  const employeePayslips = React.useMemo(() => {
    if (!selectedEmp) return []
    return payrollItems.filter(
      (pi) =>
        pi.companyId === activeCompany.id && pi.membershipId === selectedEmp.id
    )
  }, [payrollItems, activeCompany.id, selectedEmp])

  const handlePrintPayslip = (itemId: string) => {
    const item = employeePayslips.find((pi) => pi.id === itemId)
    if (!item || !selectedEmp) return
    const run = payrollRuns.find((r) => r.id === item.payrollRunId)
    const pay = salaryPayments.find((sp) => sp.payrollItemId === item.id)

    openPrintableDocumentPdf(
      `Payslip-${run?.runCode ?? item.id}`,
      `<h1>${activeCompany.name} — Employee Payslip</h1>
       <p class="muted">Employee: ${selectedEmp.name} (${selectedEmp.role}) · Payroll Run: ${run?.runCode ?? item.payrollRunId} · Period: ${run?.periodMonth.slice(0, 7) ?? "—"}</p>
       <table>
         <thead><tr><th>Component</th><th class="right">Amount</th></tr></thead>
         <tbody>
           <tr><td>Basic Salary</td><td class="right">${formatMoney(item.basicSalary, activeCompany.currency)}</td></tr>
           <tr><td>Allowances</td><td class="right">${formatMoney(item.allowances, activeCompany.currency)}</td></tr>
           <tr><td>Approved Commissions</td><td class="right">${formatMoney(item.commissionAmount, activeCompany.currency)}</td></tr>
           <tr><td>Approved Bonuses</td><td class="right">${formatMoney(item.bonusAmount, activeCompany.currency)}</td></tr>
           <tr><td>Paid Leave Adjustment</td><td class="right">${formatMoney(item.paidLeaveAdjustment, activeCompany.currency)}</td></tr>
           <tr><td>Deductions</td><td class="right">-${formatMoney(item.deductions, activeCompany.currency)}</td></tr>
         </tbody>
       </table>
       <div class="totals">
         <div class="grand"><span>Net Pay</span><span>${formatMoney(item.netPay, activeCompany.currency)}</span></div>
         <div><span>Status</span><span>${item.status}${pay ? ` (${pay.paymentDate})` : ""}</span></div>
       </div>`
    )
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Employee Payslips"
        description={`View salary breakdowns, approved incentives included in payroll, and printable payslips for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Payroll", href: "/payroll" },
          { label: "Payslips" },
        ]}
      />

      <FinanceSubNav section="payroll" />

      {companyStaff.length > 0 && (
        <div className="max-w-sm">
          <SelectInput
            label="Employee Payslip View"
            value={selectedEmp?.id ?? ""}
            onChange={(e) => setSelectedEmpId(e.target.value)}
            options={companyStaff.map((s) => ({
              value: s.id,
              label: `${s.name} — ${s.role}`,
            }))}
          />
        </div>
      )}

      {employeePayslips.length === 0 ? (
        <EmptyState
          title="No payslips generated yet"
          description="Payslips appear automatically once a monthly payroll run is prepared for the selected employee."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {employeePayslips.map((item) => {
            const run = payrollRuns.find((r) => r.id === item.payrollRunId)
            const pay = salaryPayments.find(
              (sp) => sp.payrollItemId === item.id
            )
            return (
              <Card key={item.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base">
                        {run?.runCode ?? item.payrollRunId}
                      </CardTitle>
                      <StatusBadge
                        status={item.status}
                        variant={getFinanceStatusVariant(item.status)}
                        label={item.status}
                      />
                    </div>
                    <CardDescription>
                      Period: {run?.periodMonth.slice(0, 7) ?? "—"}
                      {pay ? ` · Paid ${pay.paymentDate} (${pay.referenceNo})` : ""}
                    </CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePrintPayslip(item.id)}
                  >
                    <Printer className="mr-1.5 h-3.5 w-3.5" />
                    Print PDF
                  </Button>
                </CardHeader>
                <CardContent className="space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Basic Salary</span>
                    <span>
                      {formatMoney(item.basicSalary, activeCompany.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Allowances</span>
                    <span>
                      {formatMoney(item.allowances, activeCompany.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Commissions</span>
                    <span>
                      {formatMoney(
                        item.commissionAmount,
                        activeCompany.currency
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Bonuses</span>
                    <span>
                      {formatMoney(item.bonusAmount, activeCompany.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Deductions</span>
                    <span className="text-rose-700 dark:text-rose-400">
                      -{formatMoney(item.deductions, activeCompany.currency)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-2 font-bold">
                    <span>Net Pay</span>
                    <span>
                      {formatMoney(item.netPay, activeCompany.currency)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
