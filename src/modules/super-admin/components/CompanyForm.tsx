import * as React from "react"
import { Loader2, Pencil, Plus } from "lucide-react"
import {
  EmailInput,
  PhoneInput,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/forms"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import {
  BUSINESS_TYPE_OPTIONS,
  COMPANY_STATUS_OPTIONS,
  createRealCompany,
  normalizeCompanyCode,
  updateRealCompany,
  validateCreateCompanyInput,
} from "@/services/super-admin"
import type {
  CreateRealCompanyInput,
  RealCompanyBusinessType,
  RealCompanyRecord,
  RealCompanyStatus,
} from "@/types/super-admin"

export interface CompanyFormProps {
  editingCompany?: RealCompanyRecord | null
  onSaved: (company: RealCompanyRecord) => Promise<void> | void
  onCancel?: () => void
  onSubmittingChange?: (isSubmitting: boolean) => void
  submitLabel?: string
}

const EMPTY_FORM: CreateRealCompanyInput = {
  name: "",
  companyCode: "",
  businessType: "Education / Training",
  email: "",
  phone: "",
  address: "",
  website: "",
  logoUrl: "",
  status: "active",
}

function toInitialForm(
  company?: RealCompanyRecord | null
): CreateRealCompanyInput {
  if (!company) return EMPTY_FORM
  const matchedType = BUSINESS_TYPE_OPTIONS.includes(
    company.business_type as RealCompanyBusinessType
  )
    ? (company.business_type as RealCompanyBusinessType)
    : "Other"
  return {
    name: company.name,
    companyCode: company.company_code ?? company.slug.toUpperCase(),
    businessType: matchedType,
    email: company.email ?? "",
    phone: company.phone ?? "",
    address: company.address ?? "",
    website: company.website ?? "",
    logoUrl: company.logo_url ?? "",
    status: company.status === "inactive" ? "inactive" : "active",
  }
}

