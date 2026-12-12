import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { CreditCard, Plus } from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import { FormDialog } from "@/components/dialogs"
import {
  DatePickerInput,
  NumberInput,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/hooks/use-auth"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { useFinance } from "@/hooks/use-finance"
import { useToast } from "@/hooks/use-toast"
import type { ExpenseRecord, FinancialPaymentMethod } from "@/types/finance"
import { FinanceSubNav } from "../components/FinanceSubNav"
import { formatMoney, getFinanceStatusVariant } from "../utils/formatters"

const PAYMENT_METHODS: FinancialPaymentMethod[] = [
  "Bank Transfer",
  "Card",
  "Cash",
  "UPI",
  "Cheque",
  "Online Gateway",
  "Other",
]

export const ExpensesPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const { staff } = useCrm()
  const { projects } = useDelivery()
  const {
    expenses,
    expenseCategories,
    paymentAccounts,
    submitExpense,
    payExpense,
  } = useFinance()
  const { success, error: toastError } = useToast()

  const companyExpenses = React.useMemo(
    () => expenses.filter((e) => e.companyId === activeCompany.id),
    [expenses, activeCompany.id]
  )
  const categories = React.useMemo(
    () =>
      expenseCategories.filter(
        (c) => c.companyId === activeCompany.id && c.isActive
      ),
    [expenseCategories, activeCompany.id]
  )
  const accounts = React.useMemo(
    () =>
      paymentAccounts.filter(
        (a) => a.companyId === activeCompany.id && a.isActive
      ),
    [paymentAccounts, activeCompany.id]
  )
  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )
  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )

  const [isSubmitOpen, setIsSubmitOpen] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [vendorName, setVendorName] = React.useState("")
  const [categoryId, setCategoryId] = React.useState("")
  const [projectId, setProjectId] = React.useState("")
  const [submitterId, setSubmitterId] = React.useState("")
  const [amount, setAmount] = React.useState("350")
  const [expenseDate, setExpenseDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [receiptFileName, setReceiptFileName] = React.useState("vendor-bill.pdf")
  const [notes, setNotes] = React.useState("")

  const [payTarget, setPayTarget] = React.useState<ExpenseRecord | null>(null)
  const [payAccountId, setPayAccountId] = React.useState("")
  const [payAmount, setPayAmount] = React.useState("0")
  const [payDate, setPayDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [payMethod, setPayMethod] =
    React.useState<FinancialPaymentMethod>("Bank Transfer")
  const [payRef, setPayRef] = React.useState("")

  const handleOpenSubmit = () => {
    setCategoryId(categories[0]?.id ?? "")
    setSubmitterId(companyStaff[0]?.id ?? user?.id ?? "stf-01")
    setTitle("")
    setVendorName("")
    setAmount("350")
    setNotes("")
    setIsSubmitOpen(true)
  }

  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault()
    const submitter = companyStaff.find((s) => s.id === submitterId)
    try {
      submitExpense({
        companyId: activeCompany.id,
        categoryId: categoryId || categories[0]?.id || "",
        projectId: projectId || null,
        submittedById: submitter?.id ?? submitterId,
        submittedByName: submitter?.name ?? user?.name ?? "Employee",
        title,
        vendorName,
        amount: Number(amount),
        expenseDate,
        receiptFileName,
        notes,
      })
      success("Expense submitted", "Routed to Expense Approvals queue.")
      setIsSubmitOpen(false)
    } catch (err) {
      toastError(
        "Expense submission failed",
        err instanceof Error ? err.message : "Invalid input"
      )
    }
  }

  const handleOpenPay = (row: ExpenseRecord) => {
    setPayTarget(row)
    setPayAccountId(accounts[0]?.id ?? "")
    setPayAmount(String(row.remainingAmount))
    setPayRef("")
  }

  const handleConfirmPay = (e: React.FormEvent) => {
    e.preventDefault()
    if (!payTarget) return
    try {
      payExpense({
        companyId: activeCompany.id,
        expenseId: payTarget.id,
        accountId: payAccountId || accounts[0]?.id || "",
        amount: Number(payAmount),
        paymentDate: payDate,
        paymentMethod: payMethod,
        referenceNo: payRef,
        paidByName: user?.name ?? "Finance Staff",
      })
      success(
        "Expense payment recorded",
        "Created canonical Debit transaction and updated remaining balance."
      )
      setPayTarget(null)
    } catch (err) {
      toastError(
        "Payment failed",
        err instanceof Error ? err.message : "Validation error"
      )
    }
  }

  const columns: DataTableColumn<ExpenseRecord>[] = [
    {
      id: "date",
      header: "Date",
      accessorKey: "expenseDate",
      sortable: true,
    },
    {
      id: "title",
      header: "Expense / Vendor",
      cell: (row) => (
        <div>
          <div className="font-medium">{row.title}</div>
          <div className="text-xs text-muted-foreground">
            {row.vendorName} · By {row.submittedByName}
          </div>
        </div>
      ),
    },
    {
      id: "category",
      header: "Category",
      cell: (row) =>
        categories.find((c) => c.id === row.categoryId)?.name ?? "Expense",
    },
    {
      id: "amount",
      header: "Total",
      accessorKey: "amount",
      align: "right",
      cell: (row) => formatMoney(row.amount, activeCompany.currency),
    },
    {
      id: "remaining",
      header: "Remaining",
      accessorKey: "remainingAmount",
      align: "right",
      cell: (row) => (
        <span className="font-medium">
          {formatMoney(row.remainingAmount, activeCompany.currency)}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <StatusBadge
          status={row.status}
          variant={getFinanceStatusVariant(row.status)}
          label={row.status}
        />
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Expenses & Payouts"
        description={`Track vendor expenses, partial payouts, and receipts for ${activeCompany.name}. Expenses require approval before cash disbursement.`}
        breadcrumbs={[
          { label: "Finance", href: "/finance" },
          { label: "Expenses" },
        ]}
        actions={
          <Button size="sm" onClick={handleOpenSubmit}>
            <Plus className="mr-1.5 h-4 w-4" />
            Submit Expense
          </Button>
        }
      />

      <FinanceSubNav section="finance" />

      {companyExpenses.length === 0 ? (
        <EmptyState
          title="No expenses recorded"
          description="Submit an expense claim or vendor bill for approval and partial or full settlement."
          actionLabel="Submit Expense"
          onAction={handleOpenSubmit}
        />
      ) : (
        <DataTable
          data={companyExpenses}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search expense title or vendor..."
          actions={[
            {
              label: "Record Partial / Full Payment",
              icon: CreditCard,
              disabled: (row) =>
                row.status !== "Approved" && row.status !== "Partially Paid",
              onClick: handleOpenPay,
            },
          ]}
        />
      )}

      <FormDialog
        open={isSubmitOpen}
        onOpenChange={setIsSubmitOpen}
        title="Submit Expense Claim / Bill"
        description="Starts in Pending Approval status. Anti-self-approval prevents the submitter from approving their own claim."
        submitLabel="Submit for Approval"
        onSubmit={handleCreateExpense}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            label="Expense Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Figma Enterprise Renewal"
            required
          />
          <TextInput
            label="Vendor Name"
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
            placeholder="Figma Inc"
            required
          />
          <SelectInput
            label="Expense Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            required
          />
          <SelectInput
            label="Submitted By"
            value={submitterId}
            onChange={(e) => setSubmitterId(e.target.value)}
            options={
              companyStaff.length > 0
                ? companyStaff.map((s) => ({
                    value: s.id,
                    label: `${s.name} (${s.role})`,
                  }))
                : [{ value: "stf-01", label: user?.name ?? "Staff Member" }]
            }
          />
          <NumberInput
            label="Amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            min={0.01}
            step="0.01"
            required
          />
          <DatePickerInput
            label="Expense Date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
          />
          <SelectInput
            label="Project (Optional)"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            options={[
              { value: "", label: "Overhead / General" },
              ...companyProjects.map((p) => ({
                value: p.id,
                label: `${p.projectCode} — ${p.projectName}`,
              })),
            ]}
          />
          <TextInput
            label="Receipt Filename"
            value={receiptFileName}
            onChange={(e) => setReceiptFileName(e.target.value)}
          />
        </div>
        <TextareaInput
          label="Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Justification or cost center..."
        />
      </FormDialog>

      <FormDialog
        open={Boolean(payTarget)}
        onOpenChange={(open) => !open && setPayTarget(null)}
        title={`Pay Approved Expense${payTarget ? `: ${payTarget.title}` : ""}`}
        description={
          payTarget
            ? `Remaining balance due: ${formatMoney(payTarget.remainingAmount, activeCompany.currency)}`
            : undefined
        }
        submitLabel="Confirm Payment"
        onSubmit={handleConfirmPay}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            label="Source Payment Account"
            value={payAccountId}
            onChange={(e) => setPayAccountId(e.target.value)}
            options={accounts.map((a) => ({
              value: a.id,
              label: `${a.accountName} (${formatMoney(a.currentBalance, a.currency)})`,
            }))}
            required
          />
          <NumberInput
            label="Payment Amount (Partial or Full)"
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            min={0.01}
            max={payTarget?.remainingAmount}
            step="0.01"
            required
          />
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
            options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))}
          />
          <TextInput
            label="Reference No."
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
            placeholder="BANK-UTR-8841"
            containerClassName="sm:col-span-2"
          />
        </div>
      </FormDialog>
    </div>
  )
}
