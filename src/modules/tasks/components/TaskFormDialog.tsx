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
import { useTasks } from "@/hooks/use-tasks"
import { useToast } from "@/hooks/use-toast"
import type {
  TaskPriority,
  TaskRecord,
  TaskStatus,
  TaskType,
} from "@/types/tasks"

export interface TaskFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  companyName: string
  editingTask?: TaskRecord | null
  presetProjectId?: string
}

const TASK_TYPES: TaskType[] = [
  "Deliverable",
  "Milestone",
  "Review",
  "Approval",
  "Revision",
  "Admin",
  "Custom",
]

const TASK_PRIORITIES: TaskPriority[] = ["Low", "Medium", "High", "Urgent"]

const TASK_STATUSES: TaskStatus[] = [
  "Pending",
  "In Progress",
  "Submitted",
  "Revision Required",
  "Completed",
  "Cancelled",
]

export const TaskFormDialog: React.FC<TaskFormDialogProps> = (props) => {
  const formKey = `${props.companyId}-${props.editingTask?.id ?? "new"}-${props.presetProjectId ?? ""}-${props.open ? "1" : "0"}`
  return <TaskFormDialogInner key={formKey} {...props} />
}

const TaskFormDialogInner: React.FC<TaskFormDialogProps> = ({
  open,
  onOpenChange,
  companyId,
  companyName,
  editingTask = null,
  presetProjectId,
}) => {
  const { staff } = useCrm()
  const { projects, projectServices, services } = useDelivery()
  const { saveTask } = useTasks()
  const { success, error: toastError } = useToast()

  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === companyId),
    [projects, companyId]
  )
  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === companyId && s.isActiveMember),
    [staff, companyId]
  )

  const [projectId, setProjectId] = React.useState(
    editingTask?.projectId ?? presetProjectId ?? companyProjects[0]?.id ?? ""
  )
  const [projectServiceId, setProjectServiceId] = React.useState(
    editingTask?.projectServiceId ?? ""
  )
  const [title, setTitle] = React.useState(editingTask?.title ?? "")
  const [description, setDescription] = React.useState(
    editingTask?.description ?? ""
  )
  const [taskType, setTaskType] = React.useState<TaskType>(
    editingTask?.taskType ?? "Deliverable"
  )
  const [priority, setPriority] = React.useState<TaskPriority>(
    editingTask?.priority ?? "Medium"
  )
  const [status, setStatus] = React.useState<TaskStatus>(
    editingTask?.status ?? "Pending"
  )
  const [startDate, setStartDate] = React.useState(
    () => editingTask?.startDate ?? new Date().toISOString().slice(0, 10)
  )
  const [deadline, setDeadline] = React.useState(() =>
    editingTask?.deadline
      ? editingTask.deadline.slice(0, 10)
      : new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10)
  )
  const [estimatedHours, setEstimatedHours] = React.useState(
    editingTask?.estimatedHours !== null &&
      editingTask?.estimatedHours !== undefined
      ? String(editingTask.estimatedHours)
      : "4"
  )
  const [selectedAssignees, setSelectedAssignees] = React.useState<string[]>(
    []
  )
  const [errors, setErrors] = React.useState<{
    projectId?: string
    title?: string
  }>({})

  const scopedProjectServices = React.useMemo(
    () =>
      projectServices.filter(
        (ps) => ps.companyId === companyId && ps.projectId === projectId
      ),
    [projectServices, companyId, projectId]
  )

  const toggleAssignee = (memId: string) => {
    setSelectedAssignees((prev) =>
      prev.includes(memId) ? prev.filter((id) => id !== memId) : [...prev, memId]
    )
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const nextErrors: { projectId?: string; title?: string } = {}
    if (!projectId) nextErrors.projectId = "Select a company project."
    if (!title.trim()) nextErrors.title = "Task title is required."

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    try {
      const deadlineIso = deadline ? `${deadline}T17:00:00.000Z` : ""
      const saved = saveTask({
        id: editingTask?.id,
        companyId,
        projectId,
        projectServiceId: projectServiceId || null,
        title,
        description,
        taskType,
        priority,
        status,
        startDate,
        deadline: deadlineIso,
        estimatedHours:
          estimatedHours.trim() !== ""
            ? Number.parseFloat(estimatedHours)
            : null,
        initialAssigneeIds: editingTask ? undefined : selectedAssignees,
      })
      onOpenChange(false)
      success(
        editingTask ? "Task Updated" : "Task Created",
        `${saved.title} saved in ${companyName}.`
      )
    } catch (err) {
      toastError(
        "Unable to save task",
        err instanceof Error ? err.message : "Task save failed."
      )
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editingTask ? `Edit Task: ${editingTask.title}` : "Create New Task"}
      description={`Scoped to ${companyName}. Assign multiple employees and configure deadlines.`}
      submitLabel={editingTask ? "Save Changes" : "Create Task"}
      onSubmit={handleSubmit}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectInput
          label="Project"
          required
          value={projectId}
          onChange={(e) => {
            setProjectId(e.target.value)
            setProjectServiceId("")
            if (errors.projectId)
              setErrors((p) => ({ ...p, projectId: undefined }))
          }}
          error={errors.projectId}
          placeholder="Select project..."
          options={companyProjects.map((p) => ({
            label: `${p.projectCode} — ${p.projectName}`,
            value: p.id,
          }))}
        />

        <SelectInput
          label="Linked Project Service (Optional)"
          value={projectServiceId}
          onChange={(e) => setProjectServiceId(e.target.value)}
          placeholder="General project task"
          options={scopedProjectServices.map((ps) => {
            const srv = services.find((s) => s.id === ps.serviceId)
            return {
              label: srv?.serviceName ?? ps.serviceId,
              value: ps.id,
            }
          })}
        />

        <TextInput
          label="Task Title"
          required
          placeholder="e.g., Edit 60s Product Launch Reel"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            if (errors.title) setErrors((p) => ({ ...p, title: undefined }))
          }}
          error={errors.title}
          containerClassName="sm:col-span-2"
        />

        <SelectInput
          label="Task Type"
          value={taskType}
          onChange={(e) => setTaskType(e.target.value as TaskType)}
          options={TASK_TYPES.map((t) => ({ label: t, value: t }))}
        />

        <SelectInput
          label="Priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskPriority)}
          options={TASK_PRIORITIES.map((p) => ({ label: p, value: p }))}
        />

        <SelectInput
          label="Task Status"
          value={status}
          onChange={(e) => setStatus(e.target.value as TaskStatus)}
          options={TASK_STATUSES.map((s) => ({ label: s, value: s }))}
        />

        <NumberInput
          label="Estimated Hours"
          min="0"
          step="0.5"
          value={estimatedHours}
          onChange={(e) => setEstimatedHours(e.target.value)}
        />

        <DatePickerInput
          label="Start Date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
        />

        <DatePickerInput
          label="Deadline"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
        />
      </div>

      {!editingTask && companyStaff.length > 0 && (
        <div className="space-y-2 rounded-md border border-border p-3">
          <p className="text-xs font-semibold text-foreground">
            Assign Employees (Multiple Allowed)
          </p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {companyStaff.map((member) => {
              const checked = selectedAssignees.includes(member.id)
              return (
                <label
                  key={member.id}
                  className="flex items-center gap-2 rounded px-2 py-1 text-xs hover:bg-muted/50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleAssignee(member.id)}
                    className="rounded border-input"
                  />
                  <span className="font-medium truncate">{member.name}</span>
                  <span className="ml-auto text-[11px] text-muted-foreground">
                    {member.role}
                  </span>
                </label>
              )
            })}
          </div>
        </div>
      )}

      <TextareaInput
        label="Instructions & Acceptance Criteria"
        placeholder="Describe deliverables, specs, or review requirements..."
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
    </FormDialog>
  )
}
