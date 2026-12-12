import * as React from "react"
import { FormDialog } from "@/components/dialogs"
import {
  DatePickerInput,
  NumberInput,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/forms"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { useToast } from "@/hooks/use-toast"
import {
  generateNextProjectCode,
  getAllowedNextProjectStatuses,
} from "@/services/delivery"
import type {
  ProjectPriority,
  ProjectRecord,
  ProjectStatus,
} from "@/types/delivery"

export interface ProjectFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  companyName: string
  companyCode: string
  editingProject?: ProjectRecord | null
  presetClientId?: string | null
  onSaved?: (project: ProjectRecord) => void
}

const PRIORITIES: ProjectPriority[] = ["Low", "Medium", "High", "Critical"]

export const ProjectFormDialog: React.FC<ProjectFormDialogProps> = (props) => {
  const formKey = `${props.companyId}-${props.editingProject?.id ?? "new"}-${props.presetClientId ?? ""}-${props.open ? "1" : "0"}`
  return <ProjectFormDialogInner key={formKey} {...props} />
}

const ProjectFormDialogInner: React.FC<ProjectFormDialogProps> = ({
  open,
  onOpenChange,
  companyId,
  companyName,
  companyCode,
  editingProject = null,
  presetClientId = null,
  onSaved,
}) => {
  const { staff } = useCrm()
  const { clients, projects, services, saveProject } = useDelivery()
  const { success, error: toastError } = useToast()

  const companyClients = React.useMemo(
    () =>
      clients.filter(
        (c) => c.companyId === companyId && c.status !== "Archived"
      ),
    [clients, companyId]
  )
  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === companyId && s.isActiveMember),
    [staff, companyId]
  )
  const companyServices = React.useMemo(
    () => services.filter((s) => s.companyId === companyId && s.isActive),
    [services, companyId]
  )

  const suggestedCode = React.useMemo(
    () => generateNextProjectCode(companyId, companyCode, projects),
    [companyId, companyCode, projects]
  )

  const [clientId, setClientId] = React.useState(
    editingProject?.clientId ?? presetClientId ?? companyClients[0]?.id ?? ""
  )
  const [projectName, setProjectName] = React.useState(
    editingProject?.projectName ?? ""
  )
  const [projectCode, setProjectCode] = React.useState(
    editingProject?.projectCode ?? suggestedCode
  )
  const [managerId, setManagerId] = React.useState(
    editingProject?.managerId ?? ""
  )
  const [startDate, setStartDate] = React.useState(
    () => editingProject?.startDate ?? new Date().toISOString().slice(0, 10)
  )
  const [endDate, setEndDate] = React.useState(editingProject?.endDate ?? "")
  const [priority, setPriority] = React.useState<ProjectPriority>(
    editingProject?.priority ?? "Medium"
  )
  const [budget, setBudget] = React.useState(
    editingProject ? String(editingProject.budget) : "0"
  )
  const [status, setStatus] = React.useState<ProjectStatus>(
    editingProject?.status ?? "Planned"
  )
  const [description, setDescription] = React.useState(
    editingProject?.description ?? ""
  )
  const [selectedServiceIds, setSelectedServiceIds] = React.useState<string[]>(
    []
  )
  const [errors, setErrors] = React.useState<{
    clientId?: string
    projectName?: string
    projectCode?: string
    endDate?: string
  }>({})

  const allowedStatuses: ProjectStatus[] = editingProject
    ? [
        editingProject.status,
        ...getAllowedNextProjectStatuses(editingProject.status),
      ]
    : ["Draft", "Planned", "Active"]

  const toggleInitialService = (srvId: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(srvId)
        ? prev.filter((id) => id !== srvId)
        : [...prev, srvId]
    )
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const nextErrors: {
      clientId?: string
      projectName?: string
      projectCode?: string
      endDate?: string
    } = {}

    if (!clientId) {
      nextErrors.clientId = "Please select a company client."
    }
    if (!projectName.trim()) {
      nextErrors.projectName = "Project name is required."
    }
    if (!projectCode.trim()) {
      nextErrors.projectCode = "Project code is required."
    }
    if (startDate && endDate && endDate < startDate) {
      nextErrors.endDate = "End date must be on or after start date."
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    try {
      const saved = saveProject({
        id: editingProject?.id,
        companyId,
        companyCode,
        clientId,
        projectName,
        projectCode,
        managerId: managerId || null,
        startDate,
        endDate,
        priority,
        budget: Number.parseFloat(budget || "0") || 0,
        status,
        description,
        initialServiceIds: editingProject ? undefined : selectedServiceIds,
      })
      onOpenChange(false)
      onSaved?.(saved)
      success(
        editingProject ? "Project Updated" : "Project Created",
        `${saved.projectCode} — ${saved.projectName} saved.`
      )
    } catch (err) {
      toastError(
        "Unable to save project",
        err instanceof Error ? err.message : "Project save failed."
      )
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        editingProject
          ? `Edit Project: ${editingProject.projectCode}`
          : "Create New Project"
      }
      description={`Scoped to ${companyName}. Enforces unique project codes and same-company client/manager integrity.`}
      submitLabel={editingProject ? "Save Project" : "Create Project"}
      onSubmit={handleSubmit}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectInput
          label="Client Account"
          required
          value={clientId}
          onChange={(e) => {
            setClientId(e.target.value)
            if (errors.clientId)
              setErrors((p) => ({ ...p, clientId: undefined }))
          }}
          error={errors.clientId}
          placeholder="Select client..."
          options={companyClients.map((c) => ({
            label: c.clientName,
            value: c.id,
          }))}
          containerClassName="sm:col-span-2"
        />

        <TextInput
          label="Project Name"
          required
          placeholder="e.g., Q1 Brand Launch & Paid Acquisition"
          value={projectName}
          onChange={(e) => {
            setProjectName(e.target.value)
            if (errors.projectName)
              setErrors((p) => ({ ...p, projectName: undefined }))
          }}
          error={errors.projectName}
        />

        <TextInput
          label="Project Code"
          required
          placeholder={suggestedCode}
          value={projectCode}
          onChange={(e) => {
            setProjectCode(e.target.value.toUpperCase())
            if (errors.projectCode)
              setErrors((p) => ({ ...p, projectCode: undefined }))
          }}
          error={errors.projectCode}
        />

        <SelectInput
          label="Project Manager"
          value={managerId}
          onChange={(e) => setManagerId(e.target.value)}
          placeholder="Unassigned"
          options={companyStaff.map((m) => ({
            label: `${m.name} (${m.role})`,
            value: m.id,
          }))}
        />

        <SelectInput
          label="Workflow Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as ProjectStatus)}
          options={allowedStatuses.map((s) => ({ label: s, value: s }))}
        />

        <DatePickerInput
          label="Start Date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
        />

        <DatePickerInput
          label="Target End Date"
          value={endDate}
          onChange={(e) => {
            setEndDate(e.target.value)
            if (errors.endDate)
              setErrors((p) => ({ ...p, endDate: undefined }))
          }}
          error={errors.endDate}
        />

        <SelectInput
          label="Priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as ProjectPriority)}
          options={PRIORITIES.map((p) => ({ label: p, value: p }))}
        />

        <NumberInput
          label="Project Budget (USD)"
          min="0"
          step="100"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
        />
      </div>

      {!editingProject && companyServices.length > 0 && (
        <div className="space-y-2 rounded-md border border-border p-3">
          <p className="text-xs font-semibold text-foreground">
            Attach Initial Services (Snapshots Agreed Price)
          </p>
          <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto sm:grid-cols-2">
            {companyServices.map((srv) => {
              const checked = selectedServiceIds.includes(srv.id)
              return (
                <label
                  key={srv.id}
                  className="flex items-center gap-2 rounded px-2 py-1 text-xs hover:bg-muted/50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleInitialService(srv.id)}
                    className="rounded border-input"
                  />
                  <span className="truncate font-medium">
                    {srv.serviceName}
                  </span>
                  <span className="ml-auto text-[11px] text-muted-foreground shrink-0">
                    ${srv.defaultPrice}
                  </span>
                </label>
              )
            })}
          </div>
        </div>
      )}

      <TextareaInput
        label="Project Scope & Description"
        placeholder="Summarize deliverables, milestones, and client expectations..."
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
    </FormDialog>
  )
}