export const CompanyForm: React.FC<CompanyFormProps> = ({
  editingCompany = null,
  onSaved,
  onCancel,
  onSubmittingChange,
  submitLabel,
}) => {
  const { success, error: toastError } = useToast()

  const isEditMode = Boolean(editingCompany)
  const [form, setForm] = React.useState<CreateRealCompanyInput>(() =>
    toInitialForm(editingCompany)
  )
  const [codeTouched, setCodeTouched] = React.useState(Boolean(editingCompany))
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [formError, setFormError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const submittingRef = React.useRef(false)

  const setSubmittingState = (next: boolean) => {
    submittingRef.current = next
    setIsSubmitting(next)
    onSubmittingChange?.(next)
  }

  const handleNameChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      name: value,
      companyCode: codeTouched ? prev.companyCode : normalizeCompanyCode(value),
    }))
    if (errors.name) {
      setErrors((prev) => ({ ...prev, name: "" }))
    }
  }

  const handleCodeChange = (value: string) => {
    setCodeTouched(true)
    setForm((prev) => ({
      ...prev,
      companyCode: normalizeCompanyCode(value),
    }))
    if (errors.companyCode) {
      setErrors((prev) => ({ ...prev, companyCode: "" }))
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (submittingRef.current || isSubmitting) {
      return
    }

    const fieldErrors = validateCreateCompanyInput(form)
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors)
      return
    }

    setSubmittingState(true)
    setErrors({})
    setFormError(null)

    try {
      const saved = editingCompany
        ? await updateRealCompany(editingCompany.id, form)
        : await createRealCompany(form)

      success(
        isEditMode ? "Company Updated" : "Company Created",
        `${saved.name} (${saved.company_code ?? saved.slug.toUpperCase()}) has been saved to Supabase.`
      )
      await onSaved(saved)
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to save company record."
      setFormError(message)
      if (
        message.toLowerCase().includes("code") ||
        message.toLowerCase().includes("slug")
      ) {
        setErrors((prev) => ({ ...prev, companyCode: message }))
      }
      toastError(
        isEditMode ? "Unable to Update Company" : "Unable to Add Company",
        message
      )
    } finally {
      setSubmittingState(false)
    }
  }

  const actionLabel =
    submitLabel ?? (isEditMode ? "Save Changes" : "Create Company")

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {formError}
        </div>
      )}

      <div className="grid gap-3.5 sm:grid-cols-2">
        <TextInput
          label="Company Name"
          required
          placeholder="e.g. Waytone Academy"
          value={form.name}
          onChange={(e) => handleNameChange(e.target.value)}
          error={errors.name}
          disabled={isSubmitting}
        />
        <TextInput
          label="Company Code"
          required
          placeholder="e.g. WAYTONE-01"
          value={form.companyCode}
          onChange={(e) => handleCodeChange(e.target.value)}
          helperText="Unique uppercase identifier"
          error={errors.companyCode}
          disabled={isSubmitting}
        />
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <SelectInput
          label="Business Type"
          required
          value={form.businessType}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              businessType: e.target.value as RealCompanyBusinessType,
            }))
          }
          options={BUSINESS_TYPE_OPTIONS.map((t) => ({
            value: t,
            label: t,
          }))}
          error={errors.businessType}
          disabled={isSubmitting}
        />
        <SelectInput
          label="Status"
          required
          value={form.status}
          onChange={(e) =>
            setForm((prev) => ({
              ...prev,
              status: e.target.value as RealCompanyStatus,
            }))
          }
          options={COMPANY_STATUS_OPTIONS.map((status) => ({
            value: status,
            label: status === "active" ? "Active" : "Inactive",
          }))}
          error={errors.status}
          disabled={isSubmitting}
        />
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2">
        <EmailInput
          label="Email"
          required
          placeholder="contact@company.com"
          value={form.email}
          onChange={(e) => {
            setForm((prev) => ({ ...prev, email: e.target.value }))
            if (errors.email) setErrors((p) => ({ ...p, email: "" }))
          }}
          error={errors.email}
          disabled={isSubmitting}
        />
        <PhoneInput
          label="Phone Number"
          required
          placeholder="+1 555 010 2000"
          value={form.phone}
          onChange={(e) => {
            setForm((prev) => ({ ...prev, phone: e.target.value }))
            if (errors.phone) setErrors((p) => ({ ...p, phone: "" }))
          }}
          error={errors.phone}
          disabled={isSubmitting}
        />
      </div>

      <TextareaInput
        label="Address"
        required
        rows={2}
        placeholder="Registered business address"
        value={form.address}
        onChange={(e) => {
          setForm((prev) => ({ ...prev, address: e.target.value }))
          if (errors.address) setErrors((p) => ({ ...p, address: "" }))
        }}
        error={errors.address}
        disabled={isSubmitting}
      />

      <div className="grid gap-3.5 sm:grid-cols-2">
        <TextInput
          label="Website (optional)"
          type="url"
          placeholder="https://company.com"
          value={form.website ?? ""}
          onChange={(e) => {
            setForm((prev) => ({ ...prev, website: e.target.value }))
            if (errors.website) setErrors((p) => ({ ...p, website: "" }))
          }}
          error={errors.website}
          disabled={isSubmitting}
        />
        <TextInput
          label="Company Logo URL (optional)"
          type="url"
          placeholder="https://company.com/logo.png"
          value={form.logoUrl ?? ""}
          onChange={(e) => {
            setForm((prev) => ({ ...prev, logoUrl: e.target.value }))
            if (errors.logoUrl) setErrors((p) => ({ ...p, logoUrl: "" }))
          }}
          error={errors.logoUrl}
          disabled={isSubmitting}
        />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          disabled={isSubmitting}
          className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {isEditMode ? "Saving Changes..." : "Creating Company..."}
            </>
          ) : (
            <>
              {isEditMode ? (
                <Pencil className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              {actionLabel}
            </>
          )}
        </Button>
      </div>
    </form>
  )
}
