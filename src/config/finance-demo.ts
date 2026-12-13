import type {
  ClientPaymentRecord,
  ExpenseApprovalRecord,
  ExpenseApprovalRuleRecord,
  ExpensePaymentRecord,
  ExpenseRecord,
  FinanceCategoryRecord,
  FinancialAdjustmentRecord,
  FinancialTransactionRecord,
  IncomeRecord,
  InvoiceRecord,
  PaymentAccountRecord,
  PaymentAllocationRecord,
  PayrollComponentRecord,
  PayrollItemRecord,
  PayrollRunRecord,
  QuotationRecord,
  SalaryPaymentRecord,
  SalaryStructureRecord,
} from "@/types/finance"

export const initialIncomeCategories: FinanceCategoryRecord[] = []
export const initialExpenseCategories: FinanceCategoryRecord[] = []
export const initialPaymentAccounts: PaymentAccountRecord[] = []
export const initialFinancialTransactions: FinancialTransactionRecord[] = []
export const initialFinancialAdjustments: FinancialAdjustmentRecord[] = []
export const initialIncomeRecords: IncomeRecord[] = []
export const initialExpenseApprovalRules: ExpenseApprovalRuleRecord[] = []
export const initialExpenseRecords: ExpenseRecord[] = []
export const initialExpenseApprovals: ExpenseApprovalRecord[] = []
export const initialExpensePayments: ExpensePaymentRecord[] = []
export const initialQuotations: QuotationRecord[] = []
export const initialInvoices: InvoiceRecord[] = []
export const initialClientPayments: ClientPaymentRecord[] = []
export const initialPaymentAllocations: PaymentAllocationRecord[] = []
export const initialSalaryStructures: SalaryStructureRecord[] = []
export const initialPayrollComponents: PayrollComponentRecord[] = []
export const initialPayrollRuns: PayrollRunRecord[] = []
export const initialPayrollItems: PayrollItemRecord[] = []
export const initialSalaryPayments: SalaryPaymentRecord[] = []
