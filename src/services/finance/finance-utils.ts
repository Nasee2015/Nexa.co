import type { ClientRecord, ProjectRecord } from "@/types/delivery"
import type {
  DocumentLineItem,
  ExpenseRecord,
  FinanceCategoryRecord,
  FinancialTransactionRecord,
  InvoiceRecord,
  PayrollComponentRecord,
  SalaryStructureRecord,
} from "@/types/finance"

export function calculateDocumentTotals(
  items: Array<Pick<DocumentLineItem, "quantity" | "unitPrice">>,
  taxAmount: number = 0,
  discountAmount: number = 0
): {
  subtotal: number
  taxAmount: number
  discountAmount: number
  totalAmount: number
} {
  const subtotal = Math.round(
    items.reduce(
      (sum, item) =>
        sum + Math.max(0, item.quantity) * Math.max(0, item.unitPrice),
      0
    ) * 100
  ) / 100
  const cleanTax = Math.max(0, Math.round(taxAmount * 100) / 100)
  const cleanDiscount = Math.max(0, Math.round(discountAmount * 100) / 100)
  const totalAmount = Math.max(
    0,
    Math.round((subtotal + cleanTax - cleanDiscount) * 100) / 100
  )

  return {
    subtotal,
    taxAmount: cleanTax,
    discountAmount: cleanDiscount,
    totalAmount,
  }
}

export function generateNextDocumentNumber(
  prefix: string,
  existingNumbers: string[]
): string {
  let maxNum = 1000
  const used = new Set(existingNumbers.map((n) => n.trim().toUpperCase()))

  for (const num of used) {
    if (num.startsWith(`${prefix.toUpperCase()}-`)) {
      const parsed = Number.parseInt(num.slice(prefix.length + 1), 10)
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed
      }
    }
  }

  let candidate = maxNum + 1
  while (used.has(`${prefix.toUpperCase()}-${candidate}`)) {
    candidate += 1
  }
  return `${prefix.toUpperCase()}-${candidate}`
}

export interface CashBasisReport {
  totalCashIncome: number
  totalCashExpenses: number
  netCashProfit: number
  pendingClientReceivables: number
  outstandingInvoicesCount: number
  approvedUnpaidExpenses: number
  pendingApprovalExpensesCount: number
  monthlyComparison: Array<{
    month: string
    income: number
    expenses: number
    net: number
  }>
  clientRevenue: Array<{ clientName: string; receivedAmount: number }>
  projectRevenue: Array<{ projectName: string; receivedAmount: number }>
  expenseByCategory: Array<{ categoryName: string; amount: number }>
}

/**
 * Computes Cash Basis P&L strictly from canonical `financial_transactions`:
 * - Cash Income = posted Credit transactions (excluding Reversed & Reversal pairs netting 0)
 * - Cash Expense = posted Debit transactions (expenses & payroll payouts)
 * - Unpaid issued Invoices & Unpaid Expenses are tracked strictly separately.
 */
