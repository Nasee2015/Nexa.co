import * as React from "react"
import type {
  ClientPaymentRecord,
  DocumentLineItem,
  ExpenseApprovalRecord,
  ExpenseApprovalRuleRecord,
  ExpensePaymentRecord,
  ExpenseRecord,
  FinanceCategoryRecord,
  FinancialAdjustmentRecord,
  FinancialPaymentMethod,
  FinancialTransactionRecord,
  IncomeRecord,
  InvoiceRecord,
  InvoiceStatus,
  PaymentAccountRecord,
  PaymentAllocationRecord,
  PayrollComponentRecord,
  PayrollItemRecord,
  PayrollRunRecord,
  QuotationRecord,
  QuotationStatus,
  SalaryPaymentRecord,
  SalaryStructureRecord,
  SalaryType,
} from "@/types/finance"

export interface RecordIncomeInput {
  companyId: string
  categoryId: string
  accountId: string
  clientId?: string | null
  projectId?: string | null
  amount: number
  receivedDate: string
  paymentMethod: FinancialPaymentMethod
  referenceNo: string
  notes: string
  actorName: string
}

export interface SubmitExpenseInput {
  companyId: string
  categoryId: string
  projectId?: string | null
  submittedById: string
  submittedByName: string
  title: string
  vendorName: string
  amount: number
  expenseDate: string
  receiptFileName: string
  notes: string
}

export interface CreateQuotationOrInvoiceInput {
  companyId: string
  companyCode: string
  clientId: string
  projectId?: string | null
  issueDate: string
  secondDate: string // validUntil or dueDate
  items: Omit<DocumentLineItem, "id" | "lineTotal">[]
  taxAmount: number
  discountAmount: number
  notes: string
}

export interface SaveSalaryStructureInput {
  id?: string
  companyId: string
  membershipId: string
  salaryType: SalaryType
  baseAmount: number
  dailyRate: number
  hourlyRate: number
  effectiveFrom: string
}

export interface FinanceContextValue {
  incomeCategories: FinanceCategoryRecord[]
  expenseCategories: FinanceCategoryRecord[]
  paymentAccounts: PaymentAccountRecord[]
  transactions: FinancialTransactionRecord[]
  adjustments: FinancialAdjustmentRecord[]
  incomeRecords: IncomeRecord[]
  expenseApprovalRules: ExpenseApprovalRuleRecord[]
  expenses: ExpenseRecord[]
  expenseApprovals: ExpenseApprovalRecord[]
  expensePayments: ExpensePaymentRecord[]
  quotations: QuotationRecord[]
  invoices: InvoiceRecord[]
  clientPayments: ClientPaymentRecord[]
  paymentAllocations: PaymentAllocationRecord[]
  salaryStructures: SalaryStructureRecord[]
  payrollComponents: PayrollComponentRecord[]
  payrollRuns: PayrollRunRecord[]
  payrollItems: PayrollItemRecord[]
  salaryPayments: SalaryPaymentRecord[]
  recordDirectIncome: (input: RecordIncomeInput) => IncomeRecord
  reverseTransaction: (
    companyId: string,
    transactionId: string,
    reason: string,
    actorName: string
  ) => void
  submitExpense: (input: SubmitExpenseInput) => ExpenseRecord
  reviewExpense: (params: {
    companyId: string
    expenseId: string
    decision: "Approved" | "Rejected"
    approverId: string
    approverName: string
    comments: string
  }) => void
  payExpense: (params: {
    companyId: string
    expenseId: string
    accountId: string
    amount: number
    paymentDate: string
    paymentMethod: FinancialPaymentMethod
    referenceNo: string
    paidByName: string
  }) => void
  createQuotation: (input: CreateQuotationOrInvoiceInput) => QuotationRecord
  updateQuotationStatus: (
    companyId: string,
    quotationId: string,
    status: QuotationStatus
  ) => void
  convertQuotationToInvoice: (
    companyId: string,
    companyCode: string,
    quotationId: string,
    dueDate: string
  ) => InvoiceRecord
  createInvoice: (
    input: CreateQuotationOrInvoiceInput & { status?: InvoiceStatus }
  ) => InvoiceRecord
  issueDraftInvoice: (companyId: string, invoiceId: string) => void
  recordClientPayment: (params: {
    companyId: string
    companyCode: string
    clientId: string
    accountId: string
    amount: number
    paymentDate: string
    paymentMethod: FinancialPaymentMethod
    referenceNo: string
    allocations: Array<{ invoiceId: string; amount: number }>
    notes: string
    actorName: string
  }) => ClientPaymentRecord
  saveSalaryStructure: (input: SaveSalaryStructureInput) => SalaryStructureRecord
  prepareMonthlyPayroll: (params: {
    companyId: string
    companyCode: string
    periodMonth: string
    isAdjustmentRun?: boolean
    preparedById: string
    preparedByName: string
    notes?: string
  }) => PayrollRunRecord
  approvePayrollRun: (params: {
    companyId: string
    runId: string
    decision: "Approved" | "Rejected"
    approverId: string
    approverName: string
  }) => void
  processSalaryPayment: (params: {
    companyId: string
    payrollItemId: string
    accountId: string
    paymentDate: string
    paymentMethod: FinancialPaymentMethod
    referenceNo: string
    paidByName: string
  }) => SalaryPaymentRecord
  addCategory: (
    companyId: string,
    kind: "income" | "expense",
    name: string,
    description: string
  ) => void
  addPaymentAccount: (params: {
    companyId: string
    accountName: string
    accountType: "Cash" | "Bank" | "Digital Wallet"
    currency: string
    openingBalance: number
  }) => void
}

export const FinanceContext = React.createContext<
  FinanceContextValue | undefined
>(undefined)
