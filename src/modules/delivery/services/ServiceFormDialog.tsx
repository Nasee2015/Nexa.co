import * as React from "react"
import { Info } from "lucide-react"
import { FormDialog } from "@/components/dialogs"
import {
  CheckboxInput,
  NumberInput,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/forms"
import { useDelivery } from "@/hooks/use-delivery"
import { useToast } from "@/hooks/use-toast"
import type { PricingType, ServiceRecord } from "@/types/delivery"

export interface ServiceFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  companyName: string
  editingService?: ServiceRecord | null
}

const PRICING_TYPES: PricingType[] = ["Monthly", "One-Time", "Custom"]

export const ServiceFormDialog: React.FC<ServiceFormDialogProps> = (props) => {
  const formKey = `${props.companyId}-${props.editingService?.id ?? "new"}-${props.open ? "1" : "0"}`
  return <ServiceFormDialogInner key={formKey} {...props} />
}

const ServiceFormDialogInner: React.FC<ServiceFormDialogProps> = ({
  open,
  onOpenChange,
  companyId,
  companyName,
  editingService = null,
}) => {
  const { saveService } = useDelivery()
  const { success, error: toastError } = useToast()

  const [serviceName, setServiceName] = React.useState(
    editingService?.serviceName ?? ""
  )
  const [description, setDescription] = React.useState(
    editingService?.description ?? ""
  )
  const [pricingType, setPricingType] = React.useState<PricingType>(
    editingService?.pricingType ?? "Monthly"
  )
  const [defaultPrice, setDefaultPrice] = React.useState(
    editingService ? String(editingService.defaultPrice) : "0"
  )
  const [isActive, setIsActive] = React.useState(
    editingService?.isActive ?? true
  )
  const [errors, setErrors] = React.useState<{
    serviceName?: string
    defaultPrice?: string
  }>({})

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsedPrice = Number.parseFloat(defaultPrice || "0")
    const nextErrors: { serviceName?: string; defaultPrice?: string } = {}

    if (!serviceName.trim()) {
      nextErrors.serviceName = "Service name is required."
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      nextErrors.defaultPrice = "Enter a valid non-negative price."
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    try {
      const saved = saveService({
        id: editingService?.id,
        companyId,
        serviceName,
        description,
        defaultPrice: parsedPrice,
        pricingType,
        isActive,
      })
      onOpenChange(false)
      success(
        editingService ? "Service Updated" : "Service Created",
        `${saved.serviceName} saved to ${companyName} catalog.`
      )
    } catch (err) {
      toastError(
        "Unable to save service",
        err instanceof Error ? err.message : "Service save failed."
      )
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        editingService
          ? `Edit Service: ${editingService.serviceName}`
          : "Add Service Offering"
      }
      description={`Configurable service catalog & pricing record for ${companyName}.`}
      submitLabel={editingService ? "Save Changes" : "Add Service"}
      onSubmit={handleSubmit}
    >
      {editingService && (
        <div
          role="status"
          className="rounded-md border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-blue-800 dark:text-blue-200 flex items-start gap-2"
        >
          <Info className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            Updating <strong>default price</strong> only affects future
            project attachments. Existing project contracts preserve their{" "}
            <strong>agreed price</strong> snapshot.
          </p>
        </div>
      )}

      <TextInput
        label="Service Name"
        required
        placeholder="e.g., Social Media Management"
        value={serviceName}
        onChange={(e) => {
          setServiceName(e.target.value)
          if (errors.serviceName)
            setErrors((p) => ({ ...p, serviceName: undefined }))
        }}
        error={errors.serviceName}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectInput
          label="Pricing Type"
          required
          value={pricingType}
          onChange={(e) => setPricingType(e.target.value as PricingType)}
          options={PRICING_TYPES.map((t) => ({ label: t, value: t }))}
        />

        <NumberInput
          label={
            pricingType === "Custom"
              ? "Baseline / Guide Price (USD)"
              : "Default Price (USD)"
          }
          min="0"
          step="0.01"
          value={defaultPrice}
          onChange={(e) => {
            setDefaultPrice(e.target.value)
            if (errors.defaultPrice)
              setErrors((p) => ({ ...p, defaultPrice: undefined }))
          }}
          error={errors.defaultPrice}
        />
      </div>

      <TextareaInput
        label="Scope & Deliverable Description"
        placeholder="Outline deliverables, frequency, or SLA guidelines..."
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      <CheckboxInput
        label="Service is active and selectable on new projects"
        checked={isActive}
        onChange={(e) => setIsActive(e.target.checked)}
      />
    </FormDialog>
  )
}