export function computeCashBasisReport(params: {
  companyId: string
  transactions: FinancialTransactionRecord[]
  invoices: InvoiceRecord[]
  expenses: ExpenseRecord[]
  expenseCategories: FinanceCategoryRecord[]
  clients: ClientRecord[]
  projects: ProjectRecord[]
}): CashBasisReport {
  const {
    companyId,
    transactions,
    invoices,
    expenses,
    expenseCategories,
    clients,
    projects,
  } = params

  let totalCashIncome = 0
  let totalCashExpenses = 0
  const monthlyMap = new Map<string, { income: number; expenses: number }>()
  const clientRevMap = new Map<string, number>()
  const projectRevMap = new Map<string, number>()

  for (const tx of transactions) {
    if (tx.companyId !== companyId) continue
    // Posted & Reversed + Reversal accounting: skip Reversed originals & Reversal rows so only active net cash remains
    if (tx.status === "Reversed" || tx.transactionType === "Reversal") {
      continue
    }

    const month = tx.transactionDate.slice(0, 7)
    const bucket = monthlyMap.get(month) ?? { income: 0, expenses: 0 }

    if (tx.direction === "Credit") {
      totalCashIncome += tx.amount
      bucket.income += tx.amount

      if (tx.clientId) {
        clientRevMap.set(
          tx.clientId,
          (clientRevMap.get(tx.clientId) ?? 0) + tx.amount
        )
      }
      if (tx.projectId) {
        projectRevMap.set(
          tx.projectId,
          (projectRevMap.get(tx.projectId) ?? 0) + tx.amount
        )
      }
    } else {
      totalCashExpenses += tx.amount
      bucket.expenses += tx.amount
    }
    monthlyMap.set(month, bucket)
  }

  const outstandingInvoices = invoices.filter(
    (inv) =>
      inv.companyId === companyId &&
      (inv.status === "Unpaid" ||
        inv.status === "Partially Paid" ||
        inv.status === "Overdue")
  )
  const pendingClientReceivables = outstandingInvoices.reduce(
    (s, inv) => s + inv.balanceDue,
    0
  )

  const approvedUnpaidExpenses = expenses
    .filter(
      (exp) =>
        exp.companyId === companyId &&
        (exp.status === "Approved" || exp.status === "Partially Paid")
    )
    .reduce((s, exp) => s + exp.remainingAmount, 0)

  const pendingApprovalExpensesCount = expenses.filter(
    (exp) => exp.companyId === companyId && exp.status === "Pending Approval"
  ).length

  const expCatMap = new Map<string, number>()
  for (const exp of expenses) {
    if (exp.companyId !== companyId || exp.status === "Rejected") continue
    expCatMap.set(
      exp.categoryId,
      (expCatMap.get(exp.categoryId) ?? 0) + exp.paidAmount
    )
  }

  return {
    totalCashIncome: Math.round(totalCashIncome * 100) / 100,
    totalCashExpenses: Math.round(totalCashExpenses * 100) / 100,
    netCashProfit:
      Math.round((totalCashIncome - totalCashExpenses) * 100) / 100,
    pendingClientReceivables:
      Math.round(pendingClientReceivables * 100) / 100,
    outstandingInvoicesCount: outstandingInvoices.length,
    approvedUnpaidExpenses: Math.round(approvedUnpaidExpenses * 100) / 100,
    pendingApprovalExpensesCount,
    monthlyComparison: Array.from(monthlyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, v]) => ({
        month,
        income: Math.round(v.income * 100) / 100,
        expenses: Math.round(v.expenses * 100) / 100,
        net: Math.round((v.income - v.expenses) * 100) / 100,
      })),
    clientRevenue: Array.from(clientRevMap.entries()).map(([cid, amt]) => ({
      clientName:
        clients.find((c) => c.id === cid)?.clientName ?? "Client",
      receivedAmount: Math.round(amt * 100) / 100,
    })),
    projectRevenue: Array.from(projectRevMap.entries()).map(([pid, amt]) => ({
      projectName:
        projects.find((p) => p.id === pid)?.projectName ?? "Project",
      receivedAmount: Math.round(amt * 100) / 100,
    })),
    expenseByCategory: Array.from(expCatMap.entries()).map(([catId, amt]) => ({
      categoryName:
        expenseCategories.find((c) => c.id === catId)?.name ?? "General",
      amount: Math.round(amt * 100) / 100,
    })),
  }
}

export function computeEmployeePayrollNumbers(params: {
  structure: SalaryStructureRecord
  components: PayrollComponentRecord[]
  approvedCommissionsTotal: number
  approvedBonusesTotal: number
  paidLeaveAdjustment?: number
  unitsWorked?: number // Days or Hours for Daily Wage / Hourly structures
}): {
  basicSalary: number
  allowances: number
  deductions: number
  incentives: number
  netPay: number
} {
  const {
    structure,
    components,
    approvedCommissionsTotal,
    approvedBonusesTotal,
    paidLeaveAdjustment = 0,
    unitsWorked = 0,
  } = params

  let basicSalary = structure.baseAmount
  if (structure.salaryType === "Daily Wage" && unitsWorked > 0) {
    basicSalary = Math.round(structure.dailyRate * unitsWorked * 100) / 100
  } else if (structure.salaryType === "Hourly" && unitsWorked > 0) {
    basicSalary = Math.round(structure.hourlyRate * unitsWorked * 100) / 100
  } else if (
    structure.salaryType === "Commission Based" ||
    structure.salaryType === "Bonus Based"
  ) {
    basicSalary = 0
  }

  let allowances = 0
  let deductions = 0
  for (const comp of components) {
    if (!comp.isActive || comp.salaryStructureId !== structure.id) continue
    const val =
      comp.calcMode === "PercentageOfBase"
        ? Math.round((basicSalary * comp.amountOrRate) / 100 * 100) / 100
        : comp.amountOrRate
    if (comp.componentType === "Allowance") allowances += val
    else deductions += val
  }

  const incentives =
    Math.round((approvedCommissionsTotal + approvedBonusesTotal) * 100) / 100
  const netPay = Math.max(
    0,
    Math.round(
      (basicSalary +
        allowances +
        incentives +
        paidLeaveAdjustment -
        deductions) *
        100
    ) / 100
  )

  return { basicSalary, allowances, deductions, incentives, netPay }
}

export function openPrintableDocumentPdf(title: string, htmlBody: string): void {
  const docHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${title}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 32px; max-width: 820px; margin: 0 auto; }
  h1 { font-size: 20px; margin: 0 0 6px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 8px; text-align: left; }
  .right { text-align: right; }
  .muted { color: #64748b; font-size: 12px; }
  .totals { margin-top: 16px; width: 280px; margin-left: auto; font-size: 13px; }
  .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
  .grand { font-weight: 700; border-top: 2px solid #0f172a; padding-top: 8px !important; margin-top: 4px; }
</style>
</head>
<body>${htmlBody}<script>window.onload = () => window.print();</script></body>
</html>`
  const blob = new Blob([docHtml], { type: "text/html" })
  const url = URL.createObjectURL(blob)
  window.open(url, "_blank", "noopener,noreferrer")
}
