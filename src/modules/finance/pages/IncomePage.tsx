import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Plus, RotateCcw } from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import { ConfirmDialog, FormDialog } from "@/components/dialogs"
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
import { useDelivery } from "@/hooks/use-delivery"
import { useFinance } from "@/hooks/use-finance"
import { useToast } from "@/hooks/use-toast"
import type { FinancialPaymentMethod, IncomeRecord } from "@/types/finance"
import { FinanceSubNav } from "../components/FinanceSubNav"
import { formatMoney, getFinanceStatusVariant } from "../utils/formatters"

const PAYMENT_METHODS: FinancialPaymentMethod[] = [
  "Bank Transfer",
  "Cash",
  "Card",
  "UPI",
  "Cheque",
  "Online Gateway",
  "Other",
]

export const IncomePage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const { clients, projects } = useDelivery()
  const {
    incomeRecords,
    incomeCategories,
    paymentAccounts,
    recordDirectIncome,
    reverseTransaction,
  } = useFinance()
  const { success, error: toastError } = useToast()

  const companyIncome = React.useMemo(
    () => incomeRecords.filter((r) => r.companyId === activeCompany.id),
    [incomeRecords, activeCompany.id]
  )
  const categories = React.useMemo(
    () =>
      incomeCategories.filter(
        (c) => c.companyId === activeCompany.id && c.isActive
      ),
    [incomeCategories, activeCompany.id]
  )
  const accounts = React.useMemo(
    () =>
      paymentAccounts.filter(
        (a) => a.companyId === activeCompany.id && a.isActive
      ),
    [paymentAccounts, activeCompany.id]
  )
  const companyClients = React.useMemo(
    () => clients.filter((c) => c.companyId === activeCompany.id),
    [clients, activeCompany.id]
  )
  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )

  const [isOpen, setIsOpen] = React.useState(false)
  const [categoryId, setCategoryId] = React.useState("")
  const [accountId, setAccountId] = React.useState("")
  const [clientId, setClientId] = React.useState("")
  const [projectId, setProjectId] = React.useState("")
  const [amount, setAmount] = React.useState("1000")
  const [receivedDate, setReceivedDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [paymentMethod, setPaymentMethod] =
    React.useState<FinancialPaymentMethod>("Bank Transfer")
  const [referenceNo, setReferenceNo] = React.useState("")
  const [notes, setNotes] = React.useState("")

  const [reverseTarget, setReverseTarget] = React.useState<IncomeRecord | null>(
    null
  )
  const [reverseReason, setReverseReason] = React.useState(
    "Entry posted to wrong date or account"
  )

  const handleOpenCreate = () => {
    setCategoryId(categories[0]?.id ?? "")
    setAccountId(accounts[0]?.id ?? "")
    setClientId("")
    setProjectId("")
    setAmount("1000")
    setReferenceNo("")
    setNotes("")
    setIsOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      recordDirectIncome({
        companyId: activeCompany.id,
        categoryId: categoryId || categories[0]?.id || "",
        accountId: accountId || accounts[0]?.id || "",
        clientId: clientId || null,
        projectId: projectId || null,
        amount: Number(amount),
        receivedDate,
        paymentMethod,
        referenceNo,
        notes,
        actorName: user?.name ?? "Finance Staff",
      })
      success("Income recorded", "Posted credit entry to canonical ledger.")
      setIsOpen(false)
    } catch (err) {
      toastError(
        "Unable to record income",
        err instanceof Error ? err.message : "Validation error"
      )
    }
  }

  const handleConfirmReverse = () => {
    if (!reverseTarget) return
    try {
      reverseTransaction(
        activeCompany.id,
        reverseTarget.financialTransactionId,
        reverseReason,
        user?.name ?? "Finance Staff"
      )
      success(
        "Transaction reversed",
        "Created an offsetting reversal transaction in the cash ledger."
      )
      setReverseTarget(null)
    } catch (err) {
      toastError(
        "Reversal blocked",
        err instanceof Error ? err.message : "Failed"
      )
    }
  }

  const columns: DataTableColumn<IncomeRecord>[] = [
    {
      id: "date",
      header: "Date",
      accessorKey: "receivedDate",
      sortable: true,
    },
    {
      id: "category",
      header: "Category",
      cell: (row) =>
        categories.find((c) => c.id === row.categoryId)?.name ?? "Direct Income",
    },
    {
      id: "client",
      header: "Client / Project",
      cell: (row) => {
        const client = companyClients.find((c) => c.id === row.clientId)
        const project = companyProjects.find((p) => p.id === row.projectId)
        return (
          <div className="text-xs">
            <div className="font-medium">{client?.clientName ?? "—"}</div>
            {project && (
              <div className="text-muted-foreground">{project.projectName}</div>
            )}
          </div>
        )
      },
    },
    {
      id: "account",
      header: "Account",
      cell: (row) =>
        accounts.find((a) => a.id === row.accountId)?.accountName ??
        row.accountId,
    },
    {
      id: "amount",
      header: "Amount",
      accessorKey: "amount",
      sortable: true,
      align: "right",
      cell: (row) => (
        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
          {formatMoney(row.amount, activeCompany.currency)}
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
        title="Income Ledger"
        description={`Record direct cash or bank receipts for ${activeCompany.name}. Client invoice settlements are recorded in Client Payments without duplicate income entries.`}
        breadcrumbs={[
          { label: "Finance", href: "/finance" },
          { label: "Income" },
        ]}
        actions={
          <Button size="sm" onClick={handleOpenCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Record Direct Income
          </Button>
        }
      />

      <FinanceSubNav section="finance" />

      {companyIncome.length === 0 ? (
        <EmptyState
          title="No direct income recorded yet"
          description="Record direct cash or bank income here, or settle client invoices under Client Payments."
          actionLabel="Record Direct Income"
          onAction={handleOpenCreate}
        />
      ) : (
        <DataTable
          data={companyIncome}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search notes or reference..."
          actions={[
            {
              label: "Reverse Entry",
              icon: RotateCcw,
              variant: "destructive",
              disabled: (row) => row.status === "Reversed",
              onClick: (row) => setReverseTarget(row),
            },
          ]}
        />
      )}

      <FormDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title="Record Direct Income"
        description="Creates one canonical Credit entry in financial_transactions."
        submitLabel="Post Income"
        onSubmit={handleSubmit}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            label="Income Category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            required
          />
          <SelectInput
            label="Deposit Account"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            options={accounts.map((a) => ({
              value: a.id,
              label: `${a.accountName} (${formatMoney(a.currentBalance, a.currency)})`,
            }))}
            required
          />
          <NumberInput
            label="Amount Received"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            min={0.01}
            step="0.01"
            required
          />
          <DatePickerInput
            label="Received Date"
            value={receivedDate}
            onChange={(e) => setReceivedDate(e.target.value)}
            required
          />
          <SelectInput
            label="Payment Method"
            value={paymentMethod}
            onChange={(e) =>
              setPaymentMethod(e.target.value as FinancialPaymentMethod)
            }
            options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))}
          />
          <TextInput
            label="Reference / Bank Tx ID"
            value={referenceNo}
            onChange={(e) => setReferenceNo(e.target.value)}
            placeholder="TXN-99201"
          />
          <SelectInput
            label="Client (Optional)"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            options={[
              { value: "", label: "None / General" },
              ...companyClients.map((c) => ({
                value: c.id,
                label: c.clientName,
              })),
            ]}
          />
          <SelectInput
            label="Project (Optional)"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            options={[
              { value: "", label: "None" },
              ...companyProjects.map((p) => ({
                value: p.id,
                label: `${p.projectCode} — ${p.projectName}`,
              })),
            ]}
          />
        </div>
        <TextareaInput
          label="Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Describe receipt details..."
        />
      </FormDialog>

      <ConfirmDialog
        open={Boolean(reverseTarget)}
        onOpenChange={(open) => !open && setReverseTarget(null)}
        title="Reverse Financial Transaction?"
        variant="destructive"
        confirmLabel="Post Reversal Entry"
        description={
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Completed financial transactions are never deleted. Reversing posts
              an offsetting Debit ledger transaction and restores the account
              balance.
            </p>
            <TextInput
              label="Reversal Reason"
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              required
            />
          </div>
        }
        onConfirm={handleConfirmReverse}
      />
    </div>
  )
}
