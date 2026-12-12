import * as React from "react"
import {
  initialTaskApprovals,
  initialTaskAssignmentHistory,
  initialTaskAssignments,
  initialTaskComments,
  initialTaskDependencies,
  initialTaskRevisions,
  initialTasks,
  initialTaskSubmissionFiles,
  initialTaskSubmissions,
  initialWorkflowHistory,
  initialWorkflowInstances,
  initialWorkflowTemplates,
  initialWorkflowTemplateSteps,
} from "@/config/tasks-demo"
import { useAuth } from "@/hooks/use-auth"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import {
  canAdvanceWorkflowInstance,
  getUnmetDependencies,
  wouldCreateCircularDependency,
} from "@/services/tasks"
import type {
  ApprovalStatus,
  DependencyType,
  ResponsibilityType,
  TaskApprovalRecord,
  TaskAssignmentHistoryRecord,
  TaskAssignmentRecord,
  TaskCommentRecord,
  TaskDependencyRecord,
  TaskRecord,
  TaskRevisionRecord,
  TaskStatus,
  TaskSubmissionFileRecord,
  TaskSubmissionRecord,
  TaskWorkflowHistoryRecord,
  TaskWorkflowInstanceRecord,
} from "@/types/tasks"
import {
  type CreateOrUpdateTaskInput,
  type StartWorkflowInstanceInput,
  type SubmitWorkInput,
  TaskContext,
  type TaskContextValue,
} from "./task-context"

export interface TaskProviderProps {
  children: React.ReactNode
}

