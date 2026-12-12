import * as React from "react"
import { AlertTriangle } from "lucide-react"
import { FormDialog } from "@/components/dialogs"
import {
  DatePickerInput,
  EmailInput,
  PhoneInput,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/forms"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { useToast } from "@/hooks/use-toast"
import { findExistingClientMatch } from "@/services/delivery"
import type { ClientRecord, ClientStatus } from "@/types/delivery"

export interface ClientFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  companyName: string
  editingClient?: ClientRecord | null
  presetFromLeadId?: string | null
  onSaved?: (client: ClientRecord) => void
}

const CLIENT_STATUSES: ClientStatus[] = [
  "Onboarding",
  "Active",
  "On Hold",
  "Inactive",
  "Archived",
]

export const ClientFormDialog: React.FC<ClientFormDialogProps> = (props) => {
  const formKey = `${props.companyId}-${props.editingClient?.id ?? "new"}-${props.presetFromLeadId ?? ""}-${props.open ? "1" : "0"}`
  return <ClientFormDialogInner key={formKey} {...props} />
}

const ClientFormDialogInner: React.FC<ClientFormDialogProps> = ({
  open,
  onOpenChange,
  companyId,
  companyName,
  editingClient = null,
  presetFromLeadId = null,
  onSaved,
}) => {
  const { leads, contacts, staff } = useCrm()
  const { clients, saveClient } = useDelivery()
  const { success, error: toastError } = useToast()

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === companyId && s.isActiveMember),
    [staff, companyId]
  )
  const companyContacts = React.useMemo(
    () => contacts.filter((c) => c.companyId === companyId),
    [contacts, companyId]
  )

  const sourceLead = React.useMemo(
    () =>
      presetFromLeadId
        ? leads.find(
            (l) => l.id === presetFromLeadId && l.companyId === companyId
          ) ?? null
        : null,
    [leads, presetFromLeadId, companyId]
  )

  const [clientName, setClientName] = React.useState(
    editingClient?.clientName ?? sourceLead?.leadName ?? ""
  )
  const [contactPerson, setContactPerson] = React.useState(
    editingClient?.contactPerson ?? sourceLead?.leadName ?? ""
  )
  const [phone, setPhone] = React.useState(
    editingClient?.phone ?? sourceLead?.phone ?? ""
  )
  const [email, setEmail] = React.useState(
    editingClient?.email ?? sourceLead?.email ?? ""
  )
  const [address, setAddress] = React.useState(editingClient?.address ?? "")
  const [businessCategory, setBusinessCategory] = React.useState(
    editingClient?.businessCategory ?? ""
  )
  const [status, setStatus] = React.useState<ClientStatus>(
    editingClient?.status ?? (sourceLead ? "Onboarding" : "Active")
  )
  const [joiningDate, setJoiningDate] = React.useState(
    () => editingClient?.joiningDate ?? new Date().toISOString().slice(0, 10)
  )
  const [assignedManagerId, setAssignedManagerId] = React.useState(
    editingClient?.assignedManagerId ?? sourceLead?.assignedTo ?? ""
  )
  const [contactId, setContactId] = React.useState(
    editingClient?.contactId ?? ""
  )
  const [notes, setNotes] = React.useState(
    editingClient?.notes ?? sourceLead?.notes ?? ""
  )
  const [errors, setErrors] = React.useState<{
    clientName?: string
    email?: string
  }>({})

  const matchCheck = React.useMemo(
    () =>
      findExistingClientMatch(clients, companyId, {
        leadId: editingClient?.convertedFromLeadId ?? presetFromLeadId,
        phone,
        email,
        excludeClientId: editingClient?.id,
      }),
    [
      clients,
      companyId,
      editingClient?.convertedFromLeadId,
      editingClient?.id,
      presetFromLeadId,
      phone,
      email,
    ]
  )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const nextErrors: { clientName?: string; email?: string } = {}
    if (!clientName.trim()) {
      nextErrors.clientName = "Client name is required."
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Enter a valid email address."
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    try {
      const saved = saveClient({
        id: editingClient?.id,
        companyId,
        contactId: contactId || null,
        convertedFromLeadId:
          editingClient?.convertedFromLeadId ?? presetFromLeadId ?? null,
        clientName,
        contactPerson,
        phone,
        email,
        address,
        businessCategory,
        status,
        joiningDate,
        assignedManagerId: assignedManagerId || null,
        notes,
      })
      onOpenChange(false)
      onSaved?.(saved)
      success(
        editingClient ? "Client Updated" : "Client Created",
        `${saved.clientName} saved in ${companyName}.`
      )
    } catch (err) {
      toastError(
        "Unable to save client",
        err instanceof Error ? err.message : "Client save failed."
      )
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        editingClient
          ? `Edit Client: ${editingClient.clientName}`
          : sourceLead
            ? `Onboard Client from Lead: ${sourceLead.leadName}`
            : "Add New Client"
      }
      description={`Company-isolated client profile for ${companyName}.`}
      submitLabel={editingClient ? "Save Changes" : "Create Client"}
      onSubmit={handleSubmit}
    >
      {matchCheck.exactConvertedLeadClient && !editingClient && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              Duplicate conversion blocked: client already exists
            </p>
            <p className="text-[11px]">
              <strong>{matchCheck.exactConvertedLeadClient.clientName}</strong>{" "}
              was already created from this won CRM lead.
            </p>
          </div>
        </div>
      )}

      {matchCheck.possibleDuplicateClients.length > 0 && (
        <div
          role="status"
          className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              Matching client contact found (
              {matchCheck.possibleDuplicateClients.length})
            </p>
            <p className="text-[11px]">
              Matches existing client:{" "}
              {matchCheck.possibleDuplicateClients
                .map((c) => c.clientName)
                .join(", ")}
              . Verify you are not creating a duplicate account.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextInput
          label="Client / Organization Name"
          required
          placeholder="e.g., Horizon Green Energy"
          value={clientName}
          onChange={(e) => {
            setClientName(e.target.value)
            if (errors.clientName)
              setErrors((p) => ({ ...p, clientName: undefined }))
          }}
          error={errors.clientName}
          containerClassName="sm:col-span-2"
        />

        <TextInput
          label="Contact Person"
          placeholder="Primary decision maker"
          value={contactPerson}
          onChange={(e) => setContactPerson(e.target.value)}
        />

        <TextInput
          label="Business Category"
          placeholder="e.g., Healthcare, CleanTech, Retail"
          value={businessCategory}
          onChange={(e) => setBusinessCategory(e.target.value)}
        />

        <EmailInput
          label="Email"
          placeholder="client@company.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            if (errors.email) setErrors((p) => ({ ...p, email: undefined }))
          }}
          error={errors.email}
        />

        <PhoneInput
          label="Phone"
          placeholder="+1 (555) 123-4567"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />

        <SelectInput
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as ClientStatus)}
          options={CLIENT_STATUSES.map((s) => ({ label: s, value: s }))}
        />

        <DatePickerInput
          label="Joining Date"
          value={joiningDate}
          onChange={(e) => setJoiningDate(e.target.value)}
        />

        <SelectInput
          label="Assigned Account Manager"
          value={assignedManagerId}
          onChange={(e) => setAssignedManagerId(e.target.value)}
          placeholder="Unassigned"
          options={companyStaff.map((m) => ({
            label: `${m.name} (${m.role})`,
            value: m.id,
          }))}
        />

        <SelectInput
          label="Link Existing CRM Contact (Optional)"
          value={contactId}
          onChange={(e) => setContactId(e.target.value)}
          placeholder="No linked contact"
          options={companyContacts.map((c) => ({
            label: `${c.contactName} (${c.phone})`,
            value: c.id,
          }))}
        />

        <TextInput
          label="Address"
          placeholder="Billing / registered address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          containerClassName="sm:col-span-2"
        />
      </div>

      <TextareaInput
        label="Notes"
        placeholder="Account context, onboarding agreements, or billing terms..."
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
    </FormDialog>
  )
}
