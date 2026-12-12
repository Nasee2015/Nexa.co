import * as React from "react"
import { FileText } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { FormDialog } from "@/components/dialogs"
import { SelectInput, TextareaInput } from "@/components/forms"
import { useTasks } from "@/hooks/use-tasks"
import { useToast } from "@/hooks/use-toast"
import type { ApprovalStatus, TaskSubmissionRecord } from "@/types/tasks"

export interface SubmissionReviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  submission: TaskSubmissionRecord | null
  reviewerId: string
  reviewerName: string
}

type ReviewDecision = Exclude<ApprovalStatus, "Pending Review">

export const SubmissionReviewDialog: React.FC<SubmissionReviewDialogProps> = (
  props
) => {
  const formKey = `${props.submission?.id ?? "none"}-${props.open ? "1" : "0"}`
  return <SubmissionReviewDialogInner key={formKey} {...props} />
}

const SubmissionReviewDialogInner: React.FC<SubmissionReviewDialogProps> = ({
  open,
  onOpenChange,
  companyId,
  submission,
  reviewerId,
  reviewerName,
}) => {
  const { tasks, submissionFiles, reviewSubmission } = useTasks()
  const { success, error: toastError } = useToast()

  const [decision, setDecision] = React.useState<ReviewDecision>("Approved")
  const [comments, setComments] = React.useState("")
  const [errorMsg, setErrorMsg] = React.useState<string | undefined>()

  const task = submission
    ? tasks.find((t) => t.id === submission.taskId)
    : undefined
  const files = submission
    ? submissionFiles.filter((f) => f.submissionId === submission.id)
    : []

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!submission) return
    if (decision === "Revision Requested" && !comments.trim()) {
      setErrorMsg("Provide clear revision instructions when requesting changes.")
      return
    }

    try {
      reviewSubmission({
        companyId,
        submissionId: submission.id,
        decision,
        reviewerId,
        reviewerName,
        comments,
      })
      onOpenChange(false)
      success(
        `Submission ${decision}`,
        `${task?.title ?? "Task"} (v${submission.submissionVersion}) marked ${decision}.`
      )
    } catch (err) {
      toastError(
        "Review Failed",
        err instanceof Error ? err.message : "Unable to record decision."
      )
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        submission
          ? `Review Submission v${submission.submissionVersion}`
          : "Review Submission"
      }
      description={
        task
          ? `Task: ${task.title} • Submitted by ${submission?.submittedByName}`
          : "Approve or request revisions separately from task status."
      }
      submitLabel={`Record ${decision}`}
      onSubmit={handleSubmit}
    >
      {submission && (
        <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-foreground">
              {submission.submittedByName}
            </span>
            <Badge variant="outline">v{submission.submissionVersion}</Badge>
          </div>
          <p className="text-muted-foreground">{submission.description}</p>
          {files.length > 0 && (
            <div className="space-y-1 pt-1">
              <p className="text-[11px] font-medium text-foreground">
                Attached Files:
              </p>
              {files.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center gap-1.5 text-[11px] text-muted-foreground"
                >
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  <span>{f.fileName}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <SelectInput
        label="Approval Decision"
        value={decision}
        onChange={(e) => setDecision(e.target.value as ReviewDecision)}
        options={[
          { label: "Approve Submission (Marks Task Completed)", value: "Approved" },
          {
            label: "Request Revision (Creates task_revisions record)",
            value: "Revision Requested",
          },
          { label: "Reject Submission", value: "Rejected" },
        ]}
      />

      <TextareaInput
        label="Reviewer Comments / Revision Reason"
        required={decision === "Revision Requested"}
        placeholder="Enter feedback, approval notes, or required edits..."
        value={comments}
        onChange={(e) => {
          setComments(e.target.value)
          if (errorMsg) setErrorMsg(undefined)
        }}
        error={errorMsg}
      />
    </FormDialog>
  )
}