export const TaskProvider: React.FC<TaskProviderProps> = ({ children }) => {
  const { user } = useAuth()
  const { staff } = useCrm()
  const { projects, projectServices } = useDelivery()
  const actorName = user?.name ?? "Project Manager"

  const [tasks, setTasks] = React.useState<TaskRecord[]>(initialTasks)
  const [assignments, setAssignments] = React.useState<TaskAssignmentRecord[]>(
    initialTaskAssignments
  )
  const [dependencies, setDependencies] = React.useState<
    TaskDependencyRecord[]
  >(initialTaskDependencies)
  const [comments, setComments] =
    React.useState<TaskCommentRecord[]>(initialTaskComments)
  const [assignmentHistory, setAssignmentHistory] = React.useState<
    TaskAssignmentHistoryRecord[]
  >(initialTaskAssignmentHistory)
  const [submissions, setSubmissions] = React.useState<TaskSubmissionRecord[]>(
    initialTaskSubmissions
  )
  const [submissionFiles, setSubmissionFiles] = React.useState<
    TaskSubmissionFileRecord[]
  >(initialTaskSubmissionFiles)
  const [approvals, setApprovals] =
    React.useState<TaskApprovalRecord[]>(initialTaskApprovals)
  const [revisions, setRevisions] =
    React.useState<TaskRevisionRecord[]>(initialTaskRevisions)
  const [workflowTemplates] = React.useState(initialWorkflowTemplates)
  const [workflowSteps] = React.useState(initialWorkflowTemplateSteps)
  const [workflowInstances, setWorkflowInstances] = React.useState<
    TaskWorkflowInstanceRecord[]
  >(initialWorkflowInstances)
  const [workflowHistory, setWorkflowHistory] = React.useState<
    TaskWorkflowHistoryRecord[]
  >(initialWorkflowHistory)

  const assertActiveMember = React.useCallback(
    (companyId: string, membershipId: string) => {
      const ok = staff.some(
        (m) =>
          m.id === membershipId && m.companyId === companyId && m.isActiveMember
      )
      if (!ok) {
        throw new Error(
          "Selected employee does not hold an active membership in this company."
        )
      }
    },
    [staff]
  )

  const saveTask = React.useCallback(
    (input: CreateOrUpdateTaskInput): TaskRecord => {
      const projectValid = projects.some(
        (p) => p.id === input.projectId && p.companyId === input.companyId
      )
      if (!projectValid) {
        throw new Error("Selected project does not belong to the active company.")
      }

      if (input.projectServiceId) {
        const psValid = projectServices.some(
          (ps) =>
            ps.id === input.projectServiceId &&
            ps.companyId === input.companyId &&
            ps.projectId === input.projectId
        )
        if (!psValid) {
          throw new Error(
            "Selected project service does not belong to the target project."
          )
        }
      }

      const now = new Date().toISOString()

      if (input.id) {
        const existing = tasks.find(
          (t) => t.id === input.id && t.companyId === input.companyId
        )
        if (!existing) {
          throw new Error("Task not found in active company.")
        }

        const completedAt =
          input.status === "Completed"
            ? (existing.completedAt ?? now)
            : null

        const updated: TaskRecord = {
          ...existing,
          projectId: input.projectId,
          projectServiceId: input.projectServiceId ?? null,
          parentTaskId: input.parentTaskId ?? null,
          title: input.title.trim(),
          description: input.description.trim(),
          taskType: input.taskType,
          priority: input.priority,
          status: input.status,
          startDate: input.startDate,
          deadline: input.deadline,
          estimatedHours: input.estimatedHours,
          completedAt,
          updatedAt: now,
        }
        setTasks((prev) =>
          prev.map((t) => (t.id === updated.id ? updated : t))
        )
        return updated
      }

      const created: TaskRecord = {
        id: `tsk-${Date.now().toString(36)}`,
        companyId: input.companyId,
        projectId: input.projectId,
        projectServiceId: input.projectServiceId ?? null,
        parentTaskId: input.parentTaskId ?? null,
        workflowInstanceId: input.workflowInstanceId ?? null,
        workflowStepId: input.workflowStepId ?? null,
        title: input.title.trim(),
        description: input.description.trim(),
        taskType: input.taskType,
        priority: input.priority,
        status: input.status,
        startDate: input.startDate,
        deadline: input.deadline,
        estimatedHours: input.estimatedHours,
        completedAt: input.status === "Completed" ? now : null,
        createdBy: actorName,
        createdAt: now,
        updatedAt: now,
      }
      setTasks((prev) => [created, ...prev])

      if (input.initialAssigneeIds && input.initialAssigneeIds.length > 0) {
        const newAssigns: TaskAssignmentRecord[] = []
        const newHist: TaskAssignmentHistoryRecord[] = []
        for (const memId of input.initialAssigneeIds) {
          assertActiveMember(input.companyId, memId)
          newAssigns.push({
            id: `ta-${Date.now().toString(36)}-${memId}`,
            companyId: input.companyId,
            taskId: created.id,
            membershipId: memId,
            assignedBy: actorName,
            responsibilityType: "Owner",
            assignedAt: now,
            status: "Active",
          })
          newHist.push({
            id: `tah-${Date.now().toString(36)}-${memId}`,
            companyId: input.companyId,
            taskId: created.id,
            fromMembershipId: null,
            toMembershipId: memId,
            changedBy: actorName,
            reason: "Initial task assignment",
            createdAt: now,
          })
        }
        setAssignments((prev) => [...newAssigns, ...prev])
        setAssignmentHistory((prev) => [...newHist, ...prev])
      }

      return created
    },
    [projects, projectServices, tasks, actorName, assertActiveMember]
  )

  const updateTaskStatus = React.useCallback(
    (companyId: string, taskId: string, status: TaskStatus) => {
      const target = tasks.find(
        (t) => t.id === taskId && t.companyId === companyId
      )
      if (!target) {
        throw new Error("Task not found in active company.")
      }
      if (status === "Completed" || status === "In Progress") {
        const unmet = getUnmetDependencies(
          tasks,
          dependencies,
          companyId,
          taskId
        )
        if (unmet.length > 0 && status === "Completed") {
          throw new Error(
            `Prerequisite task "${unmet[0].title}" must be completed first.`
          )
        }
      }

      const now = new Date().toISOString()
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId && t.companyId === companyId
            ? {
                ...t,
                status,
                completedAt:
                  status === "Completed" ? (t.completedAt ?? now) : null,
                updatedAt: now,
              }
            : t
        )
      )
    },
    [tasks, dependencies]
  )

  const assignTaskMember = React.useCallback(
    (params: {
      companyId: string
      taskId: string
      membershipId: string
      responsibilityType: ResponsibilityType
      replaceFromMembershipId?: string | null
      reason?: string
    }) => {
      assertActiveMember(params.companyId, params.membershipId)
      const taskExists = tasks.some(
        (t) => t.id === params.taskId && t.companyId === params.companyId
      )
      if (!taskExists) {
        throw new Error("Task not found in active company.")
      }

      const now = new Date().toISOString()

      setAssignments((prev) => {
        let next = prev.map((a) =>
          params.replaceFromMembershipId &&
          a.companyId === params.companyId &&
          a.taskId === params.taskId &&
          a.membershipId === params.replaceFromMembershipId
            ? { ...a, status: "Removed" as const }
            : a
        )

        const existingIdx = next.findIndex(
          (a) =>
            a.companyId === params.companyId &&
            a.taskId === params.taskId &&
            a.membershipId === params.membershipId
        )

        if (existingIdx >= 0) {
          next = next.map((a, idx) =>
            idx === existingIdx
              ? {
                  ...a,
                  responsibilityType: params.responsibilityType,
                  assignedBy: actorName,
                  assignedAt: now,
                  status: "Active",
                }
              : a
          )
        } else {
          next = [
            {
              id: `ta-${Date.now().toString(36)}-${params.membershipId}`,
              companyId: params.companyId,
              taskId: params.taskId,
              membershipId: params.membershipId,
              assignedBy: actorName,
              responsibilityType: params.responsibilityType,
              assignedAt: now,
              status: "Active",
            },
            ...next,
          ]
        }
        return next
      })

      setAssignmentHistory((prev) => [
        {
          id: `tah-${Date.now().toString(36)}`,
          companyId: params.companyId,
          taskId: params.taskId,
          fromMembershipId: params.replaceFromMembershipId ?? null,
          toMembershipId: params.membershipId,
          changedBy: actorName,
          reason:
            params.reason?.trim() ||
            (params.replaceFromMembershipId
              ? "Task reassigned"
              : "Employee assigned to task"),
          createdAt: now,
        },
        ...prev,
      ])
    },
    [tasks, actorName, assertActiveMember]
  )

  const removeTaskAssignment = React.useCallback(
    (
      companyId: string,
      taskId: string,
      membershipId: string,
      reason?: string
    ) => {
      const now = new Date().toISOString()
      setAssignments((prev) =>
        prev.map((a) =>
          a.companyId === companyId &&
          a.taskId === taskId &&
          a.membershipId === membershipId
            ? { ...a, status: "Removed" }
            : a
        )
      )
      setAssignmentHistory((prev) => [
        {
          id: `tah-${Date.now().toString(36)}`,
          companyId,
          taskId,
          fromMembershipId: membershipId,
          toMembershipId: null,
          changedBy: actorName,
          reason: reason?.trim() || "Assignment removed by manager",
          createdAt: now,
        },
        ...prev,
      ])
    },
    [actorName]
  )

  const addTaskDependency = React.useCallback(
    (
      companyId: string,
      taskId: string,
      dependsOnTaskId: string,
      dependencyType: DependencyType
    ) => {
      if (
        wouldCreateCircularDependency(
          dependencies,
          companyId,
          taskId,
          dependsOnTaskId
        )
      ) {
        throw new Error(
          "Circular dependency blocked: prerequisite chain cycles back to this task."
        )
      }

      const duplicate = dependencies.some(
        (d) =>
          d.companyId === companyId &&
          d.taskId === taskId &&
          d.dependsOnTaskId === dependsOnTaskId
      )
      if (duplicate) {
        throw new Error("Dependency already exists on this task.")
      }

      setDependencies((prev) => [
        {
          id: `td-${Date.now().toString(36)}`,
          companyId,
          taskId,
          dependsOnTaskId,
          dependencyType,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ])
    },
    [dependencies]
  )

  const removeTaskDependency = React.useCallback(
    (companyId: string, dependencyId: string) => {
      setDependencies((prev) =>
        prev.filter(
          (d) => !(d.companyId === companyId && d.id === dependencyId)
        )
      )
    },
    []
  )

  const addTaskComment = React.useCallback(
    (
      companyId: string,
      taskId: string,
      userId: string,
      authorName: string,
      comment: string
    ) => {
      if (!comment.trim()) return
      setComments((prev) => [
        ...prev,
        {
          id: `tc-${Date.now().toString(36)}`,
          companyId,
          taskId,
          userId,
          authorName,
          comment: comment.trim(),
          createdAt: new Date().toISOString(),
        },
      ])
    },
    []
  )

  const submitTaskWork = React.useCallback(
    (input: SubmitWorkInput): TaskSubmissionRecord => {
      const task = tasks.find(
        (t) => t.id === input.taskId && t.companyId === input.companyId
      )
      if (!task) {
        throw new Error("Task not found in active company.")
      }

      const unmet = getUnmetDependencies(
        tasks,
        dependencies,
        input.companyId,
        input.taskId
      )
      if (unmet.length > 0) {
        throw new Error(
          `Blocked by unfinished dependency: "${unmet[0].title}".`
        )
      }

      const existingVersions = submissions
        .filter((s) => s.taskId === input.taskId && s.companyId === input.companyId)
        .map((s) => s.submissionVersion)
      const nextVersion =
        existingVersions.length > 0 ? Math.max(...existingVersions) + 1 : 1

      const now = new Date().toISOString()
      const submissionId = `sub-${Date.now().toString(36)}`

      const created: TaskSubmissionRecord = {
        id: submissionId,
        companyId: input.companyId,
        taskId: input.taskId,
        submittedBy: input.submittedById,
        submittedByName: input.submittedByName,
        submissionVersion: nextVersion,
        description: input.description.trim(),
        status: "Submitted",
        submittedAt: now,
      }

      // Preserve all prior versions (mark earlier Submitted/Under Review rows as Superseded)
      setSubmissions((prev) => [
        created,
        ...prev.map((s) =>
          s.companyId === input.companyId &&
          s.taskId === input.taskId &&
          (s.status === "Submitted" || s.status === "Under Review")
            ? { ...s, status: "Superseded" as const }
            : s
        ),
      ])

      if (input.files.length > 0) {
        const newFiles: TaskSubmissionFileRecord[] = input.files.map(
          (f, idx) => ({
            id: `sf-${Date.now().toString(36)}-${idx}`,
            companyId: input.companyId,
            submissionId,
            fileRecordId: null,
            fileName: f.fileName,
            mimeType: f.mimeType,
            fileSizeBytes: f.fileSizeBytes,
            createdAt: now,
          })
        )
        setSubmissionFiles((prev) => [...newFiles, ...prev])
      }

      // Separate Pending Review approval record
      setApprovals((prev) => [
        {
          id: `apr-${Date.now().toString(36)}`,
          companyId: input.companyId,
          taskId: input.taskId,
          submissionId,
          reviewedBy: null,
          reviewedByName: null,
          status: "Pending Review",
          comments: "",
          reviewedAt: null,
          createdAt: now,
        },
        ...prev,
      ])

      // Mark open revision requests as Resubmitted
      setRevisions((prev) =>
        prev.map((r) =>
          r.companyId === input.companyId &&
          r.taskId === input.taskId &&
          (r.status === "Open" || r.status === "In Progress")
            ? { ...r, status: "Resubmitted", completedAt: now }
            : r
        )
      )

      setTasks((prev) =>
        prev.map((t) =>
          t.id === input.taskId && t.companyId === input.companyId
            ? { ...t, status: "Submitted", updatedAt: now }
            : t
        )
      )

      return created
    },
    [tasks, dependencies, submissions]
  )

  const reviewSubmission = React.useCallback(
    (params: {
      companyId: string
      submissionId: string
      decision: Exclude<ApprovalStatus, "Pending Review">
      reviewerId: string
      reviewerName: string
      comments: string
    }) => {
      const sub = submissions.find(
        (s) => s.id === params.submissionId && s.companyId === params.companyId
      )
      if (!sub) {
        throw new Error("Submission not found in active company.")
      }
      if (sub.submittedBy === params.reviewerId) {
        throw new Error(
          "Separation of duties: submitters cannot approve their own work submission."
        )
      }

      const now = new Date().toISOString()

      setApprovals((prev) =>
        prev.map((ap) =>
          ap.submissionId === params.submissionId &&
          ap.companyId === params.companyId
            ? {
                ...ap,
                status: params.decision,
                reviewedBy: params.reviewerId,
                reviewedByName: params.reviewerName,
                comments: params.comments.trim(),
                reviewedAt: now,
              }
            : ap
        )
      )

      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === params.submissionId && s.companyId === params.companyId
            ? { ...s, status: params.decision }
            : s
        )
      )

      if (params.decision === "Approved") {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === sub.taskId && t.companyId === params.companyId
              ? {
                  ...t,
                  status: "Completed",
                  completedAt: now,
                  updatedAt: now,
                }
              : t
          )
        )
        setRevisions((prev) =>
          prev.map((r) =>
            r.companyId === params.companyId &&
            r.taskId === sub.taskId &&
            r.status !== "Resolved"
              ? { ...r, status: "Resolved", completedAt: r.completedAt ?? now }
              : r
          )
        )
      } else if (params.decision === "Revision Requested") {
        const revNums = revisions
          .filter(
            (r) => r.companyId === params.companyId && r.taskId === sub.taskId
          )
          .map((r) => r.revisionNumber)
        const nextRevNum = revNums.length > 0 ? Math.max(...revNums) + 1 : 1

        setRevisions((prev) => [
          {
            id: `rev-${Date.now().toString(36)}`,
            companyId: params.companyId,
            taskId: sub.taskId,
            submissionId: sub.id,
            requestedBy: params.reviewerId,
            requestedByName: params.reviewerName,
            revisionReason:
              params.comments.trim() || "Revision requested during review",
            revisionNumber: nextRevNum,
            status: "Open",
            createdAt: now,
            completedAt: null,
          },
          ...prev,
        ])

        setTasks((prev) =>
          prev.map((t) =>
            t.id === sub.taskId && t.companyId === params.companyId
              ? { ...t, status: "Revision Required", updatedAt: now }
              : t
          )
        )
      } else {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === sub.taskId && t.companyId === params.companyId
              ? { ...t, status: "Pending", updatedAt: now }
              : t
          )
        )
      }
    },
    [submissions, revisions]
  )

  const startWorkflowInstance = React.useCallback(
    (input: StartWorkflowInstanceInput): TaskWorkflowInstanceRecord => {
      const stepsForTpl = workflowSteps
        .filter(
          (s) =>
            s.companyId === input.companyId && s.templateId === input.templateId
        )
        .sort((a, b) => a.stepOrder - b.stepOrder)

      if (stepsForTpl.length === 0) {
        throw new Error("Workflow template has no steps configured.")
      }

      const now = new Date().toISOString()
      const instId = `wfi-${Date.now().toString(36)}`
      const firstStep = stepsForTpl[0]

      const createdInst: TaskWorkflowInstanceRecord = {
        id: instId,
        companyId: input.companyId,
        projectId: input.projectId,
        projectServiceId: input.projectServiceId ?? null,
        templateId: input.templateId,
        currentStepId: firstStep.id,
        status: "In Progress",
        startedAt: now,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      }

      // Generate linked tasks for each template step with sequential dependencies
      const createdTasks: TaskRecord[] = []
      const createdDeps: TaskDependencyRecord[] = []
      const createdAssigns: TaskAssignmentRecord[] = []

      stepsForTpl.forEach((step, idx) => {
        const taskId = `tsk-${Date.now().toString(36)}-${step.stepOrder}`
        const deadlineDate = new Date(
          Date.now() + (idx + 2) * 86400000
        ).toISOString()

        createdTasks.push({
          id: taskId,
          companyId: input.companyId,
          projectId: input.projectId,
          projectServiceId: input.projectServiceId ?? null,
          parentTaskId: null,
          workflowInstanceId: instId,
          workflowStepId: step.id,
          title: step.stepName,
          description: `Workflow step ${step.stepOrder}: ${step.stepName}`,
          taskType: step.taskType,
          priority: idx === 0 ? "High" : "Medium",
          status: idx === 0 ? "In Progress" : "Pending",
          startDate: now.slice(0, 10),
          deadline: deadlineDate,
          estimatedHours: step.estimatedHours,
          completedAt: null,
          createdBy: actorName,
          createdAt: now,
          updatedAt: now,
        })

        if (step.dependsOnPreviousStep && idx > 0) {
          createdDeps.push({
            id: `td-${Date.now().toString(36)}-${idx}`,
            companyId: input.companyId,
            taskId,
            dependsOnTaskId: createdTasks[idx - 1].id,
            dependencyType: stepsForTpl[idx - 1].requiresApproval
              ? "Approval-Required"
              : "Finish-to-Start",
            createdAt: now,
          })
        }

        if (idx === 0 && input.initialAssigneeId) {
          assertActiveMember(input.companyId, input.initialAssigneeId)
          createdAssigns.push({
            id: `ta-${Date.now().toString(36)}-${idx}`,
            companyId: input.companyId,
            taskId,
            membershipId: input.initialAssigneeId,
            assignedBy: actorName,
            responsibilityType: step.defaultResponsibilityType,
            assignedAt: now,
            status: "Active",
          })
        }
      })

      setWorkflowInstances((prev) => [createdInst, ...prev])
      setTasks((prev) => [...createdTasks, ...prev])
      if (createdDeps.length > 0) {
        setDependencies((prev) => [...createdDeps, ...prev])
      }
      if (createdAssigns.length > 0) {
        setAssignments((prev) => [...createdAssigns, ...prev])
      }
      setWorkflowHistory((prev) => [
        {
          id: `wfh-${Date.now().toString(36)}`,
          companyId: input.companyId,
          workflowInstanceId: instId,
          taskId: createdTasks[0]?.id ?? null,
          fromStepId: null,
          toStepId: firstStep.id,
          eventType: "workflow_started",
          transitionMode: "Manual",
          actorName,
          notes: `Launched workflow starting at "${firstStep.stepName}".`,
          createdAt: now,
        },
        ...prev,
      ])

      return createdInst
    },
    [workflowSteps, actorName, assertActiveMember]
  )

  const advanceWorkflowInstance = React.useCallback(
    (
      companyId: string,
      instanceId: string,
      mode: "Manual" | "Automatic" = "Manual"
    ) => {
      const instance = workflowInstances.find(
        (w) => w.id === instanceId && w.companyId === companyId
      )
      if (!instance) {
        throw new Error("Workflow instance not found in active company.")
      }

      const check = canAdvanceWorkflowInstance({
        instance,
        steps: workflowSteps,
        tasks,
        approvals,
      })

      if (!check.allowed) {
        throw new Error(check.reason ?? "Workflow cannot advance yet.")
      }

      const now = new Date().toISOString()

      if (!check.nextStep) {
        setWorkflowInstances((prev) =>
          prev.map((w) =>
            w.id === instanceId
              ? {
                  ...w,
                  status: "Completed",
                  completedAt: now,
                  updatedAt: now,
                }
              : w
          )
        )
        setWorkflowHistory((prev) => [
          {
            id: `wfh-${Date.now().toString(36)}`,
            companyId,
            workflowInstanceId: instanceId,
            taskId: null,
            fromStepId: instance.currentStepId,
            toStepId: null,
            eventType: "workflow_completed",
            transitionMode: mode,
            actorName,
            notes: "Final workflow step completed.",
            createdAt: now,
          },
          ...prev,
        ])
        return
      }

      const nextStep = check.nextStep
      setWorkflowInstances((prev) =>
        prev.map((w) =>
          w.id === instanceId
            ? {
                ...w,
                currentStepId: nextStep.id,
                status: nextStep.requiresApproval
                  ? "Awaiting Approval"
                  : "In Progress",
                updatedAt: now,
              }
            : w
        )
      )

      // Activate linked task if still Pending
      const nextStepTask = tasks.find(
        (t) =>
          t.companyId === companyId &&
          t.workflowInstanceId === instanceId &&
          t.workflowStepId === nextStep.id
      )
      if (nextStepTask && nextStepTask.status === "Pending") {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === nextStepTask.id
              ? { ...t, status: "In Progress", updatedAt: now }
              : t
          )
        )
      }

      setWorkflowHistory((prev) => [
        {
          id: `wfh-${Date.now().toString(36)}`,
          companyId,
          workflowInstanceId: instanceId,
          taskId: nextStepTask?.id ?? null,
          fromStepId: instance.currentStepId,
          toStepId: nextStep.id,
          eventType: "step_completed",
          transitionMode: mode,
          actorName,
          notes: `Progressed (${mode}) to step ${nextStep.stepOrder}: ${nextStep.stepName}.`,
          createdAt: now,
        },
        ...prev,
      ])
    },
    [workflowInstances, workflowSteps, tasks, approvals, actorName]
  )

  const value = React.useMemo<TaskContextValue>(
    () => ({
      tasks,
      assignments,
      dependencies,
      comments,
      assignmentHistory,
      submissions,
      submissionFiles,
      approvals,
      revisions,
      workflowTemplates,
      workflowSteps,
      workflowInstances,
      workflowHistory,
      saveTask,
      updateTaskStatus,
      assignTaskMember,
      removeTaskAssignment,
      addTaskDependency,
      removeTaskDependency,
      addTaskComment,
      submitTaskWork,
      reviewSubmission,
      startWorkflowInstance,
      advanceWorkflowInstance,
    }),
    [
      tasks,
      assignments,
      dependencies,
      comments,
      assignmentHistory,
      submissions,
      submissionFiles,
      approvals,
      revisions,
      workflowTemplates,
      workflowSteps,
      workflowInstances,
      workflowHistory,
      saveTask,
      updateTaskStatus,
      assignTaskMember,
      removeTaskAssignment,
      addTaskDependency,
      removeTaskDependency,
      addTaskComment,
      submitTaskWork,
      reviewSubmission,
      startWorkflowInstance,
      advanceWorkflowInstance,
    ]
  )

  return <TaskContext.Provider value={value}>{children}</TaskContext.Provider>
}
