import * as React from "react"
import { Loader2, Plus } from "lucide-react"
import {
  EmailInput,
  PhoneInput,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/forms"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import {
  BUSINESS_TYPE_OPTIONS,
  COMPANY_STATUS_OPTIONS,
  createRealCompany,
  normalizeCompanySlug,
  validateCreateCompanyInput,
} from "@/services/super-admin"
import type {
  CreateRealCompanyInput,
  RealCompanyBusinessType,
  RealCompanyRecord,
  RealCompanyStatus,
} from "@/types/super-admin"

export interface AddCompanyDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCompanyCreated: (company: RealCompanyRecord) => Promise<void> | void
}

const INITIAL_FORM: CreateRealCompanyInput = {
  name: "",
  slug: "",
  businessType: "Education / Training",
  email: "",
  phone: "",
  address: "",
  status: "active",
}

export const AddCompanyDialog: React.FC<AddCompanyDialogProps> = ({
  open,
  onOpenChange,
  onCompanyCreated,
}) => {
  const { success, error: toastError } = useToast()

  const [form, setForm] = React.useState<CreateRealCompanyInput>(INITIAL_FORM)
  const [slugTouched, setSlugTouched] = React.useState(false)
  const [errors, setErrors] = React.useState<Record<string, string>>({})
  const [formError, setFormError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const submittingRef = React.useRef(false)

  const resetForm = React.useCallback(() => {
    setForm(INITIAL_FORM)
    setSlugTouched(false)
    setErrors({})
    setFormError(null)
  }, [])

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && submittingRef.current) {
      return
    }
    if (!nextOpen) {
      resetForm()
    }
    onOpenChange(nextOpen)
  }

  const handleNameChange = (value: string) => {
    setForm((prev) => ({
      ...prev,
      name: value,
      slug: slugTouched ? prev.slug : normalizeCompanySlug(value),
    }))
    if (errors.name) {
      setErrors((prev) => ({ ...prev, name: "" }))
    }
  }

  const handleSlugChange = (value: string) => {
    setSlugTouched(true)
    setForm((prev) => ({
      ...prev,
      slug: normalizeCompanySlug(value),
    }))
    if (errors.slug) {
      setErrors((prev) => ({ ...prev, slug: "" }))
    }
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    // Prevent duplicate concurrent submissions
    if (submittingRef.current || isSubmitting) {
      return
    }

    const fieldErrors = validateCreateCompanyInput(form)
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors)
      return
    }

    submittingRef.current = true
    setIsSubmitting(true)
    setErrors({})
    setFormError(null)

    try {
      const created = await createRealCompany(form)
      success(
        "Company Created",
        `${created.name} (${created.slug}) has been added to Supabase.`
      )
      await onCompanyCreated(created)
      resetForm()
      onOpenChange(false)
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to create company."
      setFormError(message)
      if (message.toLowerCase().includes("slug")) {
        setErrors((prev) => ({ ...prev, slug: message }))
      }
      toastError("Unable to Add Company", message)
    } finally {
      submittingRef.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-primary" />
            Add Company
          </DialogTitle>
          <DialogDescription className="text-xs">
            Create a tenant organization directly in the PostgreSQL{" "}
            <code>companies</code> table. Enforced by Platform Admin RLS.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          {formError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {formError}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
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
              label="Company Slug"
              required
              placeholder="e.g. waytone-academy"
              value={form.slug}
              onChange={(e) => handleSlugChange(e.target.value)}
              helperText="Unique lowercase URL identifier"
              error={errors.slug}
              disabled={isSubmitting}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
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
              label="Company Status"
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
                label: status.charAt(0).toUpperCase() + status.slice(1),
              }))}
              error={errors.status}
              disabled={isSubmitting}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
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
              label="Phone"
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
            rows={3}
            placeholder="Registered business address"
            value={form.address}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, address: e.target.value }))
              if (errors.address) setErrors((p) => ({ ...p, address: "" }))
            }}
            error={errors.address}
            disabled={isSubmitting}
          />

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="gap-1.5">
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Creating Company...
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Create Company
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
