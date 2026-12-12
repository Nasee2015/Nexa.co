import * as React from "react"
import {
  initialClientPayments,
  initialExpenseApprovalRules,
  initialExpenseApprovals,
  initialExpenseCategories,
  initialExpensePayments,
  initialExpenseRecords,
  initialFinancialAdjustments,
  initialFinancialTransactions,
  initialIncomeCategories,
  initialIncomeRecords,
  initialInvoices,
  initialPaymentAccounts,
  initialPaymentAllocations,
  initialPayrollComponents,
  initialPayrollItems,
  initialPayrollRuns,
  initialQuotations,
  initialSalaryPayments,
  initialSalaryStructures,
} from "@/config/finance-demo"
import {
  FinanceContext,
  type CreateQuotationOrInvoiceInput,
  type FinanceContextValue,
  type RecordIncomeInput,
  type SaveSalaryStructureInput,
  type SubmitExpenseInput,
} from "@/context/finance-context"
import { useCrm } from "@/hooks/use-crm"
import { usePerformance } from "@/hooks/use-performance"
import {
  calculateDocumentTotals,
  computeEmployeePayrollNumbers,
  generateNextDocumentNumber,
} from "@/services/finance"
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
} from "@/types/finance"

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100
}

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { staff } = useCrm()
  const {
    commissionRecords,
    bonusRecords,
    linkIncentiveToPayroll,
    markIncentivePaid,
  } = usePerformance()

  const [incomeCategories, setIncomeCategories] = React.useState<
    FinanceCategoryRecord[]
  >(initialIncomeCategories)
  const [expenseCategories, setExpenseCategories] = React.useState<
    FinanceCategoryRecord[]
  >(initialExpenseCategories)
  const [paymentAccounts, setPaymentAccounts] = React.useState<
    PaymentAccountRecord[]
  >(initialPaymentAccounts)
  const [transactions, setTransactions] = React.useState<
    FinancialTransactionRecord[]
  >(initialFinancialTransactions)
  const [adjustments, setAdjustments] = React.useState<
    FinancialAdjustmentRecord[]
  >(initialFinancialAdjustments)
  const [incomeRecords, setIncomeRecords] =
    React.useState<IncomeRecord[]>(initialIncomeRecords)
  const [expenseApprovalRules] = React.useState<ExpenseApprovalRuleRecord[]>(
    initialExpenseApprovalRules
  )
  const [expenses, setExpenses] =
    React.useState<ExpenseRecord[]>(initialExpenseRecords)
  const [expenseApprovals, setExpenseApprovals] = React.useState<
    ExpenseApprovalRecord[]
  >(initialExpenseApprovals)
  const [expensePayments, setExpensePayments] = React.useState<
    ExpensePaymentRecord[]
  >(initialExpensePayments)
  const [quotations, setQuotations] =
    React.useState<QuotationRecord[]>(initialQuotations)
  const [invoices, setInvoices] =
    React.useState<InvoiceRecord[]>(initialInvoices)
  const [clientPayments, setClientPayments] = React.useState<
    ClientPaymentRecord[]
  >(initialClientPayments)
  const [paymentAllocations, setPaymentAllocations] = React.useState<
    PaymentAllocationRecord[]
  >(initialPaymentAllocations)
  const [salaryStructures, setSalaryStructures] = React.useState<
    SalaryStructureRecord[]
  >(initialSalaryStructures)
  const [payrollComponents] = React.useState<PayrollComponentRecord[]>(
    initialPayrollComponents
  )
  const [payrollRuns, setPayrollRuns] =
    React.useState<PayrollRunRecord[]>(initialPayrollRuns)
  const [payrollItems, setPayrollItems] =
    React.useState<PayrollItemRecord[]>(initialPayrollItems)
  const [salaryPayments, setSalaryPayments] = React.useState<
    SalaryPaymentRecord[]
  >(initialSalaryPayments)

  const recordDirectIncome = React.useCallback(
    (input: RecordIncomeInput): IncomeRecord => {
      const amount = roundMoney(input.amount)
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Income amount must be greater than zero.")
      }

      const now = new Date().toISOString()
      const incomeId = createId("inc")
      const txId = createId("ftx")

      const tx: FinancialTransactionRecord = {
        id: txId,
        companyId: input.companyId,
        accountId: input.accountId,
        transactionType: "Income",
        direction: "Credit",
        amount,
        transactionDate: input.receivedDate,
        paymentMethod: input.paymentMethod,
        sourceType: "DirectIncome",
        sourceId: incomeId,
        clientId: input.clientId ?? null,
        projectId: input.projectId ?? null,
        reversedTransactionId: null,
        status: "Posted",
        notes:
          input.notes.trim() ||
          `Direct income recorded (${input.referenceNo || incomeId})`,
        createdByName: input.actorName,
        createdAt: now,
      }

      const income: IncomeRecord = {
        id: incomeId,
        companyId: input.companyId,
        categoryId: input.categoryId,
        accountId: input.accountId,
        clientId: input.clientId ?? null,
        projectId: input.projectId ?? null,
        financialTransactionId: txId,
        amount,
        receivedDate: input.receivedDate,
        paymentMethod: input.paymentMethod,
        referenceNo: input.referenceNo.trim(),
        notes: input.notes.trim(),
        status: "Recorded",
        createdAt: now,
      }

      setTransactions((prev) => [tx, ...prev])
      setIncomeRecords((prev) => [income, ...prev])
      setPaymentAccounts((prev) =>
        prev.map((acct) =>
          acct.id === input.accountId && acct.companyId === input.companyId
            ? {
                ...acct,
                currentBalance: roundMoney(acct.currentBalance + amount),
              }
            : acct
        )
      )
      return income
    },
    []
  )

  const reverseTransaction = React.useCallback(
    (
      companyId: string,
      transactionId: string,
      reason: string,
      actorName: string
    ) => {
      const cleanReason = reason.trim()
      if (!cleanReason) {
        throw new Error("Reversal reason is required for ledger auditability.")
      }

      const original = transactions.find(
        (tx) => tx.id === transactionId && tx.companyId === companyId
      )
      if (!original) {
        throw new Error("Transaction not found for this company.")
      }
      if (
        original.status === "Reversed" ||
        original.transactionType === "Reversal"
      ) {
        throw new Error("This transaction has already been reversed.")
      }

      const now = new Date().toISOString()
      const reversalTxId = createId("ftx")
      const reversalDirection =
        original.direction === "Credit" ? "Debit" : "Credit"
      const balanceDelta =
        original.direction === "Credit" ? -original.amount : original.amount

      const reversalTx: FinancialTransactionRecord = {
        id: reversalTxId,
        companyId,
        accountId: original.accountId,
        transactionType: "Reversal",
        direction: reversalDirection,
        amount: original.amount,
        transactionDate: now.slice(0, 10),
        paymentMethod: original.paymentMethod,
        sourceType: "Reversal",
        sourceId: original.id,
        clientId: original.clientId,
        projectId: original.projectId,
        reversedTransactionId: original.id,
        status: "Posted",
        notes: `Reversal of ${original.id}: ${cleanReason}`,
        createdByName: actorName,
        createdAt: now,
      }

      const adj: FinancialAdjustmentRecord = {
        id: createId("fadj"),
        companyId,
        originalTransactionId: original.id,
        adjustmentTransactionId: reversalTxId,
        adjustmentType: "Reversal",
        amount: original.amount,
        reason: cleanReason,
        createdByName: actorName,
        createdAt: now,
      }

      setTransactions((prev) => [
        reversalTx,
        ...prev.map((tx) =>
          tx.id === original.id ? { ...tx, status: "Reversed" as const } : tx
        ),
      ])
      setAdjustments((prev) => [adj, ...prev])
      setPaymentAccounts((prev) =>
        prev.map((acct) =>
          acct.id === original.accountId && acct.companyId === companyId
            ? {
                ...acct,
                currentBalance: roundMoney(acct.currentBalance + balanceDelta),
              }
            : acct
        )
      )
      setIncomeRecords((prev) =>
        prev.map((inc) =>
          inc.financialTransactionId === original.id
            ? { ...inc, status: "Reversed" as const }
            : inc
        )
      )
    },
    [transactions]
  )

  const submitExpense = React.useCallback(
    (input: SubmitExpenseInput): ExpenseRecord => {
      const amount = roundMoney(input.amount)
      if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Expense amount must be positive.")
      }
      if (!input.title.trim()) {
        throw new Error("Expense title is required.")
      }

      const now = new Date().toISOString()
      const expenseId = createId("exp")

      const expense: ExpenseRecord = {
        id: expenseId,
        companyId: input.companyId,
        categoryId: input.categoryId,
        projectId: input.projectId ?? null,
        submittedById: input.submittedById,
        submittedByName: input.submittedByName,
        title: input.title.trim(),
        vendorName: input.vendorName.trim() || "Vendor",
        amount,
        paidAmount: 0,
        remainingAmount: amount,
        expenseDate: input.expenseDate,
        receiptFileName: input.receiptFileName.trim() || "receipt-pending.pdf",
        status: "Pending Approval",
        notes: input.notes.trim(),
        createdAt: now,
      }

      const approval: ExpenseApprovalRecord = {
        id: createId("eap"),
        companyId: input.companyId,
        expenseId,
        approverId: null,
        approverName: null,
        decision: "Pending",
        comments: "",
        decidedAt: null,
      }

      setExpenses((prev) => [expense, ...prev])
      setExpenseApprovals((prev) => [approval, ...prev])
      return expense
    },
    []
  )

  const reviewExpense = React.useCallback(
    ({
      companyId,
      expenseId,
      decision,
      approverId,
      approverName,
      comments,
    }: {
      companyId: string
      expenseId: string
      decision: "Approved" | "Rejected"
      approverId: string
      approverName: string
      comments: string
    }) => {
      const target = expenses.find(
        (exp) => exp.id === expenseId && exp.companyId === companyId
      )
      if (!target) {
        throw new Error("Expense record not found.")
      }
      if (target.status !== "Pending Approval") {
        throw new Error("Only expenses pending approval can be reviewed.")
      }
      if (target.submittedById === approverId) {
        throw new Error(
          "Self-approval blocked: submitters cannot approve their own expenses."
        )
      }

      const matchedRule = expenseApprovalRules.find(
        (rule) =>
          rule.companyId === companyId &&
          rule.isActive &&
          target.amount >= rule.minAmount &&
          (rule.maxAmount === null || target.amount <= rule.maxAmount)
      )

      const now = new Date().toISOString()
      const noteText =
        comments.trim() ||
        `${decision} under ${matchedRule?.name ?? "Standard Policy"}`

      setExpenses((prev) =>
        prev.map((exp) =>
          exp.id === expenseId ? { ...exp, status: decision } : exp
        )
      )
      setExpenseApprovals((prev) => {
        const exists = prev.some((ap) => ap.expenseId === expenseId)
        if (!exists) {
          return [
            {
              id: createId("eap"),
              companyId,
              expenseId,
              approverId,
              approverName,
              decision,
              comments: noteText,
              decidedAt: now,
            },
            ...prev,
          ]
        }
        return prev.map((ap) =>
          ap.expenseId === expenseId
            ? {
                ...ap,
                approverId,
                approverName,
                decision,
                comments: noteText,
                decidedAt: now,
              }
            : ap
        )
      })
    },
    [expenses, expenseApprovalRules]
  )

  const payExpense = React.useCallback(
    ({
      companyId,
      expenseId,
      accountId,
      amount,
      paymentDate,
      paymentMethod,
      referenceNo,
      paidByName,
    }: {
      companyId: string
      expenseId: string
      accountId: string
      amount: number
      paymentDate: string
      paymentMethod: FinancialPaymentMethod
      referenceNo: string
      paidByName: string
    }) => {
      const target = expenses.find(
        (exp) => exp.id === expenseId && exp.companyId === companyId
      )
      if (!target) {
        throw new Error("Expense record not found.")
      }
      if (target.status !== "Approved" && target.status !== "Partially Paid") {
        throw new Error("Expense must be Approved before payment is processed.")
      }
      const payAmt = roundMoney(amount)
      if (!Number.isFinite(payAmt) || payAmt <= 0) {
        throw new Error("Payment amount must be greater than zero.")
      }
      if (payAmt > target.remainingAmount) {
        throw new Error(
          `Payment exceeds remaining expense balance (${target.remainingAmount.toFixed(2)}).`
        )
      }

      const now = new Date().toISOString()
      const epayId = createId("epay")
      const txId = createId("ftx")
      const nextPaid = roundMoney(target.paidAmount + payAmt)
      const nextRemaining = roundMoney(Math.max(0, target.amount - nextPaid))
      const nextStatus = nextRemaining <= 0 ? "Paid" : "Partially Paid"

      const tx: FinancialTransactionRecord = {
        id: txId,
        companyId,
        accountId,
        transactionType: "Expense",
        direction: "Debit",
        amount: payAmt,
        transactionDate: paymentDate,
        paymentMethod,
        sourceType: "ExpensePayment",
        sourceId: epayId,
        clientId: null,
        projectId: target.projectId,
        reversedTransactionId: null,
        status: "Posted",
        notes: `Expense payout (${nextStatus}) for ${target.title}`,
        createdByName: paidByName,
        createdAt: now,
      }

      const payment: ExpensePaymentRecord = {
        id: epayId,
        companyId,
        expenseId,
        accountId,
        financialTransactionId: txId,
        amount: payAmt,
        paymentDate,
        paymentMethod,
        referenceNo: referenceNo.trim(),
        paidByName,
        createdAt: now,
      }

      setTransactions((prev) => [tx, ...prev])
      setExpensePayments((prev) => [payment, ...prev])
      setExpenses((prev) =>
        prev.map((exp) =>
          exp.id === expenseId
            ? {
                ...exp,
                paidAmount: nextPaid,
                remainingAmount: nextRemaining,
                status: nextStatus,
              }
            : exp
        )
      )
      setPaymentAccounts((prev) =>
        prev.map((acct) =>
          acct.id === accountId && acct.companyId === companyId
            ? {
                ...acct,
                currentBalance: roundMoney(acct.currentBalance - payAmt),
              }
            : acct
        )
      )
    },
    [expenses]
  )

  const createQuotation = React.useCallback(
    (input: CreateQuotationOrInvoiceInput): QuotationRecord => {
      if (!input.clientId) {
        throw new Error("Client selection is required for a quotation.")
      }
      if (input.items.length === 0) {
        throw new Error("Add at least one line item.")
      }

      const lineItems: DocumentLineItem[] = input.items.map((item) => ({
        id: createId("qli"),
        serviceId: item.serviceId ?? null,
        description: item.description.trim() || "Service Line",
        quantity: Math.max(1, item.quantity),
        unitPrice: Math.max(0, item.unitPrice),
        lineTotal: roundMoney(
          Math.max(1, item.quantity) * Math.max(0, item.unitPrice)
        ),
      }))
      const totals = calculateDocumentTotals(
        lineItems,
        input.taxAmount,
        input.discountAmount
      )
      const quotationNumber = generateNextDocumentNumber(
        `QUO-${input.companyCode}`,
        quotations
          .filter((q) => q.companyId === input.companyId)
          .map((q) => q.quotationNumber)
      )

      const record: QuotationRecord = {
        id: createId("quo"),
        companyId: input.companyId,
        quotationNumber,
        clientId: input.clientId,
        projectId: input.projectId ?? null,
        issueDate: input.issueDate,
        validUntil: input.secondDate,
        items: lineItems,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        discountAmount: totals.discountAmount,
        totalAmount: totals.totalAmount,
        status: "Draft",
        convertedInvoiceId: null,
        notes: input.notes.trim(),
        createdAt: new Date().toISOString(),
      }

      setQuotations((prev) => [record, ...prev])
      return record
    },
    [quotations]
  )

  const updateQuotationStatus = React.useCallback(
    (companyId: string, quotationId: string, status: QuotationStatus) => {
      setQuotations((prev) =>
        prev.map((q) =>
          q.id === quotationId && q.companyId === companyId
            ? q.status === "Converted"
              ? q
              : { ...q, status }
            : q
        )
      )
    },
    []
  )

  const convertQuotationToInvoice = React.useCallback(
    (
      companyId: string,
      companyCode: string,
      quotationId: string,
      dueDate: string
    ): InvoiceRecord => {
      const quotation = quotations.find(
        (q) => q.id === quotationId && q.companyId === companyId
      )
      if (!quotation) {
        throw new Error("Quotation not found.")
      }
      if (quotation.convertedInvoiceId || quotation.status === "Converted") {
        throw new Error(
          "This quotation has already been converted to an invoice."
        )
      }
      if (quotation.status !== "Accepted") {
        throw new Error(
          "Only Accepted quotations can be converted into an invoice."
        )
      }

      const invoiceNumber = generateNextDocumentNumber(
        `INV-${companyCode}`,
        invoices
          .filter((i) => i.companyId === companyId)
          .map((i) => i.invoiceNumber)
      )

      const now = new Date().toISOString()
      const invoice: InvoiceRecord = {
        id: createId("inv"),
        companyId,
        invoiceNumber,
        clientId: quotation.clientId,
        projectId: quotation.projectId,
        quotationId: quotation.id,
        issueDate: now.slice(0, 10),
        dueDate: dueDate || now.slice(0, 10),
        items: quotation.items.map((item) => ({
          ...item,
          id: createId("ili"),
        })),
        subtotal: quotation.subtotal,
        taxAmount: quotation.taxAmount,
        discountAmount: quotation.discountAmount,
        totalAmount: quotation.totalAmount,
        paidAmount: 0,
        balanceDue: quotation.totalAmount,
        status: "Unpaid",
        notes: quotation.notes || `Converted from ${quotation.quotationNumber}`,
        createdAt: now,
      }

      // Converting an accepted quotation creates an Unpaid Invoice ONLY (no Cash Income ledger tx).
      setInvoices((prev) => [invoice, ...prev])
      setQuotations((prev) =>
        prev.map((q) =>
          q.id === quotationId
            ? {
                ...q,
                status: "Converted",
                convertedInvoiceId: invoice.id,
              }
            : q
        )
      )
      return invoice
    },
    [quotations, invoices]
  )

  const createInvoice = React.useCallback(
    (
      input: CreateQuotationOrInvoiceInput & { status?: InvoiceStatus }
    ): InvoiceRecord => {
      if (!input.clientId) {
        throw new Error("Client selection is required for an invoice.")
      }
      if (input.items.length === 0) {
        throw new Error("Add at least one line item.")
      }

      const lineItems: DocumentLineItem[] = input.items.map((item) => ({
        id: createId("ili"),
        serviceId: item.serviceId ?? null,
        description: item.description.trim() || "Service Line",
        quantity: Math.max(1, item.quantity),
        unitPrice: Math.max(0, item.unitPrice),
        lineTotal: roundMoney(
          Math.max(1, item.quantity) * Math.max(0, item.unitPrice)
        ),
      }))
      const totals = calculateDocumentTotals(
        lineItems,
        input.taxAmount,
        input.discountAmount
      )
      const invoiceNumber = generateNextDocumentNumber(
        `INV-${input.companyCode}`,
        invoices
          .filter((i) => i.companyId === input.companyId)
          .map((i) => i.invoiceNumber)
      )

      const record: InvoiceRecord = {
        id: createId("inv"),
        companyId: input.companyId,
        invoiceNumber,
        clientId: input.clientId,
        projectId: input.projectId ?? null,
        quotationId: null,
        issueDate: input.issueDate,
        dueDate: input.secondDate,
        items: lineItems,
        subtotal: totals.subtotal,
        taxAmount: totals.taxAmount,
        discountAmount: totals.discountAmount,
        totalAmount: totals.totalAmount,
        paidAmount: 0,
        balanceDue: totals.totalAmount,
        status: input.status ?? "Draft",
        notes: input.notes.trim(),
        createdAt: new Date().toISOString(),
      }

      // Issuing an invoice never records Cash Income until payment is actually received.
      setInvoices((prev) => [record, ...prev])
      return record
    },
    [invoices]
  )

  const issueDraftInvoice = React.useCallback(
    (companyId: string, invoiceId: string) => {
      setInvoices((prev) =>
        prev.map((inv) =>
          inv.id === invoiceId &&
          inv.companyId === companyId &&
          inv.status === "Draft"
            ? { ...inv, status: "Unpaid" }
            : inv
        )
      )
    },
    []
  )

  const recordClientPayment = React.useCallback(
    ({
      companyId,
      companyCode,
      clientId,
      accountId,
      amount,
      paymentDate,
      paymentMethod,
      referenceNo,
      allocations,
      notes,
      actorName,
    }: {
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
    }): ClientPaymentRecord => {
      const totalPayment = roundMoney(amount)
      if (!Number.isFinite(totalPayment) || totalPayment <= 0) {
        throw new Error("Client payment amount must be positive.")
      }

      const validAllocs = allocations
        .map((a) => ({
          invoiceId: a.invoiceId,
          amount: roundMoney(a.amount),
        }))
        .filter((a) => a.amount > 0)

      const allocatedTotal = roundMoney(
        validAllocs.reduce((sum, a) => sum + a.amount, 0)
      )
      if (allocatedTotal > totalPayment) {
        throw new Error(
          "Total invoice allocations cannot exceed the received payment amount."
        )
      }

      let primaryProjectId: string | null = null
      for (const alloc of validAllocs) {
        const inv = invoices.find(
          (i) => i.id === alloc.invoiceId && i.companyId === companyId
        )
        if (!inv) {
          throw new Error("Allocated invoice not found in this company.")
        }
        if (inv.clientId !== clientId) {
          throw new Error(
            `Invoice ${inv.invoiceNumber} belongs to a different client.`
          )
        }
        if (
          inv.status !== "Unpaid" &&
          inv.status !== "Partially Paid" &&
          inv.status !== "Overdue"
        ) {
          throw new Error(
            `Invoice ${inv.invoiceNumber} is ${inv.status} and cannot accept payment allocation.`
          )
        }
        if (alloc.amount > inv.balanceDue) {
          throw new Error(
            `Allocation (${alloc.amount.toFixed(2)}) exceeds ${inv.invoiceNumber} balance (${inv.balanceDue.toFixed(2)}).`
          )
        }
        if (!primaryProjectId && inv.projectId) {
          primaryProjectId = inv.projectId
        }
      }

      const now = new Date().toISOString()
      const paymentId = createId("cpay")
      const txId = createId("ftx")
      const paymentNumber = generateNextDocumentNumber(
        `PAY-${companyCode}`,
        clientPayments
          .filter((p) => p.companyId === companyId)
          .map((p) => p.paymentNumber)
      )

      // Exactly ONE canonical Credit financial transaction for the payment receipt;
      // invoice allocations NEVER create additional income transactions.
      const tx: FinancialTransactionRecord = {
        id: txId,
        companyId,
        accountId,
        transactionType: "Income",
        direction: "Credit",
        amount: totalPayment,
        transactionDate: paymentDate,
        paymentMethod,
        sourceType: "ClientPayment",
        sourceId: paymentId,
        clientId,
        projectId: primaryProjectId,
        reversedTransactionId: null,
        status: "Posted",
        notes:
          notes.trim() ||
          `Client receipt ${paymentNumber} (${validAllocs.length} invoice allocation(s))`,
        createdByName: actorName,
        createdAt: now,
      }

      const payment: ClientPaymentRecord = {
        id: paymentId,
        companyId,
        paymentNumber,
        clientId,
        accountId,
        financialTransactionId: txId,
        amount: totalPayment,
        allocatedAmount: allocatedTotal,
        unallocatedAmount: roundMoney(totalPayment - allocatedTotal),
        paymentDate,
        paymentMethod,
        referenceNo: referenceNo.trim(),
        notes: notes.trim(),
        createdAt: now,
      }

      const allocRows: PaymentAllocationRecord[] = validAllocs.map((alloc) => ({
        id: createId("pal"),
        companyId,
        paymentId,
        invoiceId: alloc.invoiceId,
        allocatedAmount: alloc.amount,
        createdAt: now,
      }))

      setTransactions((prev) => [tx, ...prev])
      setClientPayments((prev) => [payment, ...prev])
      if (allocRows.length > 0) {
        setPaymentAllocations((prev) => [...allocRows, ...prev])
        setInvoices((prev) =>
          prev.map((inv) => {
            const matched = validAllocs.find((a) => a.invoiceId === inv.id)
            if (!matched) return inv
            const nextPaid = roundMoney(inv.paidAmount + matched.amount)
            const nextBalance = roundMoney(Math.max(0, inv.totalAmount - nextPaid))
            const nextStatus: InvoiceStatus =
              nextBalance <= 0 ? "Paid" : "Partially Paid"
            return {
              ...inv,
              paidAmount: nextPaid,
              balanceDue: nextBalance,
              status: nextStatus,
            }
          })
        )
      }

      setPaymentAccounts((prev) =>
        prev.map((acct) =>
          acct.id === accountId && acct.companyId === companyId
            ? {
                ...acct,
                currentBalance: roundMoney(acct.currentBalance + totalPayment),
              }
            : acct
        )
      )

      return payment
    },
    [invoices, clientPayments]
  )

  const saveSalaryStructure = React.useCallback(
    (input: SaveSalaryStructureInput): SalaryStructureRecord => {
      if (!input.membershipId) {
        throw new Error("Employee membership is required.")
      }
      if (input.id) {
        let updated: SalaryStructureRecord | null = null
        setSalaryStructures((prev) =>
          prev.map((row) => {
            if (row.id !== input.id || row.companyId !== input.companyId) {
              return row
            }
            updated = {
              ...row,
              salaryType: input.salaryType,
              baseAmount: roundMoney(input.baseAmount),
              dailyRate: roundMoney(input.dailyRate),
              hourlyRate: roundMoney(input.hourlyRate),
              effectiveFrom: input.effectiveFrom,
            }
            return updated
          })
        )
        if (!updated) {
          throw new Error("Salary structure not found.")
        }
        return updated
      }

      const created: SalaryStructureRecord = {
        id: createId("sal"),
        companyId: input.companyId,
        membershipId: input.membershipId,
        salaryType: input.salaryType,
        baseAmount: roundMoney(input.baseAmount),
        dailyRate: roundMoney(input.dailyRate),
        hourlyRate: roundMoney(input.hourlyRate),
        effectiveFrom: input.effectiveFrom,
        effectiveTo: null,
        isActive: true,
      }

      setSalaryStructures((prev) => [
        created,
        ...prev.map((row) =>
          row.companyId === input.companyId &&
          row.membershipId === input.membershipId &&
          row.isActive
            ? { ...row, isActive: false, effectiveTo: input.effectiveFrom }
            : row
        ),
      ])
      return created
    },
    []
  )

  const prepareMonthlyPayroll = React.useCallback(
    ({
      companyId,
      companyCode,
      periodMonth,
      isAdjustmentRun = false,
      preparedById,
      preparedByName,
      notes = "",
    }: {
      companyId: string
      companyCode: string
      periodMonth: string
      isAdjustmentRun?: boolean
      preparedById: string
      preparedByName: string
      notes?: string
    }): PayrollRunRecord => {
      const normalizedMonth =
        periodMonth.length === 7 ? `${periodMonth}-01` : periodMonth

      if (!isAdjustmentRun) {
        const duplicate = payrollRuns.find(
          (r) =>
            r.companyId === companyId &&
            !r.isAdjustmentRun &&
            r.periodMonth.slice(0, 7) === normalizedMonth.slice(0, 7) &&
            r.status !== "Rejected"
        )
        if (duplicate) {
          throw new Error(
            `Regular payroll ${duplicate.runCode} already exists for ${normalizedMonth.slice(0, 7)}. Enable Adjustment Run if issuing a correction.`
          )
        }
      }

      const activeMembers = staff.filter(
        (m) => m.companyId === companyId && m.isActiveMember
      )
      if (activeMembers.length === 0) {
        throw new Error("No active employees found for this company.")
      }

      const runId = createId("prun")
      const runCode = generateNextDocumentNumber(
        `PRL-${companyCode}`,
        payrollRuns
          .filter((r) => r.companyId === companyId)
          .map((r) => r.runCode)
      )

      const newItems: PayrollItemRecord[] = []
      const commissionsToLink: string[] = []
      const bonusesToLink: string[] = []

      let totalGross = 0
      let totalDeductions = 0
      let totalNet = 0

      for (const member of activeMembers) {
        const structure = salaryStructures.find(
          (s) =>
            s.companyId === companyId &&
            s.membershipId === member.id &&
            s.isActive
        )

        // Include ONLY Approved commissions & bonuses not already linked to a payroll run
        const memberCommissions = commissionRecords.filter(
          (c) =>
            c.companyId === companyId &&
            c.membershipId === member.id &&
            c.status === "Approved" &&
            !c.payrollRunId
        )
        const memberBonuses = bonusRecords.filter(
          (b) =>
            b.companyId === companyId &&
            b.membershipId === member.id &&
            b.status === "Approved" &&
            !b.payrollRunId
        )

        const commissionTotal = roundMoney(
          memberCommissions.reduce((sum, c) => sum + c.amount, 0)
        )
        const bonusTotal = roundMoney(
          memberBonuses.reduce((sum, b) => sum + b.amount, 0)
        )

        if (!structure && commissionTotal === 0 && bonusTotal === 0) {
          continue
        }

        const fallbackStructure: SalaryStructureRecord = structure ?? {
          id: "none",
          companyId,
          membershipId: member.id,
          salaryType: "Commission Based",
          baseAmount: 0,
          dailyRate: 0,
          hourlyRate: 0,
          effectiveFrom: normalizedMonth,
          effectiveTo: null,
          isActive: true,
        }

        const calc = computeEmployeePayrollNumbers({
          structure: fallbackStructure,
          components: payrollComponents,
          approvedCommissionsTotal: commissionTotal,
          approvedBonusesTotal: bonusTotal,
          unitsWorked:
            fallbackStructure.salaryType === "Daily Wage"
              ? 22
              : fallbackStructure.salaryType === "Hourly"
                ? 160
                : 0,
        })

        const commissionIds = memberCommissions.map((c) => c.id)
        const bonusIds = memberBonuses.map((b) => b.id)
        commissionsToLink.push(...commissionIds)
        bonusesToLink.push(...bonusIds)

        totalGross = roundMoney(
          totalGross + calc.basicSalary + calc.allowances + calc.incentives
        )
        totalDeductions = roundMoney(totalDeductions + calc.deductions)
        totalNet = roundMoney(totalNet + calc.netPay)

        newItems.push({
          id: createId("pitem"),
          companyId,
          payrollRunId: runId,
          membershipId: member.id,
          salaryStructureId: structure?.id ?? null,
          basicSalary: calc.basicSalary,
          allowances: calc.allowances,
          incentives: calc.incentives,
          commissionAmount: commissionTotal,
          bonusAmount: bonusTotal,
          deductions: calc.deductions,
          paidLeaveAdjustment: 0,
          netPay: calc.netPay,
          includedCommissionIds: commissionIds,
          includedBonusIds: bonusIds,
          status: "Draft",
        })
      }

      if (newItems.length === 0) {
        throw new Error(
          "No active salary structures or approved unlinked incentives found to calculate payroll."
        )
      }

      const run: PayrollRunRecord = {
        id: runId,
        companyId,
        runCode,
        periodMonth: normalizedMonth,
        isAdjustmentRun,
        status: "Pending CEO Approval",
        totalGross,
        totalDeductions,
        totalNet,
        preparedById,
        preparedByName,
        approvedById: null,
        approvedByName: null,
        approvedAt: null,
        notes:
          notes.trim() ||
          `${normalizedMonth.slice(0, 7)} payroll awaiting Company CEO review.`,
        createdAt: new Date().toISOString(),
      }

      setPayrollRuns((prev) => [run, ...prev])
      setPayrollItems((prev) => [...newItems, ...prev])

      // Lock included commissions & bonuses in PerformanceContext to prevent duplicate inclusion
      for (const cid of commissionsToLink) {
        linkIncentiveToPayroll(companyId, "Commission", cid, runId)
      }
      for (const bid of bonusesToLink) {
        linkIncentiveToPayroll(companyId, "Bonus", bid, runId)
      }

      return run
    },
    [
      payrollRuns,
      staff,
      salaryStructures,
      commissionRecords,
      bonusRecords,
      payrollComponents,
      linkIncentiveToPayroll,
    ]
  )

  const approvePayrollRun = React.useCallback(
    ({
      companyId,
      runId,
      decision,
      approverId,
      approverName,
    }: {
      companyId: string
      runId: string
      decision: "Approved" | "Rejected"
      approverId: string
      approverName: string
    }) => {
      const target = payrollRuns.find(
        (r) => r.id === runId && r.companyId === companyId
      )
      if (!target) {
        throw new Error("Payroll run not found.")
      }
      if (
        target.status !== "Pending CEO Approval" &&
        target.status !== "Draft"
      ) {
        throw new Error("Payroll run is not awaiting CEO approval.")
      }
      if (target.preparedById === approverId) {
        throw new Error(
          "Self-approval blocked: the preparer cannot grant CEO payroll approval."
        )
      }

      const now = new Date().toISOString()
      setPayrollRuns((prev) =>
        prev.map((r) =>
          r.id === runId
            ? {
                ...r,
                status: decision,
                approvedById: approverId,
                approvedByName: approverName,
                approvedAt: now,
              }
            : r
        )
      )

      if (decision === "Approved") {
        setPayrollItems((prev) =>
          prev.map((item) =>
            item.payrollRunId === runId ? { ...item, status: "Approved" } : item
          )
        )
      }
    },
    [payrollRuns]
  )

  const processSalaryPayment = React.useCallback(
    ({
      companyId,
      payrollItemId,
      accountId,
      paymentDate,
      paymentMethod,
      referenceNo,
      paidByName,
    }: {
      companyId: string
      payrollItemId: string
      accountId: string
      paymentDate: string
      paymentMethod: FinancialPaymentMethod
      referenceNo: string
      paidByName: string
    }): SalaryPaymentRecord => {
      const item = payrollItems.find(
        (pi) => pi.id === payrollItemId && pi.companyId === companyId
      )
      if (!item) {
        throw new Error("Payroll item not found.")
      }
      const run = payrollRuns.find(
        (r) => r.id === item.payrollRunId && r.companyId === companyId
      )
      if (!run) {
        throw new Error("Parent payroll run not found.")
      }
      if (run.status !== "Approved" && run.status !== "Processing") {
        throw new Error(
          "CEO approval is mandatory before Finance Staff can process salary payments."
        )
      }
      if (item.status === "Paid") {
        throw new Error(
          "Salary payment has already been recorded for this employee item."
        )
      }

      const now = new Date().toISOString()
      const spayId = createId("spay")
      const txId = createId("ftx")

      const tx: FinancialTransactionRecord = {
        id: txId,
        companyId,
        accountId,
        transactionType: "Payroll",
        direction: "Debit",
        amount: item.netPay,
        transactionDate: paymentDate,
        paymentMethod,
        sourceType: "SalaryPayment",
        sourceId: spayId,
        clientId: null,
        projectId: null,
        reversedTransactionId: null,
        status: "Posted",
        notes: `Salary payout for ${run.runCode} (${referenceNo || spayId})`,
        createdByName: paidByName,
        createdAt: now,
      }

      const payment: SalaryPaymentRecord = {
        id: spayId,
        companyId,
        payrollRunId: run.id,
        payrollItemId: item.id,
        membershipId: item.membershipId,
        accountId,
        financialTransactionId: txId,
        amount: item.netPay,
        paymentDate,
        paymentMethod,
        referenceNo: referenceNo.trim(),
        paidByName,
        createdAt: now,
      }

      setTransactions((prev) => [tx, ...prev])
      setSalaryPayments((prev) => [payment, ...prev])
      setPayrollItems((prev) =>
        prev.map((pi) =>
          pi.id === payrollItemId ? { ...pi, status: "Paid" } : pi
        )
      )
      setPaymentAccounts((prev) =>
        prev.map((acct) =>
          acct.id === accountId && acct.companyId === companyId
            ? {
                ...acct,
                currentBalance: roundMoney(acct.currentBalance - item.netPay),
              }
            : acct
        )
      )

      const siblingItems = payrollItems.filter((pi) => pi.payrollRunId === run.id)
      const allPaidNow = siblingItems.every(
        (pi) => pi.id === payrollItemId || pi.status === "Paid"
      )
      setPayrollRuns((prev) =>
        prev.map((r) =>
          r.id === run.id
            ? { ...r, status: allPaidNow ? "Paid" : "Processing" }
            : r
        )
      )

      // Mark included commissions and bonuses as Paid ONLY once the actual salary payment tx exists
      for (const cid of item.includedCommissionIds) {
        markIncentivePaid(companyId, "Commission", cid, spayId)
      }
      for (const bid of item.includedBonusIds) {
        markIncentivePaid(companyId, "Bonus", bid, spayId)
      }

      return payment
    },
    [payrollItems, payrollRuns, markIncentivePaid]
  )

  const addCategory = React.useCallback(
    (
      companyId: string,
      kind: "income" | "expense",
      name: string,
      description: string
    ) => {
      const cleanName = name.trim()
      if (!cleanName) {
        throw new Error("Category name is required.")
      }
      const next: FinanceCategoryRecord = {
        id: createId(kind === "income" ? "icat" : "ecat"),
        companyId,
        name: cleanName,
        description: description.trim(),
        isActive: true,
      }
      if (kind === "income") {
        setIncomeCategories((prev) => [next, ...prev])
      } else {
        setExpenseCategories((prev) => [next, ...prev])
      }
    },
    []
  )

  const addPaymentAccount = React.useCallback(
    ({
      companyId,
      accountName,
      accountType,
      currency,
      openingBalance,
    }: {
      companyId: string
      accountName: string
      accountType: "Cash" | "Bank" | "Digital Wallet"
      currency: string
      openingBalance: number
    }) => {
      const cleanName = accountName.trim()
      if (!cleanName) {
        throw new Error("Account name is required.")
      }
      const open = roundMoney(Math.max(0, openingBalance))
      const created: PaymentAccountRecord = {
        id: createId("acct"),
        companyId,
        accountName: cleanName,
        accountType,
        accountNumberMasked:
          accountType === "Cash"
            ? "CASH-NEW"
            : `•••• ${String(Math.floor(1000 + Math.random() * 8999))}`,
        currency: currency || "USD",
        openingBalance: open,
        currentBalance: open,
        isActive: true,
      }
      setPaymentAccounts((prev) => [...prev, created])
    },
    []
  )

  const value = React.useMemo<FinanceContextValue>(
    () => ({
      incomeCategories,
      expenseCategories,
      paymentAccounts,
      transactions,
      adjustments,
      incomeRecords,
      expenseApprovalRules,
      expenses,
      expenseApprovals,
      expensePayments,
      quotations,
      invoices,
      clientPayments,
      paymentAllocations,
      salaryStructures,
      payrollComponents,
      payrollRuns,
      payrollItems,
      salaryPayments,
      recordDirectIncome,
      reverseTransaction,
      submitExpense,
      reviewExpense,
      payExpense,
      createQuotation,
      updateQuotationStatus,
      convertQuotationToInvoice,
      createInvoice,
      issueDraftInvoice,
      recordClientPayment,
      saveSalaryStructure,
      prepareMonthlyPayroll,
      approvePayrollRun,
      processSalaryPayment,
      addCategory,
      addPaymentAccount,
    }),
    [
      incomeCategories,
      expenseCategories,
      paymentAccounts,
      transactions,
      adjustments,
      incomeRecords,
      expenseApprovalRules,
      expenses,
      expenseApprovals,
      expensePayments,
      quotations,
      invoices,
      clientPayments,
      paymentAllocations,
      salaryStructures,
      payrollComponents,
      payrollRuns,
      payrollItems,
      salaryPayments,
      recordDirectIncome,
      reverseTransaction,
      submitExpense,
      reviewExpense,
      payExpense,
      createQuotation,
      updateQuotationStatus,
      convertQuotationToInvoice,
      createInvoice,
      issueDraftInvoice,
      recordClientPayment,
      saveSalaryStructure,
      prepareMonthlyPayroll,
      approvePayrollRun,
      processSalaryPayment,
      addCategory,
      addPaymentAccount,
    ]
  )

  return (
    <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>
  )
}
