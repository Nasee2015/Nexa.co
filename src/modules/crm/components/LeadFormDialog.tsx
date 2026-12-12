import * as React from "react"
import { AlertTriangle } from "lucide-react"
import { FormDialog } from "@/components/dialogs"
import {
  EmailInput,
  PhoneInput,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/forms"
import { useCrm } from "@/hooks/use-crm"
import { useToast } from "@/hooks/use-toast"
import { detectDuplicateLeads } from "@/services/crm"
import type { LeadPriority, LeadRecord } from "@/types/crm"

export interface LeadFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  companyName: string
  editingLead?: LeadRecord | null
  initialStageId?: string
}

const PRIORITIES: LeadPriority[] = ["Low", "Medium", "High", "Urgent"]

export const LeadFormDialog: React.FC<LeadFormDialogProps> = (props) => {
  const formKey = `${props.companyId}-${props.editingLead?.id ?? "new"}-${props.initialStageId ?? ""}-${props.open ? "1" : "0"}`
  return <LeadFormDialogInner key={formKey} {...props} />
}

const LeadFormDialogInner: React.FC<LeadFormDialogProps> = ({
  open,
  onOpenChange,
  companyId,
  companyName,
  editingLead = null,
  initialStageId,
}) => {
  const { leads, pipelines, stages, sources, staff, saveLead } = useCrm()
  const { success, error: toastError } = useToast()

  const companyPipelines = React.useMemo(
    () => pipelines.filter((p) => p.companyId === companyId && p.isActive),
    [pipelines, companyId]
  )
  const defaultPipeline =
    companyPipelines.find((p) => p.isDefault) ?? companyPipelines[0]

  const companySources = React.useMemo(
    () => sources.filter((s) => s.companyId === companyId && s.isActive),
    [sources, companyId]
  )
  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === companyId && s.isActiveMember),
    [staff, companyId]
  )

  const initialPipelineId = editingLead
    ? editingLead.pipelineId
    : (defaultPipeline?.id ?? "")
  const initialFirstStage = stages
    .filter((s) => s.pipelineId === initialPipelineId && s.companyId === companyId)
    .sort((a, b) => a.sortOrder - b.sortOrder)[0]

  const [leadName, setLeadName] = React.useState(editingLead?.leadName ?? "")
  const [email, setEmail] = React.useState(editingLead?.email ?? "")
  const [phone, setPhone] = React.useState(editingLead?.phone ?? "")
  const [sourceId, setSourceId] = React.useState(
    editingLead ? (editingLead.sourceId ?? "") : (companySources[0]?.id ?? "")
  )
  const [pipelineId, setPipelineId] = React.useState(initialPipelineId)
  const [stageId, setStageId] = React.useState(
    editingLead
      ? editingLead.stageId
      : (initialStageId ?? initialFirstStage?.id ?? "")
  )
  const [assignedTo, setAssignedTo] = React.useState(
    editingLead?.assignedTo ?? ""
  )
  const [priority, setPriority] = React.useState<LeadPriority>(
    editingLead?.priority ?? "Medium"
  )
  const [notes, setNotes] = React.useState(editingLead?.notes ?? "")
  const [errors, setErrors] = React.useState<{
    leadName?: string
    email?: string
    phone?: string
    pipelineId?: string
    stageId?: string
  }>({})

  const pipelineStages = React.useMemo(
    () =>
      stages
        .filter((s) => s.pipelineId === pipelineId && s.companyId === companyId)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [stages, pipelineId, companyId]
  )

  const duplicates = React.useMemo(
    () =>
      detectDuplicateLeads(
        leads,
        companyId,
        phone,
        email,
        editingLead?.id
      ),
    [leads, companyId, phone, email, editingLead?.id]
  )

  const handlePipelineChange = (nextPipelineId: string) => {
    setPipelineId(nextPipelineId)
    const firstStage = stages
      .filter((s) => s.pipelineId === nextPipelineId && s.companyId === companyId)
      .sort((a, b) => a.sortOrder - b.sortOrder)[0]
    setStageId(firstStage?.id ?? "")
  }

  const validate = (): boolean => {
    const next: typeof errors = {}
    if (!leadName.trim()) {
      next.leadName = "Lead / enquiry name is required."
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = "Enter a valid email address."
    }
    if (!phone.trim() && !email.trim()) {
      next.phone = "Provide at least a phone number or email address."
    }
    if (!pipelineId) {
      next.pipelineId = "Select a pipeline."
    }
    if (!stageId) {
      next.stageId = "Select a pipeline stage."
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!validate()) {
      toastError("Validation failed", "Fix highlighted lead fields.")
      return
    }

    try {
      const saved = saveLead({
        id: editingLead?.id,
        companyId,
        leadName,
        email,
        phone,
        sourceId: sourceId || null,
        pipelineId,
        stageId,
        assignedTo: assignedTo || null,
        priority,
        notes,
      })
      onOpenChange(false)
      success(
        editingLead ? "Lead Updated (Demo)" : "Lead Created (Demo)",
        `${saved.leadName} saved in ${companyName}.`
      )
    } catch (err) {
      toastError(
        "Unable to save lead",
        err instanceof Error ? err.message : "Save failed."
      )
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editingLead ? `Edit Lead: ${editingLead.leadName}` : "Add New Lead"}
      description={`Scoped to ${companyName}. Duplicate phones generate warnings without blocking multi-enquiry contacts.`}
      submitLabel={editingLead ? "Save Changes" : "Create Lead"}
      onSubmit={handleSubmit}
    >
      {duplicates.length > 0 && (
        <div
          role="status"
          className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">
              Possible duplicate contact detected ({duplicates.length} match
              {duplicates.length > 1 ? "es" : ""})
            </p>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
              {duplicates.slice(0, 3).map((m) => (
                <li key={m.lead.id}>
                  <strong>{m.lead.leadName}</strong> ({m.lead.status}) — matched by{" "}
                  {m.matchReason.replace("_", " ")}
                </li>
              ))}
            </ul>
            <p className="text-[11px] opacity-90">
              You may still proceed if this is a separate child or service enquiry for the same contact.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextInput
          label="Lead / Enquiry Name"
          required
          placeholder="e.g., Arjun Patel — Grade 9 Enquiry"
          value={leadName}
          onChange={(e) => {
            setLeadName(e.target.value)
            if (errors.leadName) setErrors((p) => ({ ...p, leadName: undefined }))
          }}
          error={errors.leadName}
          containerClassName="sm:col-span-2"
        />

        <PhoneInput
          label="Phone Number"
          placeholder="+1 (212) 555-0199"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value)
            if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }))
          }}
          error={errors.phone}
        />

        <EmailInput
          label="Email Address"
          placeholder="contact@example.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            if (errors.email) setErrors((p) => ({ ...p, email: undefined }))
          }}
          error={errors.email}
        />

        <SelectInput
          label="Pipeline"
          required
          value={pipelineId}
          onChange={(e) => handlePipelineChange(e.target.value)}
          error={errors.pipelineId}
          options={companyPipelines.map((p) => ({
            label: p.name,
            value: p.id,
          }))}
        />

        <SelectInput
          label="Stage"
          required
          value={stageId}
          onChange={(e) => setStageId(e.target.value)}
          error={errors.stageId}
          options={pipelineStages.map((s) => ({
            label: `${s.name} (${s.probability}%)`,
            value: s.id,
          }))}
        />

        <SelectInput
          label="Lead Source"
          placeholder="Select source"
          value={sourceId}
          onChange={(e) => setSourceId(e.target.value)}
          options={companySources.map((s) => ({ label: s.name, value: s.id }))}
        />

        <SelectInput
          label="Assign To (Active Staff)"
          placeholder="Unassigned"
          value={assignedTo}
          onChange={(e) => setAssignedTo(e.target.value)}
          options={companyStaff.map((s) => ({
            label: `${s.name}${s.isAvailable ? "" : " (Unavailable)"}`,
            value: s.id,
          }))}
        />

        <SelectInput
          label="Priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as LeadPriority)}
          options={PRIORITIES.map((p) => ({ label: p, value: p }))}
        />
      </div>

      <TextareaInput
        label="Notes"
        placeholder="Capture enquiry context, course/service interest, or follow-up details..."
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
    </FormDialog>
  )
}
