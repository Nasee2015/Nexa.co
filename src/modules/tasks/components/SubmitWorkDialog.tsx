import * as React from "react"
import { FormDialog } from "@/components/dialogs"
import {
  FileUpload,
  TextareaInput,
  type UploadedFilePreview,
} from "@/components/forms"
import { useTasks } from "@/hooks/use-tasks"
import { useToast } from "@/hooks/use-toast"
import type { TaskRecord } from "@/types/tasks"

export interface SubmitWorkDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  task: TaskRecord | null
  submittedById: string
  submittedByName: string
}

export const SubmitWorkDialog: React.FC<SubmitWorkDialogProps> = (props) => {
  const formKey = `${props.task?.id ?? "none"}-${props.open ? "1" : "0"}`
  return <SubmitWorkDialogInner key={formKey} {...props} />
}

const SubmitWorkDialogInner: React.FC<SubmitWorkDialogProps> = ({
  open,
  onOpenChange,
  companyId,
  task,
  submittedById,
  submittedByName,
}) => {
  const { submissions, submitTaskWork } = useTasks()
  const { success, error: toastError } = useToast()

  const [description, setDescription] = React.useState("")
  const [files, setFiles] = React.useState<UploadedFilePreview[]>([])
  const [errorMsg, setErrorMsg] = React.useState<string | undefined>()

  const existingVersions = task
    ? submissions.filter((s) => s.taskId === task.id).length
    : 0
  const nextVersion = existingVersions + 1

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!task) return
    if (!description.trim()) {
      setErrorMsg("Please describe your submitted work or revision changes.")
      return
    }

    try {
      const sub = submitTaskWork({
        companyId,
        taskId: task.id,
        submittedById,
        submittedByName,
        description,
        files: files.map((f) => ({
          fileName: f.name,
          mimeType: f.type,
          fileSizeBytes: f.size,
        })),
      })
      onOpenChange(false)
      success(
        `Submission v${sub.submissionVersion} Sent`,
        `${task.title} moved to Submitted (Pending Review).`
      )
    } catch (err) {
      toastError(
        "Submission Blocked",
        err instanceof Error ? err.message : "Unable to submit work."
      )
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        task
          ? `Submit Work (v${nextVersion}): ${task.title}`
          : "Submit Task Work"
      }
      description="Creates an immutable versioned submission without overwriting prior versions."
      submitLabel={`Submit v${nextVersion} for Review`}
      onSubmit={handleSubmit}
    >
      <TextareaInput
        label="Submission Summary / Revision Notes"
        required
        placeholder="Detail deliverable links, changes addressed, or QC notes..."
        value={description}
        onChange={(e) => {
          setDescription(e.target.value)
          if (errorMsg) setErrorMsg(undefined)
        }}
        error={errorMsg}
      />

      <FileUpload
        label="Upload Deliverable Files (UI Preview)"
        multiple
        files={files}
        onFilesChange={setFiles}
        helperText="Attach final renders, documents, or assets (metadata persisted to submission record)."
      />
    </FormDialog>
  )
}
