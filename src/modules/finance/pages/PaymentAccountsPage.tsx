import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Landmark, Plus, RotateCcw } from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import { ConfirmDialog, FormDialog } from "@/components/dialogs"
import { NumberInput, SelectInput, TextInput } from "@/components/forms"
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
import { useFinance } from "@/hooks/use-finance"
import { useToast } from "@/hooks/use-toast"
import type { FinancialTransactionRecord } from "@/types/finance"
import { FinanceSubNav } from "../components/FinanceSubNav"
import { formatMoney, getFinanceStatusVariant } from "../utils/formatters"

export const PaymentAccountsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const {
    paymentAccounts,
    transactions,
    adjustments,
    addPaymentAccount,
    reverseTransaction,
  } = useFinance()
  const { success, error: toastError } = useToast()

  const companyAccounts = React.useMemo(
    () => paymentAccounts.filter((a) => a.companyId === activeCompany.id),
    [paymentAccounts, activeCompany.id]
  )
  const companyTx = React.useMemo(
    () => transactions.filter((tx) => tx.companyId === activeCompany.id),
    [transactions, activeCompany.id]
  )
  const companyAdjustments = React.useMemo(
    () => adjustments.filter((adj) => adj.companyId === activeCompany.id),
    [adjustments, activeCompany.id]
  )

  const [isAddOpen, setIsAddOpen] = React.useState(false)
  const [accountName, setAccountName] = React.useState("")
  const [accountType, setAccountType] = React.useState<
    "Cash" | "Bank" | "Digital Wallet"
  >("Bank")
  const [openingBalance, setOpeningBalance] = React.useState("0")

  const [reverseTarget, setReverseTarget] =
    React.useState<FinancialTransactionRecord | null>(null)
  const [reverseReason, setReverseReason] = React.useState(
    "Ledger correction / duplicate bank settlement"
  )

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      addPaymentAccount({
        companyId: activeCompany.id,
        accountName,
        accountType,
        currency: activeCompany.currency,
        openingBalance: Number(openingBalance) || 0,
      })
      success("Payment account added")
      setIsAddOpen(false)
      setAccountName("")
    } catch (err) {
      toastError(
        "Unable to add account",
        err instanceof Error ? err.message : "Error"
      )
    }
  }

  const handleConfirmReverse = () => {
    if (!reverseTarget) return
    try {
      reverseTransaction(
        activeCompany.id,
        reverseTarget.id,
        reverseReason,
        user?.name ?? "Finance Staff"
      )
      success(
        "Reversal posted",
        "Original transaction preserved; offsetting reversal row recorded."
      )
      setReverseTarget(null)
    } catch (err) {
      toastError(
        "Reversal blocked",
        err instanceof Error ? err.message : "Error"
      )
    }
  }

  const columns: DataTableColumn<FinancialTransactionRecord>[] = [
    {
      id: "date",
      header: "Date",
      accessorKey: "transactionDate",
      sortable: true,
    },
    {
      id: "source",
      header: "Source / Notes",
      cell: (row) => (
        <div>
          <div className="font-medium">{row.notes}</div>
          <div className="text-xs text-muted-foreground">
            {row.sourceType} ·{" "}
            {companyAccounts.find((a) => a.id === row.accountId)?.accountName ??
              row.accountId}
          </div>
        </div>
      ),
    },
    {
      id: "type",
      header: "Type",
      cell: (row) => `${row.transactionType} (${row.direction})`,
    },
    {
      id: "amount",
      header: "Amount",
      accessorKey: "amount",
      align: "right",
      cell: (row) => (
        <span
          className={
            row.direction === "Credit"
              ? "font-semibold text-emerald-700 dark:text-emerald-400"
              : "font-semibold text-rose-700 dark:text-rose-400"
          }
        >
          {row.direction === "Credit" ? "+" : "-"}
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
        title="Payment Accounts & Canonical Ledger"
        description={`Cash registers, bank accounts, and immutable financial_transactions ledger for ${activeCompany.name}. Completed transactions can only be reversed, never deleted.`}
        breadcrumbs={[
          { label: "Finance", href: "/finance" },
          { label: "Payment Accounts" },
        ]}
        actions={
          <Button size="sm" onClick={() => setIsAddOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Add Account
          </Button>
        }
      />

      <FinanceSubNav section="finance" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {companyAccounts.map((acct) => (
          <Card key={acct.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Landmark className="h-4 w-4 text-primary" />
                  {acct.accountName}
                </CardTitle>
                <StatusBadge
                  status={acct.accountType}
                  variant="outline"
                  label={acct.accountType}
                  showDot={false}
                />
              </div>
              <CardDescription>{acct.accountNumberMasked}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatMoney(acct.currentBalance, acct.currency)}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Opening: {formatMoney(acct.openingBalance, acct.currency)}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {companyTx.length === 0 ? (
        <EmptyState
          title="No canonical ledger entries yet"
          description="Transactions posted via Income, Expenses, Client Payments, or Payroll will appear here."
        />
      ) : (
        <DataTable
          data={companyTx}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search canonical ledger..."
          actions={[
            {
              label: "Post Reversal Adjustment",
              icon: RotateCcw,
              variant: "destructive",
              disabled: (row) =>
                row.status === "Reversed" || row.transactionType === "Reversal",
              onClick: (row) => setReverseTarget(row),
            },
          ]}
        />
      )}

      {companyAdjustments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Reversal & Adjustment Audit Log
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {companyAdjustments.map((adj) => (
              <div
                key={adj.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border p-2.5"
              >
                <span>
                  Reversed <strong>{adj.originalTransactionId}</strong> via{" "}
                  <strong>{adj.adjustmentTransactionId}</strong> — {adj.reason}
                </span>
                <span className="text-muted-foreground">
                  {formatMoney(adj.amount, activeCompany.currency)} ·{" "}
                  {adj.createdByName}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <FormDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        title="Add Cash / Bank Account"
        submitLabel="Create Account"
        size="md"
        onSubmit={handleCreateAccount}
      >
        <TextInput
          label="Account Name"
          value={accountName}
          onChange={(e) => setAccountName(e.target.value)}
          placeholder="Corporate Treasury Checking"
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            label="Account Type"
            value={accountType}
            onChange={(e) =>
              setAccountType(
                e.target.value as "Cash" | "Bank" | "Digital Wallet"
              )
            }
            options={[
              { value: "Bank", label: "Bank" },
              { value: "Cash", label: "Cash" },
              { value: "Digital Wallet", label: "Digital Wallet" },
            ]}
          />
          <NumberInput
            label="Opening Balance"
            value={openingBalance}
            min={0}
            step="0.01"
            onChange={(e) => setOpeningBalance(e.target.value)}
          />
        </div>
      </FormDialog>

      <ConfirmDialog
        open={Boolean(reverseTarget)}
        onOpenChange={(open) => !open && setReverseTarget(null)}
        title="Post Reversal Transaction?"
        variant="destructive"
        confirmLabel="Post Reversal"
        description={
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Original ledger row will be marked Reversed and a compensating
              entry will restore the account balance.
            </p>
            <TextInput
              label="Audit Reason"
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
