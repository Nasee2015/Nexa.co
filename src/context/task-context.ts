import * as React from "react"
import type {
  ApprovalStatus,
  DependencyType,
  ResponsibilityType,
  TaskApprovalRecord,
  TaskAssignmentHistoryRecord,
  TaskAssignmentRecord,
  TaskCommentRecord,
  TaskDependencyRecord,
  TaskPriority,
  TaskRecord,
  TaskRevisionRecord,
  TaskStatus,
  TaskSubmissionFileRecord,
  TaskSubmissionRecord,
  TaskType,
  TaskWorkflowHistoryRecord,
  TaskWorkflowInstanceRecord,
  WorkflowTemplateRecord,
  WorkflowTemplateStepRecord,
} from "@/types/tasks"

export interface CreateOrUpdateTaskInput {
  id?: string
  companyId: string
  projectId: string
  projectServiceId?: string | null
  parentTaskId?: string | null
  workflowInstanceId?: string | null
  workflowStepId?: string | null
  title: string
  description: string
  taskType: TaskType
  priority: TaskPriority
  status: TaskStatus
  startDate: string
  deadline: string
  estimatedHours: number | null
  initialAssigneeIds?: string[]
}

export interface SubmitWorkInput {
  companyId: string
  taskId: string
  submittedById: string
  submittedByName: string
  description: string
  files: Array<{
    fileName: string
    mimeType: string
    fileSizeBytes: number
  }>
}

export interface StartWorkflowInstanceInput {
  companyId: string
  projectId: string
  projectServiceId?: string | null
  templateId: string
  initialAssigneeId?: string | null
}

export interface TaskContextValue {
  tasks: TaskRecord[]
  assignments: TaskAssignmentRecord[]
  dependencies: TaskDependencyRecord[]
  comments: TaskCommentRecord[]
  assignmentHistory: TaskAssignmentHistoryRecord[]
  submissions: TaskSubmissionRecord[]
  submissionFiles: TaskSubmissionFileRecord[]
  approvals: TaskApprovalRecord[]
  revisions: TaskRevisionRecord[]
  workflowTemplates: WorkflowTemplateRecord[]
  workflowSteps: WorkflowTemplateStepRecord[]
  workflowInstances: TaskWorkflowInstanceRecord[]
  workflowHistory: TaskWorkflowHistoryRecord[]
  saveTask: (input: CreateOrUpdateTaskInput) => TaskRecord
  updateTaskStatus: (companyId: string, taskId: string, status: TaskStatus) => void
  assignTaskMember: (params: {
    companyId: string
    taskId: string
    membershipId: string
    responsibilityType: ResponsibilityType
    replaceFromMembershipId?: string | null
    reason?: string
  }) => void
  removeTaskAssignment: (
    companyId: string,
    taskId: string,
    membershipId: string,
    reason?: string
  ) => void
  addTaskDependency: (
    companyId: string,
    taskId: string,
    dependsOnTaskId: string,
    dependencyType: DependencyType
  ) => void
  removeTaskDependency: (companyId: string, dependencyId: string) => void
  addTaskComment: (
    companyId: string,
    taskId: string,
    userId: string,
    authorName: string,
    comment: string
  ) => void
  submitTaskWork: (input: SubmitWorkInput) => TaskSubmissionRecord
  reviewSubmission: (params: {
    companyId: string
    submissionId: string
    decision: Exclude<ApprovalStatus, "Pending Review">
    reviewerId: string
    reviewerName: string
    comments: string
  }) => void
  startWorkflowInstance: (
    input: StartWorkflowInstanceInput
  ) => TaskWorkflowInstanceRecord
  advanceWorkflowInstance: (
    companyId: string,
    instanceId: string,
    mode?: "Manual" | "Automatic"
  ) => void
}

export const TaskContext = React.createContext<TaskContextValue | undefined>(
  undefined
)
