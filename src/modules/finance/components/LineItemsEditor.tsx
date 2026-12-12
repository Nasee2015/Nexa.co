import * as React from "react"
import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { NumberInput, SelectInput, TextInput } from "@/components/forms"
import { calculateDocumentTotals } from "@/services/finance"
import type { ServiceRecord } from "@/types/delivery"
import { formatMoney } from "../utils/formatters"

export interface DraftLineItem {
  serviceId: string | null
  description: string
  quantity: number
  unitPrice: number
}

interface LineItemsEditorProps {
  items: DraftLineItem[]
  onChange: (items: DraftLineItem[]) => void
  services: ServiceRecord[]
  taxAmount: string
  onTaxChange: (val: string) => void
  discountAmount: string
  onDiscountChange: (val: string) => void
  currency: string
}

export const LineItemsEditor: React.FC<LineItemsEditorProps> = ({
  items,
  onChange,
  services,
  taxAmount,
  onTaxChange,
  discountAmount,
  onDiscountChange,
  currency,
}) => {
  const totals = calculateDocumentTotals(
    items,
    Number(taxAmount) || 0,
    Number(discountAmount) || 0
  )

  const handleUpdate = (
    idx: number,
    patch: Partial<DraftLineItem>
  ) => {
    onChange(items.map((item, i) => (i === idx ? { ...item, ...patch } : item)))
  }

  const handleSelectService = (idx: number, serviceId: string) => {
    const svc = services.find((s) => s.id === serviceId)
    if (!svc) {
      handleUpdate(idx, { serviceId: null })
      return
    }
    handleUpdate(idx, {
      serviceId: svc.id,
      description: svc.serviceName,
      unitPrice: svc.defaultPrice,
    })
  }

  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Line Items
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            onChange([
              ...items,
              { serviceId: null, description: "", quantity: 1, unitPrice: 0 },
            ])
          }
        >
          <Plus className="mr-1 h-3.5 w-3.5" />
          Add Line
        </Button>
      </div>

      <div className="space-y-2.5">
        {items.map((item, idx) => (
          <div
            key={idx}
            className="grid gap-2 rounded-md border border-border/70 p-2.5 sm:grid-cols-12 sm:items-end"
          >
            <div className="sm:col-span-4">
              <SelectInput
                label="Service Preset"
                value={item.serviceId ?? ""}
                onChange={(e) => handleSelectService(idx, e.target.value)}
                options={[
                  { value: "", label: "Custom Line" },
                  ...services.map((s) => ({
                    value: s.id,
                    label: s.serviceName,
                  })),
                ]}
              />
            </div>
            <div className="sm:col-span-4">
              <TextInput
                label="Description"
                value={item.description}
                onChange={(e) =>
                  handleUpdate(idx, { description: e.target.value })
                }
                placeholder="Deliverable description"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <NumberInput
                label="Qty"
                value={item.quantity}
                min={1}
                onChange={(e) =>
                  handleUpdate(idx, {
                    quantity: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                required
              />
            </div>
            <div className="flex items-end gap-1.5 sm:col-span-2">
              <NumberInput
                label="Rate"
                value={item.unitPrice}
                min={0}
                step="0.01"
                onChange={(e) =>
                  handleUpdate(idx, {
                    unitPrice: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                required
              />
              {items.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove line item"
                  onClick={() =>
                    onChange(items.filter((_, i) => i !== idx))
                  }
                >
                  <Trash2 className="h-4 w-4 text-rose-600" />
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-3 pt-1 sm:grid-cols-3 sm:items-end">
        <NumberInput
          label="Tax Amount"
          value={taxAmount}
          min={0}
          step="0.01"
          onChange={(e) => onTaxChange(e.target.value)}
        />
        <NumberInput
          label="Discount Amount"
          value={discountAmount}
          min={0}
          step="0.01"
          onChange={(e) => onDiscountChange(e.target.value)}
        />
        <div className="rounded-md bg-muted/60 px-3 py-2 text-right text-xs">
          <div className="text-muted-foreground">
            Subtotal: {formatMoney(totals.subtotal, currency)}
          </div>
          <div className="text-sm font-bold text-foreground">
            Total: {formatMoney(totals.totalAmount, currency)}
          </div>
        </div>
      </div>
    </div>
  )
}
