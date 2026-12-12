import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { History } from "lucide-react"
import { PageHeading, StatusBadge } from "@/components/common"
import { SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useDocuments } from "@/hooks/use-documents"
import { useTasks } from "@/hooks/use-tasks"
import { formatFileSize } from "@/services/documents"
import { DocumentsSubNav } from "../components/DocumentsSubNav"
import { FileExplorerPanel } from "../components/FileExplorerPanel"

export const TaskAttachmentsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { tasks } = useTasks()
  const { files, folders } = useDocuments()

  const companyTasks = React.useMemo(
    () => tasks.filter((t) => t.companyId === activeCompany.id),
    [tasks, activeCompany.id]
  )
  const [selectedTaskId, setSelectedTaskId] = React.useState("")
  const activeTask =
    companyTasks.find((t) => t.id === selectedTaskId) ??
    companyTasks[0] ??
    null

  const taskFolders = React.useMemo(
    () =>
      folders.filter(
        (f) =>
          f.companyId === activeCompany.id &&
          (!activeTask ||
            f.projectId === activeTask.projectId ||
            f.folderCategory === "General Documents")
      ),
    [folders, activeCompany.id, activeTask]
  )

  const taskFiles = React.useMemo(
    () =>
      files.filter(
        (f) =>
          f.companyId === activeCompany.id &&
          (f.fileCategory === "Task Reference" ||
            f.fileCategory === "Task Submission") &&
          (!activeTask || f.taskId === activeTask.id)
      ),
    [files, activeCompany.id, activeTask]
  )

  const submissionVersions = React.useMemo(
    () =>
      taskFiles
        .filter((f) => f.fileCategory === "Task Submission")
        .sort((a, b) => b.submissionVersion - a.submissionVersion),
    [taskFiles]
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Task Reference Files & Submission Versions"
        description={`Upload task reference assets, work submissions, and revised deliverable versions linked to ${activeCompany.name} tasks.`}
        breadcrumbs={[
          { label: "Documents", href: "/documents" },
          { label: "Task Attachments" },
        ]}
      />

      <DocumentsSubNav />

      {companyTasks.length > 0 && (
        <div className="max-w-md">
          <SelectInput
            label="Filter by Task"
            value={activeTask?.id ?? ""}
            onChange={(e) => setSelectedTaskId(e.target.value)}
            options={companyTasks.map((t) => ({
              value: t.id,
              label: `${t.title} (${t.status})`,
            }))}
          />
        </div>
      )}

      {submissionVersions.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <History className="h-4 w-4 text-primary" />
              Preserved Submission Version History
            </CardTitle>
            <CardDescription>
              Uploading a revised deliverable creates v+1 while preserving prior
              submissions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {submissionVersions.map((ver) => (
              <div
                key={ver.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status="Version"
                    variant="info"
                    label={`v${ver.submissionVersion}`}
                    showDot={false}
                  />
                  <span className="font-medium">{ver.fileName}</span>
                  <span className="text-muted-foreground">
                    by {ver.uploadedByName} ({formatFileSize(ver.fileSizeBytes)})
                  </span>
                </div>
                <span className="text-muted-foreground">
                  {ver.createdAt.slice(0, 19).replace("T", " ")}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <FileExplorerPanel
        companyId={activeCompany.id}
        files={taskFiles}
        folders={taskFolders}
        defaultCategory="Task Submission"
        defaultFolderId={taskFolders[0]?.id ?? null}
        projectId={activeTask?.projectId ?? null}
        taskId={activeTask?.id ?? null}
        emptyTitle="No task attachments or submissions yet"
      />
    </div>
  )
}
