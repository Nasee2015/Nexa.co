import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { CreditCard, Plus, Printer, Send } from "lucide-react"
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
import { useDelivery } from "@/hooks/use-delivery"
import { useFinance } from "@/hooks/use-finance"
import { useToast } from "@/hooks/use-toast"
import { openPrintableDocumentPdf } from "@/services/finance"
import type {
  FinancialPaymentMethod,
  InvoiceRecord,
  InvoiceStatus,
} from "@/types/finance"
import { FinanceSubNav } from "../components/FinanceSubNav"
import {
  type DraftLineItem,
  LineItemsEditor,
} from "../components/LineItemsEditor"
import {
  formatMoney,
  getCompanyShortCode,
  getFinanceStatusVariant,
} from "../utils/formatters"

export const InvoicesPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const { clients, projects, services } = useDelivery()
  const {
    invoices,
    paymentAccounts,
    createInvoice,
    issueDraftInvoice,
    recordClientPayment,
  } = useFinance()
  const { success, error: toastError } = useToast()

  const companyInvoices = React.useMemo(
    () => invoices.filter((i) => i.companyId === activeCompany.id),
    [invoices, activeCompany.id]
  )
  const companyClients = React.useMemo(
    () => clients.filter((c) => c.companyId === activeCompany.id),
    [clients, activeCompany.id]
  )
  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )
  const companyServices = React.useMemo(
    () =>
      services.filter((s) => s.companyId === activeCompany.id && s.isActive),
    [services, activeCompany.id]
  )
  const accounts = React.useMemo(
    () =>
      paymentAccounts.filter(
        (a) => a.companyId === activeCompany.id && a.isActive
      ),
    [paymentAccounts, activeCompany.id]
  )

  const [isCreateOpen, setIsCreateOpen] = React.useState(false)
  const [clientId, setClientId] = React.useState("")
  const [projectId, setProjectId] = React.useState("")
  const [issueDate, setIssueDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [dueDate, setDueDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [initialStatus, setInitialStatus] =
    React.useState<InvoiceStatus>("Unpaid")
  const [items, setItems] = React.useState<DraftLineItem[]>([
    { serviceId: null, description: "Retainer Fee", quantity: 1, unitPrice: 1500 },
  ])
  const [taxAmount, setTaxAmount] = React.useState("0")
  const [discountAmount, setDiscountAmount] = React.useState("0")
  const [notes, setNotes] = React.useState("")

  const [payTarget, setPayTarget] = React.useState<InvoiceRecord | null>(null)
  const [payAccountId, setPayAccountId] = React.useState("")
  const [payAmount, setPayAmount] = React.useState("0")
  const [payDate, setPayDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [payMethod, setPayMethod] =
    React.useState<FinancialPaymentMethod>("Bank Transfer")
  const [payRef, setPayRef] = React.useState("")

  const handleOpenCreate = () => {
    setClientId(companyClients[0]?.id ?? "")
    setProjectId("")
    setInitialStatus("Unpaid")
    setItems([
      {
        serviceId: companyServices[0]?.id ?? null,
        description: companyServices[0]?.serviceName ?? "Consulting Services",
        quantity: 1,
        unitPrice: companyServices[0]?.defaultPrice ?? 1200,
      },
    ])
    setTaxAmount("0")
    setDiscountAmount("0")
    setNotes("")
    setIsCreateOpen(true)
  }

  const handleSubmitCreate = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const inv = createInvoice({
        companyId: activeCompany.id,
        companyCode: getCompanyShortCode(activeCompany.code),
        clientId: clientId || companyClients[0]?.id || "",
        projectId: projectId || null,
        issueDate,
        secondDate: dueDate,
        items,
        taxAmount: Number(taxAmount) || 0,
        discountAmount: Number(discountAmount) || 0,
        notes,
        status: initialStatus,
      })
      success(
        `Invoice ${inv.invoiceNumber} created`,
        "Cash income is recognized only when payment is received."
      )
      setIsCreateOpen(false)
    } catch (err) {
      toastError(
        "Failed to create invoice",
        err instanceof Error ? err.message : "Validation error"
      )
    }
  }

  const handleOpenPay = (row: InvoiceRecord) => {
    setPayTarget(row)
    setPayAccountId(accounts[0]?.id ?? "")
    setPayAmount(String(row.balanceDue))
    setPayRef("")
  }

  const handleSubmitPay = (e: React.FormEvent) => {
    e.preventDefault()
    if (!payTarget) return
    try {
      recordClientPayment({
        companyId: activeCompany.id,
        companyCode: getCompanyShortCode(activeCompany.code),
        clientId: payTarget.clientId,
        accountId: payAccountId || accounts[0]?.id || "",
        amount: Number(payAmount),
        paymentDate: payDate,
        paymentMethod: payMethod,
        referenceNo: payRef,
        allocations: [{ invoiceId: payTarget.id, amount: Number(payAmount) }],
        notes: `Settlement for ${payTarget.invoiceNumber}`,
        actorName: user?.name ?? "Finance Staff",
      })
      success(
        "Invoice payment allocated",
        "Posted single Credit transaction and updated balance due."
      )
      setPayTarget(null)
    } catch (err) {
      toastError(
        "Payment failed",
        err instanceof Error ? err.message : "Validation error"
      )
    }
  }

  const handlePrintPdf = (inv: InvoiceRecord) => {
    const client = companyClients.find((c) => c.id === inv.clientId)
    const rowsHtml = inv.items
      .map(
        (li) =>
          `<tr><td>${li.description}</td><td class="right">${li.quantity}</td><td class="right">${formatMoney(li.unitPrice, activeCompany.currency)}</td><td class="right">${formatMoney(li.lineTotal, activeCompany.currency)}</td></tr>`
      )
      .join("")
    openPrintableDocumentPdf(
      inv.invoiceNumber,
      `<h1>${activeCompany.name} — Invoice ${inv.invoiceNumber}</h1>
       <p class="muted">Client: ${client?.clientName ?? inv.clientId} · Issue: ${inv.issueDate} · Due: ${inv.dueDate} · Status: ${inv.status}</p>
       <table><thead><tr><th>Description</th><th class="right">Qty</th><th class="right">Unit Price</th><th class="right">Line Total</th></tr></thead><tbody>${rowsHtml}</tbody></table>
       <div class="totals">
         <div><span>Subtotal</span><span>${formatMoney(inv.subtotal, activeCompany.currency)}</span></div>
         <div><span>Tax</span><span>${formatMoney(inv.taxAmount, activeCompany.currency)}</span></div>
         <div><span>Discount</span><span>-${formatMoney(inv.discountAmount, activeCompany.currency)}</span></div>
         <div><span>Paid</span><span>${formatMoney(inv.paidAmount, activeCompany.currency)}</span></div>
         <div class="grand"><span>Balance Due</span><span>${formatMoney(inv.balanceDue, activeCompany.currency)}</span></div>
       </div>`
    )
  }

  const columns: DataTableColumn<InvoiceRecord>[] = [
    {
      id: "invoiceNumber",
      header: "Invoice #",
      accessorKey: "invoiceNumber",
      sortable: true,
      cell: (row) => (
        <div>
          <div className="font-semibold">{row.invoiceNumber}</div>
          <div className="text-xs text-muted-foreground">
            Issued {row.issueDate} · Due {row.dueDate}
          </div>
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
      id: "total",
      header: "Total",
      accessorKey: "totalAmount",
      align: "right",
      cell: (row) => formatMoney(row.totalAmount, activeCompany.currency),
    },
    {
      id: "paid",
      header: "Paid",
      accessorKey: "paidAmount",
      align: "right",
      cell: (row) => formatMoney(row.paidAmount, activeCompany.currency),
    },
    {
      id: "balance",
      header: "Balance Due",
      accessorKey: "balanceDue",
      align: "right",
      cell: (row) => (
        <span className="font-semibold">
          {formatMoney(row.balanceDue, activeCompany.currency)}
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
        title="Client Invoices"
        description={`Issue and track client invoices for ${activeCompany.name}. Draft and unpaid invoices stay out of cash income until settled.`}
        breadcrumbs={[
          { label: "Finance", href: "/finance" },
          { label: "Invoices" },
        ]}
        actions={
          <Button size="sm" onClick={handleOpenCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            Create Invoice
          </Button>
        }
      />

      <FinanceSubNav section="finance" />

      {companyInvoices.length === 0 ? (
        <EmptyState
          title="No invoices found for this company"
          description="Create an invoice directly or convert an Accepted quotation into an invoice."
          actionLabel="Create Invoice"
          onAction={handleOpenCreate}
        />
      ) : (
        <DataTable
          data={companyInvoices}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search invoice number..."
          actions={[
            {
              label: "Issue Draft Invoice",
              icon: Send,
              disabled: (row) => row.status !== "Draft",
              onClick: (row) => {
                issueDraftInvoice(activeCompany.id, row.id)
                success(
                  `Issued ${row.invoiceNumber}`,
                  "Invoice is now Unpaid and payable under Client Payments."
                )
              },
            },
            {
              label: "Receive Partial / Full Payment",
              icon: CreditCard,
              disabled: (row) =>
                row.balanceDue <= 0 ||
                row.status === "Draft" ||
                row.status === "Void",
              onClick: handleOpenPay,
            },
            {
              label: "Print / Export PDF",
              icon: Printer,
              onClick: handlePrintPdf,
            },
          ]}
        />
      )}

      <FormDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        title="Create Client Invoice"
        description="Generates an isolated company invoice number without posting premature cash revenue."
        submitLabel="Save Invoice"
        size="xl"
        onSubmit={handleSubmitCreate}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            label="Client"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            options={companyClients.map((c) => ({
              value: c.id,
              label: c.clientName,
            }))}
            required
          />
          <SelectInput
            label="Project (Optional)"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            options={[
              { value: "", label: "No linked project" },
              ...companyProjects.map((p) => ({
                value: p.id,
                label: `${p.projectCode} — ${p.projectName}`,
              })),
            ]}
          />
          <DatePickerInput
            label="Issue Date"
            value={issueDate}
            onChange={(e) => setIssueDate(e.target.value)}
            required
          />
          <DatePickerInput
            label="Due Date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            required
          />
          <SelectInput
            label="Initial Status"
            value={initialStatus}
            onChange={(e) => setInitialStatus(e.target.value as InvoiceStatus)}
            options={[
              { value: "Draft", label: "Draft" },
              { value: "Unpaid", label: "Unpaid (Issued)" },
            ]}
          />
        </div>
        <LineItemsEditor
          items={items}
          onChange={setItems}
          services={companyServices}
          taxAmount={taxAmount}
          onTaxChange={setTaxAmount}
          discountAmount={discountAmount}
          onDiscountChange={setDiscountAmount}
          currency={activeCompany.currency}
        />
        <TextareaInput
          label="Invoice Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Bank instructions or payment terms..."
        />
      </FormDialog>

      <FormDialog
        open={Boolean(payTarget)}
        onOpenChange={(open) => !open && setPayTarget(null)}
        title={`Record Payment${payTarget ? ` for ${payTarget.invoiceNumber}` : ""}`}
        description={
          payTarget
            ? `Outstanding balance: ${formatMoney(payTarget.balanceDue, activeCompany.currency)}`
            : undefined
        }
        submitLabel="Post Payment & Allocate"
        onSubmit={handleSubmitPay}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            label="Deposit Account"
            value={payAccountId}
            onChange={(e) => setPayAccountId(e.target.value)}
            options={accounts.map((a) => ({
              value: a.id,
              label: a.accountName,
            }))}
            required
          />
          <NumberInput
            label="Amount Received"
            value={payAmount}
            min={0.01}
            max={payTarget?.balanceDue}
            step="0.01"
            onChange={(e) => setPayAmount(e.target.value)}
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
            label="Reference No."
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
            containerClassName="sm:col-span-2"
          />
        </div>
      </FormDialog>
    </div>
  )
}
