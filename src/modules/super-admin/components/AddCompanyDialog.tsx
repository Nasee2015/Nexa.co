import * as React from "react"
import { Pencil, Plus } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { RealCompanyRecord } from "@/types/super-admin"
import { CompanyForm } from "./CompanyForm"

export interface AddCompanyDialogProps {
  open: boolean
  editingCompany?: RealCompanyRecord | null
  onOpenChange: (open: boolean) => void
  onCompanySaved: (company: RealCompanyRecord) => Promise<void> | void
}

export const AddCompanyDialog: React.FC<AddCompanyDialogProps> = ({
  open,
  editingCompany = null,
  onOpenChange,
  onCompanySaved,
}) => {
  const isEditMode = Boolean(editingCompany)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSubmitting) {
      return
    }
    onOpenChange(nextOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {isEditMode ? (
              <Pencil className="h-4 w-4 text-blue-600" />
            ) : (
              <Plus className="h-4 w-4 text-blue-600" />
            )}
            {isEditMode ? "Edit Company" : "Add Company"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {isEditMode
              ? "Update tenant organization details directly in PostgreSQL public.companies."
              : "Create a new tenant company directly in PostgreSQL public.companies."}
          </DialogDescription>
        </DialogHeader>

        <CompanyForm
          editingCompany={editingCompany}
          onSubmittingChange={setIsSubmitting}
          onCancel={() => handleOpenChange(false)}
          onSaved={async (saved) => {
            await onCompanySaved(saved)
            onOpenChange(false)
          }}
        />
      </DialogContent>
    </Dialog>
  )
}
