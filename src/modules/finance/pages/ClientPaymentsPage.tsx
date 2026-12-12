import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Plus } from "lucide-react"
import { EmptyState, PageHeading } from "@/components/common"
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
import { useDelivery } from "@/hooks/use-delivery"
import { useFinance } from "@/hooks/use-finance"
import { useToast } from "@/hooks/use-toast"
import type {
  ClientPaymentRecord,
  FinancialPaymentMethod,
} from "@/types/finance"
import { FinanceSubNav } from "../components/FinanceSubNav"
import { formatMoney, getCompanyShortCode } from "../utils/formatters"

export const ClientPaymentsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const { clients } = useDelivery()
  const {
    clientPayments,
    paymentAllocations,
    invoices,
    paymentAccounts,
    recordClientPayment,
  } = useFinance()
  const { success, error: toastError } = useToast()

  const companyPayments = React.useMemo(
    () => clientPayments.filter((p) => p.companyId === activeCompany.id),
    [clientPayments, activeCompany.id]
  )
  const companyClients = React.useMemo(
    () => clients.filter((c) => c.companyId === activeCompany.id),
    [clients, activeCompany.id]
  )
  const accounts = React.useMemo(
    () =>
      paymentAccounts.filter(
        (a) => a.companyId === activeCompany.id && a.isActive
      ),
    [paymentAccounts, activeCompany.id]
  )

  const [isOpen, setIsOpen] = React.useState(false)
  const [clientId, setClientId] = React.useState("")
  const [accountId, setAccountId] = React.useState("")
  const [amount, setAmount] = React.useState("0")
  const [paymentDate, setPaymentDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [paymentMethod, setPaymentMethod] =
    React.useState<FinancialPaymentMethod>("Bank Transfer")
  const [referenceNo, setReferenceNo] = React.useState("")
  const [allocMap, setAllocMap] = React.useState<Record<string, string>>({})
  const [notes, setNotes] = React.useState("")

  const selectedClientId = clientId || companyClients[0]?.id || ""
  const openClientInvoices = React.useMemo(
    () =>
      invoices.filter(
        (inv) =>
          inv.companyId === activeCompany.id &&
          inv.clientId === selectedClientId &&
          inv.balanceDue > 0 &&
          (inv.status === "Unpaid" ||
            inv.status === "Partially Paid" ||
            inv.status === "Overdue")
      ),
    [invoices, activeCompany.id, selectedClientId]
  )

  const handleOpenCreate = () => {
    const firstClientId = companyClients[0]?.id ?? ""
    setClientId(firstClientId)
    setAccountId(accounts[0]?.id ?? "")
    setAmount("1000")
    setReferenceNo("")
    setAllocMap({})
    setNotes("")
    setIsOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const allocations = openClientInvoices
        .map((inv) => ({
          invoiceId: inv.id,
          amount: Number(allocMap[inv.id] || 0),
        }))
        .filter((a) => a.amount > 0)

      const created = recordClientPayment({
        companyId: activeCompany.id,
        companyCode: getCompanyShortCode(activeCompany.code),
        clientId: selectedClientId,
        accountId: accountId || accounts[0]?.id || "",
        amount: Number(amount),
        paymentDate,
        paymentMethod,
        referenceNo,
        allocations,
        notes,
        actorName: user?.name ?? "Finance Staff",
      })
      success(
        `Payment ${created.paymentNumber} recorded`,
        `Recorded 1 canonical Credit transaction and ${allocations.length} allocation(s).`
      )
      setIsOpen(false)
    } catch (err) {
      toastError(
        "Payment blocked",
        err instanceof Error ? err.message : "Validation error"
      )
    }
  }

  const columns: DataTableColumn<ClientPaymentRecord>[] = [
    {
      id: "paymentNumber",
      header: "Payment #",
      accessorKey: "paymentNumber",
      sortable: true,
      cell: (row) => (
        <div>
          <div className="font-semibold">{row.paymentNumber}</div>
          <div className="text-xs text-muted-foreground">{row.paymentDate}</div>
        </div>
      ),
    },
    {
      id: "client",
      header: "Client",
      cell: (row) =>
        companyClients.find((c) => c.id === row.clientId)?.clientName ??
        row.clientId,
    },
    {
      id: "allocations",
      header: "Allocated Invoices",
      cell: (row) => {
        const linked = paymentAllocations.filter(
          (pa) => pa.paymentId === row.id
        )
        if (linked.length === 0) return "Unallocated Credit"
        return linked
          .map((pa) => {
            const inv = invoices.find((i) => i.id === pa.invoiceId)
            return `${inv?.invoiceNumber ?? pa.invoiceId} (${formatMoney(pa.allocatedAmount, activeCompany.currency)})`
          })
          .join(", ")
      },
    },
    {
      id: "amount",
      header: "Receipt Amount",
      accessorKey: "amount",
      align: "right",
      cell: (row) => (
        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
          {formatMoney(row.amount, activeCompany.currency)}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Client Payments & Allocations"
        description={`Receive client payments and allocate across open invoices for ${activeCompany.name} without double-counting revenue.`}
        breadcrumbs={[
          { label: "Finance", href: "/finance" },
          { label: "Client Payments" },
        ]}
        actions={
          <Button size="sm" onClick={handleOpenCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Receive Payment
          </Button>
        }
      />

      <FinanceSubNav section="finance" />

      {companyPayments.length === 0 ? (
        <EmptyState
          title="No client payments recorded"
          description="Record a client receipt and allocate it against one or more outstanding invoices."
          actionLabel="Receive Payment"
          onAction={handleOpenCreate}
        />
      ) : (
        <DataTable
          data={companyPayments}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search payment number..."
        />
      )}

      <FormDialog
        open={isOpen}
        onOpenChange={setIsOpen}
        title="Receive Client Payment"
        description="Creates one canonical Credit ledger transaction and allocates across chosen invoices."
        submitLabel="Post Payment"
        size="xl"
        onSubmit={handleSubmit}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            label="Client"
            value={selectedClientId}
            onChange={(e) => {
              setClientId(e.target.value)
              setAllocMap({})
            }}
            options={companyClients.map((c) => ({
              value: c.id,
              label: c.clientName,
            }))}
            required
          />
          <SelectInput
            label="Deposit Account"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            options={accounts.map((a) => ({
              value: a.id,
              label: a.accountName,
            }))}
            required
          />
          <NumberInput
            label="Total Payment Received"
            value={amount}
            min={0.01}
            step="0.01"
            onChange={(e) => setAmount(e.target.value)}
            required
          />
          <DatePickerInput
            label="Payment Date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            required
          />
          <SelectInput
            label="Payment Method"
            value={paymentMethod}
            onChange={(e) =>
              setPaymentMethod(e.target.value as FinancialPaymentMethod)
            }
            options={[
              "Bank Transfer",
              "Card",
              "Cash",
              "UPI",
              "Cheque",
              "Online Gateway",
            ].map((m) => ({ value: m, label: m }))}
          />
          <TextInput
            label="Reference / Bank UTR"
            value={referenceNo}
            onChange={(e) => setReferenceNo(e.target.value)}
          />
        </div>

        <div className="space-y-2 rounded-lg border border-border p-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Open Invoices for Selected Client
          </p>
          {openClientInvoices.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No unpaid invoices for this client. Payment will remain as
              unallocated client credit.
            </p>
          ) : (
            openClientInvoices.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 p-2 text-xs"
              >
                <div>
                  <span className="font-semibold">{inv.invoiceNumber}</span>
                  <span className="ml-2 text-muted-foreground">
                    Due {inv.dueDate} · Balance{" "}
                    {formatMoney(inv.balanceDue, activeCompany.currency)}
                  </span>
                </div>
                <div className="w-36">
                  <NumberInput
                    value={allocMap[inv.id] ?? ""}
                    placeholder="0.00"
                    min={0}
                    max={inv.balanceDue}
                    step="0.01"
                    onChange={(e) =>
                      setAllocMap((prev) => ({
                        ...prev,
                        [inv.id]: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
            ))
          )}
        </div>

        <TextareaInput
          label="Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </FormDialog>
    </div>
  )
}
