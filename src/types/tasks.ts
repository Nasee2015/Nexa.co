export type TaskStatus =
  | "Pending"
  | "In Progress"
  | "Submitted"
  | "Revision Required"
  | "Completed"
  | "Cancelled"

export type TaskPriority = "Low" | "Medium" | "High" | "Urgent"

export type TaskType =
  | "Deliverable"
  | "Milestone"
  | "Review"
  | "Approval"
  | "Revision"
  | "Admin"
  | "Custom"

export type ResponsibilityType =
  | "Owner"
  | "Contributor"
  | "Reviewer"
  | "Approver"

export type TaskAssignmentStatus = "Active" | "Removed" | "Completed"

export type DependencyType =
  | "Finish-to-Start"
  | "Start-to-Start"
  | "Approval-Required"

export type SubmissionStatus =
  | "Submitted"
  | "Under Review"
  | "Superseded"
  | "Approved"
  | "Revision Requested"
  | "Rejected"

export type ApprovalStatus =
  | "Pending Review"
  | "Approved"
  | "Revision Requested"
  | "Rejected"

export type RevisionStatus =
  | "Open"
  | "In Progress"
  | "Resubmitted"
  | "Resolved"

export type WorkflowInstanceStatus =
  | "Not Started"
  | "In Progress"
  | "Awaiting Approval"
  | "Completed"
  | "Paused"
  | "Cancelled"

export interface TaskRecord {
  id: string
  companyId: string
  projectId: string
  projectServiceId: string | null
  parentTaskId: string | null
  workflowInstanceId: string | null
  workflowStepId: string | null
  title: string
  description: string
  taskType: TaskType
  priority: TaskPriority
  status: TaskStatus
  startDate: string
  deadline: string
  estimatedHours: number | null
  completedAt: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface TaskAssignmentRecord {
  id: string
  companyId: string
  taskId: string
  membershipId: string
  assignedBy: string
  responsibilityType: ResponsibilityType
  assignedAt: string
  status: TaskAssignmentStatus
}

export interface TaskDependencyRecord {
  id: string
  companyId: string
  taskId: string
  dependsOnTaskId: string
  dependencyType: DependencyType
  createdAt: string
}

export interface TaskCommentRecord {
  id: string
  companyId: string
  taskId: string
  userId: string
  authorName: string
  comment: string
  createdAt: string
}

export interface TaskAssignmentHistoryRecord {
  id: string
  companyId: string
  taskId: string
  fromMembershipId: string | null
  toMembershipId: string | null
  changedBy: string
  reason: string
  createdAt: string
}

export interface TaskSubmissionFileRecord {
  id: string
  companyId: string
  submissionId: string
  fileRecordId: string | null
  fileName: string
  mimeType: string
  fileSizeBytes: number
  createdAt: string
}

export interface TaskSubmissionRecord {
  id: string
  companyId: string
  taskId: string
  submittedBy: string
  submittedByName: string
  submissionVersion: number
  description: string
  status: SubmissionStatus
  submittedAt: string
}

export interface TaskApprovalRecord {
  id: string
  companyId: string
  taskId: string
  submissionId: string
  reviewedBy: string | null
  reviewedByName: string | null
  status: ApprovalStatus
  comments: string
  reviewedAt: string | null
  createdAt: string
}

export interface TaskRevisionRecord {
  id: string
  companyId: string
  taskId: string
  submissionId: string
  requestedBy: string
  requestedByName: string
  revisionReason: string
  revisionNumber: number
  status: RevisionStatus
  createdAt: string
  completedAt: string | null
}

export interface WorkflowTemplateRecord {
  id: string
  companyId: string
  serviceId: string | null
  name: string
  description: string
  autoAdvanceEnabled: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface WorkflowTemplateStepRecord {
  id: string
  companyId: string
  templateId: string
  stepOrder: number
  stepName: string
  taskType: TaskType
  requiresApproval: boolean
  autoAdvanceOnComplete: boolean
  dependsOnPreviousStep: boolean
  defaultResponsibilityType: ResponsibilityType
  estimatedHours: number | null
  createdAt: string
}

export interface TaskWorkflowInstanceRecord {
  id: string
  companyId: string
  projectId: string
  projectServiceId: string | null
  templateId: string
  currentStepId: string | null
  status: WorkflowInstanceStatus
  startedAt: string | null
  completedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface TaskWorkflowHistoryRecord {
  id: string
  companyId: string
  workflowInstanceId: string
  taskId: string | null
  fromStepId: string | null
  toStepId: string | null
  eventType:
    | "workflow_started"
    | "step_activated"
    | "step_completed"
    | "approval_gate_passed"
    | "workflow_completed"
    | "workflow_paused"
  transitionMode: "Manual" | "Automatic"
  actorName: string
  notes: string
  createdAt: string
}
