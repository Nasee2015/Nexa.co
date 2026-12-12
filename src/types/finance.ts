export type PaymentAccountType = "Cash" | "Bank" | "Digital Wallet"

export type FinancialTxType =
  | "Income"
  | "Expense"
  | "Payroll"
  | "Reversal"
  | "Adjustment"

export type FinancialDirection = "Credit" | "Debit"

export type FinancialPaymentMethod =
  | "Cash"
  | "Bank Transfer"
  | "Card"
  | "UPI"
  | "Cheque"
  | "Online Gateway"
  | "Other"

export type FinancialSourceType =
  | "DirectIncome"
  | "ClientPayment"
  | "ExpensePayment"
  | "SalaryPayment"
  | "ManualAdjustment"
  | "Reversal"

export type ExpenseStatus =
  | "Draft"
  | "Pending Approval"
  | "Approved"
  | "Rejected"
  | "Partially Paid"
  | "Paid"
  | "Reversed"

export type QuotationStatus =
  | "Draft"
  | "Sent"
  | "Accepted"
  | "Rejected"
  | "Expired"
  | "Converted"

export type InvoiceStatus =
  | "Draft"
  | "Unpaid"
  | "Partially Paid"
  | "Paid"
  | "Overdue"
  | "Void"

export type SalaryType =
  | "Fixed Monthly"
  | "Daily Wage"
  | "Hourly"
  | "Task Based"
  | "Commission Based"
  | "Bonus Based"
  | "Combined Salary"

export type PayrollRunStatus =
  | "Draft"
  | "Pending CEO Approval"
  | "Approved"
  | "Processing"
  | "Paid"
  | "Rejected"

export interface FinanceCategoryRecord {
  id: string
  companyId: string
  name: string
  description: string
  isActive: boolean
}

export interface PaymentAccountRecord {
  id: string
  companyId: string
  accountName: string
  accountType: PaymentAccountType
  accountNumberMasked: string
  currency: string
  openingBalance: number
  currentBalance: number
  isActive: boolean
}

export interface FinancialTransactionRecord {
  id: string
  companyId: string
  accountId: string
  transactionType: FinancialTxType
  direction: FinancialDirection
  amount: number
  transactionDate: string
  paymentMethod: FinancialPaymentMethod
  sourceType: FinancialSourceType
  sourceId: string | null
  clientId: string | null
  projectId: string | null
  reversedTransactionId: string | null
  status: "Posted" | "Reversed"
  notes: string
  createdByName: string
  createdAt: string
}

export interface FinancialAdjustmentRecord {
  id: string
  companyId: string
  originalTransactionId: string
  adjustmentTransactionId: string
  adjustmentType: "Reversal" | "Correction"
  amount: number
  reason: string
  createdByName: string
  createdAt: string
}

export interface IncomeRecord {
  id: string
  companyId: string
  categoryId: string
  accountId: string
  clientId: string | null
  projectId: string | null
  financialTransactionId: string
  amount: number
  receivedDate: string
  paymentMethod: FinancialPaymentMethod
  referenceNo: string
  notes: string
  status: "Recorded" | "Reversed"
  createdAt: string
}

export interface ExpenseApprovalRuleRecord {
  id: string
  companyId: string
  name: string
  minAmount: number
  maxAmount: number | null
  requiresCeoApproval: boolean
  isActive: boolean
}

export interface ExpenseRecord {
  id: string
  companyId: string
  categoryId: string
  projectId: string | null
  submittedById: string
  submittedByName: string
  title: string
  vendorName: string
  amount: number
  paidAmount: number
  remainingAmount: number
  expenseDate: string
  receiptFileName: string
  status: ExpenseStatus
  notes: string
  createdAt: string
}

export interface ExpenseApprovalRecord {
  id: string
  companyId: string
  expenseId: string
  approverId: string | null
  approverName: string | null
  decision: "Pending" | "Approved" | "Rejected"
  comments: string
  decidedAt: string | null
}

export interface ExpensePaymentRecord {
  id: string
  companyId: string
  expenseId: string
  accountId: string
  financialTransactionId: string
  amount: number
  paymentDate: string
  paymentMethod: FinancialPaymentMethod
  referenceNo: string
  paidByName: string
  createdAt: string
}

export interface DocumentLineItem {
  id: string
  serviceId: string | null
  description: string
  quantity: number
  unitPrice: number
  lineTotal: number
}

export interface QuotationRecord {
  id: string
  companyId: string
  quotationNumber: string
  clientId: string
  projectId: string | null
  issueDate: string
  validUntil: string
  items: DocumentLineItem[]
  subtotal: number
  taxAmount: number
  discountAmount: number
  totalAmount: number
  status: QuotationStatus
  convertedInvoiceId: string | null
  notes: string
  createdAt: string
}

export interface InvoiceRecord {
  id: string
  companyId: string
  invoiceNumber: string
  clientId: string
  projectId: string | null
  quotationId: string | null
  issueDate: string
  dueDate: string
  items: DocumentLineItem[]
  subtotal: number
  taxAmount: number
  discountAmount: number
  totalAmount: number
  paidAmount: number
  balanceDue: number
  status: InvoiceStatus
  notes: string
  createdAt: string
}

export interface ClientPaymentRecord {
  id: string
  companyId: string
  paymentNumber: string
  clientId: string
  accountId: string
  financialTransactionId: string
  amount: number
  allocatedAmount: number
  unallocatedAmount: number
  paymentDate: string
  paymentMethod: FinancialPaymentMethod
  referenceNo: string
  notes: string
  createdAt: string
}

export interface PaymentAllocationRecord {
  id: string
  companyId: string
  paymentId: string
  invoiceId: string
  allocatedAmount: number
  createdAt: string
}

export interface PayrollComponentRecord {
  id: string
  companyId: string
  salaryStructureId: string
  componentName: string
  componentType: "Allowance" | "Deduction"
  calcMode: "Fixed" | "PercentageOfBase"
  amountOrRate: number
  isActive: boolean
}

export interface SalaryStructureRecord {
  id: string
  companyId: string
  membershipId: string
  salaryType: SalaryType
  baseAmount: number
  dailyRate: number
  hourlyRate: number
  effectiveFrom: string
  effectiveTo: string | null
  isActive: boolean
}

export interface PayrollRunRecord {
  id: string
  companyId: string
  runCode: string
  periodMonth: string
  isAdjustmentRun: boolean
  status: PayrollRunStatus
  totalGross: number
  totalDeductions: number
  totalNet: number
  preparedById: string
  preparedByName: string
  approvedById: string | null
  approvedByName: string | null
  approvedAt: string | null
  notes: string
  createdAt: string
}

export interface PayrollItemRecord {
  id: string
  companyId: string
  payrollRunId: string
  membershipId: string
  salaryStructureId: string | null
  basicSalary: number
  allowances: number
  incentives: number
  commissionAmount: number
  bonusAmount: number
  deductions: number
  paidLeaveAdjustment: number
  netPay: number
  includedCommissionIds: string[]
  includedBonusIds: string[]
  status: "Draft" | "Approved" | "Paid"
}

export interface SalaryPaymentRecord {
  id: string
  companyId: string
  payrollRunId: string
  payrollItemId: string
  membershipId: string
  accountId: string
  financialTransactionId: string
  amount: number
  paymentDate: string
  paymentMethod: FinancialPaymentMethod
  referenceNo: string
  paidByName: string
  createdAt: string
}
