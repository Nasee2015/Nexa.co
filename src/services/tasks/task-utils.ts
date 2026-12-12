import type { CrmStaffMember } from "@/types/crm"
import type {
  TaskApprovalRecord,
  TaskAssignmentRecord,
  TaskDependencyRecord,
  TaskRecord,
  TaskWorkflowInstanceRecord,
  WorkflowTemplateStepRecord,
} from "@/types/tasks"

/**
 * Mirrors PostgreSQL recursive CTE `prevent_circular_task_dependency()`.
 * Returns true if linking `taskId -> dependsOnTaskId` introduces a cycle.
 */
export function wouldCreateCircularDependency(
  dependencies: TaskDependencyRecord[],
  companyId: string,
  taskId: string,
  dependsOnTaskId: string
): boolean {
  if (taskId === dependsOnTaskId) return true

  const visited = new Set<string>()
  const queue: string[] = [dependsOnTaskId]

  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) continue
    if (current === taskId) return true
    if (visited.has(current)) continue
    visited.add(current)

    for (const dep of dependencies) {
      if (dep.companyId === companyId && dep.taskId === current) {
        queue.push(dep.dependsOnTaskId)
      }
    }
  }

  return false
}

/**
 * Returns blocking prerequisite tasks for Finish-to-Start or Approval-Required links.
 */
export function getUnmetDependencies(
  tasks: TaskRecord[],
  dependencies: TaskDependencyRecord[],
  companyId: string,
  taskId: string
): TaskRecord[] {
  const blockers: TaskRecord[] = []
  for (const dep of dependencies) {
    if (
      dep.companyId !== companyId ||
      dep.taskId !== taskId ||
      (dep.dependencyType !== "Finish-to-Start" &&
        dep.dependencyType !== "Approval-Required")
    ) {
      continue
    }
    const prereq = tasks.find(
      (t) => t.id === dep.dependsOnTaskId && t.companyId === companyId
    )
    if (prereq && prereq.status !== "Completed") {
      blockers.push(prereq)
    }
  }
  return blockers
}

export function isTaskOverdue(
  task: TaskRecord,
  referenceDateIso: string = new Date().toISOString()
): boolean {
  if (
    !task.deadline ||
    task.status === "Completed" ||
    task.status === "Cancelled"
  ) {
    return false
  }
  const deadlineTs = Date.parse(task.deadline)
  const refTs = Date.parse(referenceDateIso)
  if (Number.isNaN(deadlineTs) || Number.isNaN(refTs)) return false
  return deadlineTs < refTs
}

export interface EmployeeWorkloadSummary {
  member: CrmStaffMember
  totalAssigned: number
  pendingCount: number
  inProgressCount: number
  submittedCount: number
  revisionCount: number
  completedCount: number
  overdueCount: number
  estimatedOpenHours: number
}

export function calculateEmployeeWorkloads(
  staff: CrmStaffMember[],
  tasks: TaskRecord[],
  assignments: TaskAssignmentRecord[],
  companyId: string,
  referenceDateIso: string = new Date().toISOString()
): EmployeeWorkloadSummary[] {
  const companyStaff = staff.filter(
    (m) => m.companyId === companyId && m.isActiveMember
  )

  return companyStaff.map((member) => {
    const memberTaskIds = new Set(
      assignments
        .filter(
          (a) =>
            a.companyId === companyId &&
            a.membershipId === member.id &&
            a.status === "Active"
        )
        .map((a) => a.taskId)
    )

    const memberTasks = tasks.filter(
      (t) => t.companyId === companyId && memberTaskIds.has(t.id)
    )

    let pendingCount = 0
    let inProgressCount = 0
    let submittedCount = 0
    let revisionCount = 0
    let completedCount = 0
    let overdueCount = 0
    let estimatedOpenHours = 0

    for (const t of memberTasks) {
      if (t.status === "Pending") pendingCount += 1
      else if (t.status === "In Progress") inProgressCount += 1
      else if (t.status === "Submitted") submittedCount += 1
      else if (t.status === "Revision Required") revisionCount += 1
      else if (t.status === "Completed") completedCount += 1

      if (t.status !== "Completed" && t.status !== "Cancelled") {
        estimatedOpenHours += t.estimatedHours ?? 0
        if (isTaskOverdue(t, referenceDateIso)) {
          overdueCount += 1
        }
      }
    }

    return {
      member,
      totalAssigned: memberTasks.length,
      pendingCount,
      inProgressCount,
      submittedCount,
      revisionCount,
      completedCount,
      overdueCount,
      estimatedOpenHours,
    }
  })
}

export function canAdvanceWorkflowInstance(params: {
  instance: TaskWorkflowInstanceRecord
  steps: WorkflowTemplateStepRecord[]
  tasks: TaskRecord[]
  approvals: TaskApprovalRecord[]
}): { allowed: boolean; reason?: string; nextStep: WorkflowTemplateStepRecord | null } {
  const { instance, steps, tasks, approvals } = params
  const templateSteps = steps
    .filter(
      (s) =>
        s.companyId === instance.companyId &&
        s.templateId === instance.templateId
    )
    .sort((a, b) => a.stepOrder - b.stepOrder)

  if (templateSteps.length === 0) {
    return {
      allowed: false,
      reason: "Workflow template has no configured steps.",
      nextStep: null,
    }
  }

  if (!instance.currentStepId) {
    return { allowed: true, nextStep: templateSteps[0] }
  }

  const currentIdx = templateSteps.findIndex(
    (s) => s.id === instance.currentStepId
  )
  const currentStep = currentIdx >= 0 ? templateSteps[currentIdx] : null
  if (!currentStep) {
    return {
      allowed: false,
      reason: "Current workflow step could not be resolved.",
      nextStep: null,
    }
  }

  const stepTask = tasks.find(
    (t) =>
      t.companyId === instance.companyId &&
      t.workflowInstanceId === instance.id &&
      t.workflowStepId === currentStep.id
  )

  if (currentStep.requiresApproval) {
    const approved =
      stepTask &&
      (stepTask.status === "Completed" ||
        approvals.some(
          (ap) =>
            ap.companyId === instance.companyId &&
            ap.taskId === stepTask.id &&
            ap.status === "Approved"
        ))
    if (!approved) {
      return {
        allowed: false,
        reason: `Step "${currentStep.stepName}" requires authorized approval before progressing.`,
        nextStep: null,
      }
    }
  } else if (stepTask && stepTask.status !== "Completed") {
    return {
      allowed: false,
      reason: `Complete task "${stepTask.title}" before advancing past ${currentStep.stepName}.`,
      nextStep: null,
    }
  }

  const nextStep = templateSteps[currentIdx + 1] ?? null
  return { allowed: true, nextStep }
}
