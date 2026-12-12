import * as React from "react"
import {
  AlertTriangle,
  Clock,
  FileText,
  GitBranch,
  History,
  MessageSquare,
  Plus,
  Send,
  Trash2,
  UserPlus,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DetailsDialog } from "@/components/dialogs"
import { SelectInput, TextareaInput, TextInput } from "@/components/forms"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { useTasks } from "@/hooks/use-tasks"
import { useToast } from "@/hooks/use-toast"
import { getUnmetDependencies, isTaskOverdue } from "@/services/tasks"
import type {
  DependencyType,
  ResponsibilityType,
  TaskRecord,
  TaskSubmissionRecord,
} from "@/types/tasks"
import { SubmitWorkDialog } from "./SubmitWorkDialog"
import { SubmissionReviewDialog } from "./SubmissionReviewDialog"

export interface TaskDetailsDialogProps {
  task: TaskRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  actorId: string
  actorName: string
}

export const TaskDetailsDialog: React.FC<TaskDetailsDialogProps> = ({
  task,
  open,
  onOpenChange,
  companyId,
  actorId,
  actorName,
}) => {
  const { staff } = useCrm()
  const { projects } = useDelivery()
  const {
    tasks,
    assignments,
    dependencies,
    comments,
    assignmentHistory,
    submissions,
    submissionFiles,
    approvals,
    revisions,
    assignTaskMember,
    removeTaskAssignment,
    addTaskDependency,
    removeTaskDependency,
    addTaskComment,
  } = useTasks()
  const { success, error: toastError } = useToast()

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === companyId && s.isActiveMember),
    [staff, companyId]
  )

  const [newMemberId, setNewMemberId] = React.useState("")
  const [responsibility, setResponsibility] =
    React.useState<ResponsibilityType>("Contributor")
  const [reassignFromId, setReassignFromId] = React.useState("")
  const [assignReason, setAssignReason] = React.useState("")

  const [depTargetId, setDepTargetId] = React.useState("")
  const [depType, setDepType] =
    React.useState<DependencyType>("Finish-to-Start")
  const [commentText, setCommentText] = React.useState("")

  const [isSubmitOpen, setIsSubmitOpen] = React.useState(false)
  const [reviewingSubmission, setReviewingSubmission] =
    React.useState<TaskSubmissionRecord | null>(null)

  if (!task) return null

  const project = projects.find((p) => p.id === task.projectId)
  const taskAssigns = assignments.filter(
    (a) =>
      a.companyId === companyId &&
      a.taskId === task.id &&
      a.status === "Active"
  )
  const taskDeps = dependencies.filter(
    (d) => d.companyId === companyId && d.taskId === task.id
  )
  const unmetDeps = getUnmetDependencies(tasks, dependencies, companyId, task.id)
  const taskSubs = submissions
    .filter((s) => s.companyId === companyId && s.taskId === task.id)
    .sort((a, b) => b.submissionVersion - a.submissionVersion)
  const taskRevs = revisions.filter(
    (r) => r.companyId === companyId && r.taskId === task.id
  )
  const taskComments = comments.filter(
    (c) => c.companyId === companyId && c.taskId === task.id
  )
  const taskHist = assignmentHistory.filter(
    (h) => h.companyId === companyId && h.taskId === task.id
  )

  const otherCompanyTasks = tasks.filter(
    (t) => t.companyId === companyId && t.id !== task.id
  )
  const overdue = isTaskOverdue(task)

  const handleAssign = () => {
    const targetId = newMemberId || companyStaff[0]?.id
    if (!targetId) return
    try {
      assignTaskMember({
        companyId,
        taskId: task.id,
        membershipId: targetId,
        responsibilityType: responsibility,
        replaceFromMembershipId: reassignFromId || null,
        reason: assignReason,
      })
      setAssignReason("")
      setReassignFromId("")
      success("Assignment Updated", "Task team & assignment history updated.")
    } catch (err) {
      toastError(
        "Assignment Failed",
        err instanceof Error ? err.message : "Unable to assign member."
      )
    }
  }

  const handleAddDependency = () => {
    if (!depTargetId) return
    try {
      addTaskDependency(companyId, task.id, depTargetId, depType)
      setDepTargetId("")
      success("Dependency Added", "Prerequisite task linked.")
    } catch (err) {
      toastError(
        "Dependency Blocked",
        err instanceof Error ? err.message : "Unable to add dependency."
      )
    }
  }

  const handlePostComment = (e: React.FormEvent) => {
    e.preventDefault()
    if (!commentText.trim()) return
    addTaskComment(companyId, task.id, actorId, actorName, commentText)
    setCommentText("")
  }

  return (
    <>
      <DetailsDialog
        open={open}
        onOpenChange={onOpenChange}
        title={task.title}
        subtitle={`${project?.projectCode ?? "Project"} • ${task.taskType} • Priority: ${task.priority}`}
      >
        <div className="space-y-5 text-xs">
          {/* Status & Alerts */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">Task: {task.status}</Badge>
              {overdue && (
                <Badge variant="destructive" className="gap-1">
                  <Clock className="h-3 w-3" />
                  Overdue
                </Badge>
              )}
              {task.deadline && (
                <span className="text-muted-foreground">
                  Due {new Date(task.deadline).toLocaleDateString()}
                </span>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsSubmitOpen(true)}
            >
              <Send className="mr-1.5 h-3.5 w-3.5" />
              Submit Work
            </Button>
          </div>

          {unmetDeps.length > 0 && (
            <div
              role="status"
              className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-200 flex items-start gap-2"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Prerequisite Dependencies Pending ({unmetDeps.length})
                </p>
                <p className="text-[11px]">
                  Waiting on completion of:{" "}
                  {unmetDeps.map((d) => d.title).join(", ")}.
                </p>
              </div>
            </div>
          )}

          {task.description && (
            <p className="text-muted-foreground leading-relaxed">
              {task.description}
            </p>
          )}

          {/* Multi-Employee Assignment & Reassignment */}
          <div className="space-y-2.5 rounded-md border border-border p-3">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-foreground flex items-center gap-1.5">
                <UserPlus className="h-3.5 w-3.5 text-primary" />
                Assigned Employees ({taskAssigns.length})
              </h4>
            </div>

            {taskAssigns.length === 0 ? (
              <p className="text-muted-foreground">Unassigned</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {taskAssigns.map((a) => {
                  const m = companyStaff.find((s) => s.id === a.membershipId)
                  return (
                    <div
                      key={a.id}
                      className="flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1"
                    >
                      <span className="font-medium">
                        {m?.name ?? a.membershipId}
                      </span>
                      <Badge variant="secondary" className="text-[10px]">
                        {a.responsibilityType}
                      </Badge>
                      <button
                        type="button"
                        onClick={() =>
                          removeTaskAssignment(companyId, task.id, a.membershipId)
                        }
                        aria-label="Remove assignee"
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 pt-2 border-t border-border sm:grid-cols-2">
              <SelectInput
                label="Assign / Reassign To"
                value={newMemberId || (companyStaff[0]?.id ?? "")}
                onChange={(e) => setNewMemberId(e.target.value)}
                options={companyStaff.map((s) => ({
                  label: `${s.name} (${s.role})`,
                  value: s.id,
                }))}
              />
              <SelectInput
                label="Responsibility"
                value={responsibility}
                onChange={(e) =>
                  setResponsibility(e.target.value as ResponsibilityType)
                }
                options={[
                  { label: "Owner", value: "Owner" },
                  { label: "Contributor", value: "Contributor" },
                  { label: "Reviewer", value: "Reviewer" },
                  { label: "Approver", value: "Approver" },
                ]}
              />
              {taskAssigns.length > 0 && (
                <SelectInput
                  label="Replace Existing Assignee (Optional)"
                  value={reassignFromId}
                  onChange={(e) => setReassignFromId(e.target.value)}
                  placeholder="Keep all & add alongside"
                  options={taskAssigns.map((a) => {
                    const m = companyStaff.find((s) => s.id === a.membershipId)
                    return {
                      label: `Replace ${m?.name ?? a.membershipId}`,
                      value: a.membershipId,
                    }
                  })}
                />
              )}
              <TextInput
                label="Assignment / Handover Reason"
                placeholder="Reason..."
                value={assignReason}
                onChange={(e) => setAssignReason(e.target.value)}
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleAssign}
            >
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Save Assignment
            </Button>

            {taskHist.length > 0 && (
              <div className="pt-2 space-y-1 text-[11px] text-muted-foreground">
                <p className="font-medium text-foreground flex items-center gap-1">
                  <History className="h-3 w-3" /> Assignment History:
                </p>
                {taskHist.slice(0, 3).map((h) => (
                  <p key={h.id}>
                    • {h.changedBy}: {h.reason} (
                    {new Date(h.createdAt).toLocaleDateString()})
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Dependencies */}
          <div className="space-y-2 rounded-md border border-border p-3">
            <h4 className="font-semibold text-foreground flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5 text-primary" />
              Task Dependencies ({taskDeps.length})
            </h4>
            {taskDeps.map((dep) => {
              const prereq = tasks.find((t) => t.id === dep.dependsOnTaskId)
              return (
                <div
                  key={dep.id}
                  className="flex items-center justify-between rounded bg-muted/30 px-2.5 py-1.5"
                >
                  <div>
                    <span className="font-medium">
                      {prereq?.title ?? dep.dependsOnTaskId}
                    </span>{" "}
                    <span className="text-muted-foreground">
                      ({dep.dependencyType} • {prereq?.status})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeTaskDependency(companyId, dep.id)}
                    aria-label="Remove dependency"
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )
            })}

            <div className="flex flex-wrap items-end gap-2 pt-1">
              <div className="flex-1 min-w-40">
                <SelectInput
                  label="Add Prerequisite Task"
                  value={depTargetId}
                  onChange={(e) => setDepTargetId(e.target.value)}
                  placeholder="Select prerequisite..."
                  options={otherCompanyTasks.map((t) => ({
                    label: `${t.title} (${t.status})`,
                    value: t.id,
                  }))}
                />
              </div>
              <div className="w-40">
                <SelectInput
                  label="Type"
                  value={depType}
                  onChange={(e) => setDepType(e.target.value as DependencyType)}
                  options={[
                    { label: "Finish-to-Start", value: "Finish-to-Start" },
                    { label: "Approval-Required", value: "Approval-Required" },
                    { label: "Start-to-Start", value: "Start-to-Start" },
                  ]}
                />
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!depTargetId}
                onClick={handleAddDependency}
              >
                Link
              </Button>
            </div>
          </div>

          {/* Submission Versions, Approvals & Revisions */}
          <div className="space-y-2.5 rounded-md border border-border p-3">
            <h4 className="font-semibold text-foreground">
              Submission Versions & Approvals ({taskSubs.length})
            </h4>
            {taskSubs.length === 0 ? (
              <p className="text-muted-foreground">No work submitted yet.</p>
            ) : (
              taskSubs.map((sub) => {
                const apr = approvals.find((a) => a.submissionId === sub.id)
                const files = submissionFiles.filter(
                  (f) => f.submissionId === sub.id
                )
                return (
                  <div
                    key={sub.id}
                    className="rounded-md border border-border bg-muted/20 p-2.5 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline">
                          v{sub.submissionVersion}
                        </Badge>
                        <span className="font-semibold">
                          {sub.submittedByName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="secondary">
                          Approval: {apr?.status ?? sub.status}
                        </Badge>
                        {apr?.status === "Pending Review" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setReviewingSubmission(sub)}
                          >
                            Review
                          </Button>
                        )}
                      </div>
                    </div>
                    <p className="text-muted-foreground">{sub.description}</p>
                    {files.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        {files.map((f) => (
                          <span
                            key={f.id}
                            className="inline-flex items-center gap-1 rounded bg-background px-2 py-0.5 text-[11px] border border-border"
                          >
                            <FileText className="h-3 w-3 text-primary" />
                            {f.fileName}
                          </span>
                        ))}
                      </div>
                    )}
                    {apr?.comments && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">
                        Reviewer Note ({apr.reviewedByName}): {apr.comments}
                      </p>
                    )}
                  </div>
                )
              })
            )}

            {taskRevs.length > 0 && (
              <div className="pt-2 space-y-1 border-t border-border">
                <p className="font-semibold text-foreground">
                  Revision Requests ({taskRevs.length})
                </p>
                {taskRevs.map((rev) => (
                  <div
                    key={rev.id}
                    className="flex items-center justify-between rounded bg-amber-500/10 px-2.5 py-1.5 text-[11px]"
                  >
                    <span>
                      <strong>Rev #{rev.revisionNumber}:</strong>{" "}
                      {rev.revisionReason}
                    </span>
                    <Badge variant="warning">{rev.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Comments */}
          <div className="space-y-2 rounded-md border border-border p-3">
            <h4 className="font-semibold text-foreground flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-primary" />
              Comments ({taskComments.length})
            </h4>
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {taskComments.map((c) => (
                <div key={c.id} className="rounded bg-muted/30 p-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold">{c.authorName}</span>
                    <span className="text-muted-foreground">
                      {new Date(c.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-muted-foreground mt-0.5">{c.comment}</p>
                </div>
              ))}
            </div>
            <form onSubmit={handlePostComment} className="space-y-2 pt-1">
              <TextareaInput
                aria-label="Add task comment"
                placeholder="Write a comment or progress update..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
              />
              <Button type="submit" size="sm" variant="outline">
                Post Comment
              </Button>
            </form>
          </div>
        </div>
      </DetailsDialog>

      <SubmitWorkDialog
        open={isSubmitOpen}
        onOpenChange={setIsSubmitOpen}
        companyId={companyId}
        task={task}
        submittedById={actorId}
        submittedByName={actorName}
      />

      <SubmissionReviewDialog
        open={Boolean(reviewingSubmission)}
        onOpenChange={(v) => {
          if (!v) setReviewingSubmission(null)
        }}
        companyId={companyId}
        submission={reviewingSubmission}
        reviewerId={actorId}
        reviewerName={actorName}
      />
    </>
  )
}
