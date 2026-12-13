import type {
  TaskApprovalRecord,
  TaskAssignmentHistoryRecord,
  TaskAssignmentRecord,
  TaskCommentRecord,
  TaskDependencyRecord,
  TaskRecord,
  TaskRevisionRecord,
  TaskSubmissionFileRecord,
  TaskSubmissionRecord,
  TaskWorkflowHistoryRecord,
  TaskWorkflowInstanceRecord,
  WorkflowTemplateRecord,
  WorkflowTemplateStepRecord,
} from "@/types/tasks"

export const initialWorkflowTemplates: WorkflowTemplateRecord[] = []
export const initialWorkflowTemplateSteps: WorkflowTemplateStepRecord[] = []
export const initialWorkflowInstances: TaskWorkflowInstanceRecord[] = []
export const initialWorkflowHistory: TaskWorkflowHistoryRecord[] = []
export const initialTasks: TaskRecord[] = []
export const initialTaskAssignments: TaskAssignmentRecord[] = []
export const initialTaskDependencies: TaskDependencyRecord[] = []
export const initialTaskComments: TaskCommentRecord[] = []
export const initialTaskAssignmentHistory: TaskAssignmentHistoryRecord[] = []
export const initialTaskSubmissions: TaskSubmissionRecord[] = []
export const initialTaskSubmissionFiles: TaskSubmissionFileRecord[] = []
export const initialTaskApprovals: TaskApprovalRecord[] = []
export const initialTaskRevisions: TaskRevisionRecord[] = []
