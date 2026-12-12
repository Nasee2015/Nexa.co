import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { ArrowRightLeft, Check, Plus, Printer, Send } from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import { FormDialog } from "@/components/dialogs"
import {
  DatePickerInput,
  SelectInput,
  TextareaInput,
} from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import { useDelivery } from "@/hooks/use-delivery"
import { useFinance } from "@/hooks/use-finance"
import { useToast } from "@/hooks/use-toast"
import { openPrintableDocumentPdf } from "@/services/finance"
import type { QuotationRecord } from "@/types/finance"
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

export const QuotationsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { clients, projects, services } = useDelivery()
  const {
    quotations,
    createQuotation,
    updateQuotationStatus,
    convertQuotationToInvoice,
  } = useFinance()
  const { success, error: toastError } = useToast()

  const companyQuotes = React.useMemo(
    () => quotations.filter((q) => q.companyId === activeCompany.id),
    [quotations, activeCompany.id]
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

  const [isOpen, setIsOpen] = React.useState(false)
  const [clientId, setClientId] = React.useState("")
  const [projectId, setProjectId] = React.useState("")
  const [issueDate, setIssueDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [validUntil, setValidUntil] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [items, setItems] = React.useState<DraftLineItem[]>([
    { serviceId: null, description: "Proposal Scope", quantity: 1, unitPrice: 2000 },
  ])
  const [taxAmount, setTaxAmount] = React.useState("0")
  const [discountAmount, setDiscountAmount] = React.useState("0")
  const [notes, setNotes] = React.useState("")

  const handleOpenCreate = () => {
    setClientId(companyClients[0]?.id ?? "")
    setProjectId("")
    setItems([
      {
        serviceId: companyServices[0]?.id ?? null,
        description: companyServices[0]?.serviceName ?? "Proposed Scope",
        quantity: 1,
        unitPrice: companyServices[0]?.defaultPrice ?? 1800,
      },
    ])
    setTaxAmount("0")
    setDiscountAmount("0")
    setNotes("")
    setIsOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const created = createQuotation({
        companyId: activeCompany.id,
        companyCode: getCompanyShortCode(activeCompany.code),
        clientId: clientId || companyClients[0]?.id || "",
        projectId: projectId || null,
        issueDate,
        secondDate: validUntil,
        items,
        taxAmount: Number(taxAmount) || 0,
        discountAmount: Number(discountAmount) || 0,
        notes,
      })
      success(`Quotation ${created.quotationNumber} created`)
      setIsOpen(false)
    } catch (err) {
      toastError(
        "Unable to create quotation",
        err instanceof Error ? err.message : "Validation error"
      )
    }
  }

  const handleConvert = (q: QuotationRecord) => {
    try {
      const inv = convertQuotationToInvoice(
        activeCompany.id,
        getCompanyShortCode(activeCompany.code),
        q.id,
        q.validUntil
      )
      success(
        `Converted to ${inv.invoiceNumber}`,
        "Created Unpaid invoice without duplicating cash ledger income."
      )
    } catch (err) {
      toastError(
        "Conversion blocked",
        err instanceof Error ? err.message : "Validation error"
      )
    }
  }

  const handlePrintPdf = (q: QuotationRecord) => {
    const client = companyClients.find((c) => c.id === q.clientId)
    const rowsHtml = q.items
      .map(
        (li) =>
          `<tr><td>${li.description}</td><td class="right">${li.quantity}</td><td class="right">${formatMoney(li.unitPrice, activeCompany.currency)}</td><td class="right">${formatMoney(li.lineTotal, activeCompany.currency)}</td></tr>`
      )
      .join("")
    openPrintableDocumentPdf(
      q.quotationNumber,
      `<h1>${activeCompany.name} — Quotation ${q.quotationNumber}</h1>
       <p class="muted">Client: ${client?.clientName ?? q.clientId} · Issue: ${q.issueDate} · Valid Until: ${q.validUntil} · Status: ${q.status}</p>
       <table><thead><tr><th>Description</th><th class="right">Qty</th><th class="right">Unit Price</th><th class="right">Line Total</th></tr></thead><tbody>${rowsHtml}</tbody></table>
       <div class="totals">
         <div><span>Subtotal</span><span>${formatMoney(q.subtotal, activeCompany.currency)}</span></div>
         <div><span>Tax</span><span>${formatMoney(q.taxAmount, activeCompany.currency)}</span></div>
         <div><span>Discount</span><span>-${formatMoney(q.discountAmount, activeCompany.currency)}</span></div>
         <div class="grand"><span>Total Estimate</span><span>${formatMoney(q.totalAmount, activeCompany.currency)}</span></div>
       </div>`
    )
  }

  const columns: DataTableColumn<QuotationRecord>[] = [
    {
      id: "number",
      header: "Quotation #",
      accessorKey: "quotationNumber",
      sortable: true,
      cell: (row) => (
        <div>
          <div className="font-semibold">{row.quotationNumber}</div>
          <div className="text-xs text-muted-foreground">
            Valid until {row.validUntil}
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
      cell: (row) => (
        <span className="font-semibold">
          {formatMoney(row.totalAmount, activeCompany.currency)}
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
        title="Quotations & Estimates"
        description={`Prepare proposals for ${activeCompany.name} and convert Accepted quotations cleanly into Unpaid invoices.`}
        breadcrumbs={[
          { label: "Finance", href: "/finance" },
          { label: "Quotations" },
        ]}
        actions={
          <Button size="sm" onClick={handleOpenCreate}>
            <Plus className="mr-1.5 h-4 w-4" />
            New Quotation
          </Button>
        }
      />

      <FinanceSubNav section="finance" />

      {companyQuotes.length === 0 ? (
        <EmptyState
          title="No quotations created yet"
          description="Create a quotation with service line items, taxes, and discounts."
          actionLabel="New Quotation"
          onAction={handleOpenCreate}
        />
      ) : (
        <DataTable
          data={companyQuotes}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search quotation number..."
          actions={[
            {
              label: "Mark Sent",
              icon: Send,
              disabled: (row) => row.status !== "Draft",
              onClick: (row) =>
                updateQuotationStatus(activeCompany.id, row.id, "Sent"),
            },
            {
              label: "Mark Accepted",
              icon: Check,
              disabled: (row) =>
                row.status === "Accepted" || row.status === "Converted",
              onClick: (row) =>
                updateQuotationStatus(activeCompany.id, row.id, "Accepted"),
            },
            {
              label: "Convert to Invoice",
              icon: ArrowRightLeft,
              disabled: (row) =>
                row.status !== "Accepted" || Boolean(row.convertedInvoiceId),
              onClick: handleConvert,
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
        open={isOpen}
        onOpenChange={setIsOpen}
        title="Create Quotation"
        submitLabel="Save Quotation"
        size="xl"
        onSubmit={handleSubmit}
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
            label="Valid Until"
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
            required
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
          label="Proposal Terms"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </FormDialog>
    </div>
  )
}
