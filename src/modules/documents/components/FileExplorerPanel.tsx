import * as React from "react"
import {
  Download,
  Edit3,
  Eye,
  File as FileIcon,
  Lock,
  Plus,
  Shield,
  Trash2,
  Upload,
} from "lucide-react"
import {
  EmptyState,
  SearchBar,
  StatusBadge,
} from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import { FormDialog } from "@/components/dialogs"
import {
  CheckboxInput,
  NumberInput,
  SelectInput,
  TextInput,
} from "@/components/forms"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useCrm } from "@/hooks/use-crm"
import { useDocuments } from "@/hooks/use-documents"
import { useToast } from "@/hooks/use-toast"
import {
  formatFileSize,
  SUPPORTED_EXTENSIONS_LIST,
} from "@/services/documents"
import type {
  DriveFolderRecord,
  FileAccessLevel,
  FileCategory,
  FileRecord,
  SupportedDocumentExt,
} from "@/types/documents"

export interface FileExplorerPanelProps {
  companyId: string
  files: FileRecord[]
  folders: DriveFolderRecord[]
  defaultCategory: FileCategory
  defaultFolderId?: string | null
  clientId?: string | null
  projectId?: string | null
  taskId?: string | null
  membershipId?: string | null
  emptyTitle?: string
}

export const FileExplorerPanel: React.FC<FileExplorerPanelProps> = ({
  companyId,
  files,
  folders,
  defaultCategory,
  defaultFolderId = null,
  clientId = null,
  projectId = null,
  taskId = null,
  membershipId = null,
  emptyTitle = "No files in this view yet",
}) => {
  const { staff } = useCrm()
  const {
    accessPermissions,
    uploadFile,
    authorizeFileAction,
    renameFile,
    grantFilePermission,
    revokeFilePermission,
  } = useDocuments()
  const { success, error: toastError } = useToast()

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === companyId && s.isActiveMember),
    [staff, companyId]
  )

  const [search, setSearch] = React.useState("")
  const [extFilter, setExtFilter] = React.useState<"ALL" | SupportedDocumentExt>(
    "ALL"
  )

  // Upload modal & progress bar
  const [isUploadOpen, setIsUploadOpen] = React.useState(false)
  const [uploadName, setUploadName] = React.useState("Project-Deliverable.pdf")
  const [uploadSizeKb, setUploadSizeKb] = React.useState("480")
  const [uploadFolderId, setUploadFolderId] = React.useState(
    defaultFolderId ?? folders[0]?.id ?? ""
  )
  const [uploadProgress, setUploadProgress] = React.useState(0)
  const [simulateQuotaErr, setSimulateQuotaErr] = React.useState(false)

  // Preview, Rename, Access Management modals
  const [previewTarget, setPreviewTarget] = React.useState<FileRecord | null>(
    null
  )
  const [renameTarget, setRenameTarget] = React.useState<FileRecord | null>(
    null
  )
  const [renameValue, setRenameValue] = React.useState("")
  const [accessTarget, setAccessTarget] = React.useState<FileRecord | null>(
    null
  )
  const [grantMemberId, setGrantMemberId] = React.useState("")
  const [grantLevel, setGrantLevel] =
    React.useState<FileAccessLevel>("Download")

  const filteredFiles = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return files.filter((f) => {
      if (extFilter !== "ALL" && f.extensionLabel !== extFilter) return false
      if (
        q &&
        !f.fileName.toLowerCase().includes(q) &&
        !f.uploadedByName.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [files, extFilter, search])

  const handleOpenUpload = () => {
    setUploadFolderId(defaultFolderId ?? folders[0]?.id ?? "")
    setUploadProgress(0)
    setSimulateQuotaErr(false)
    setIsUploadOpen(true)
  }

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setUploadProgress(55)
      const created = uploadFile({
        companyId,
        folderId: uploadFolderId || null,
        fileName: uploadName,
        fileSizeBytes: Math.max(1024, (Number(uploadSizeKb) || 100) * 1024),
        fileCategory: defaultCategory,
        clientId,
        projectId,
        taskId,
        membershipId,
        simulateQuotaFailure: simulateQuotaErr,
      })
      setUploadProgress(100)
      success(
        `Uploaded ${created.fileName}`,
        `Saved Google Drive ID ${created.googleFileId}.`
      )
      setIsUploadOpen(false)
    } catch (err) {
      setUploadProgress(0)
      toastError(
        "Upload failed",
        err instanceof Error ? err.message : "Upload blocked"
      )
    }
  }

  const handlePreview = (row: FileRecord) => {
    try {
      const { file } = authorizeFileAction(companyId, row.id, "Preview")
      setPreviewTarget(file)
    } catch (err) {
      toastError(
        "Preview denied",
        err instanceof Error ? err.message : "Access denied"
      )
    }
  }

  const handleDownload = (row: FileRecord) => {
    try {
      const { webViewLink, file } = authorizeFileAction(
        companyId,
        row.id,
        "Download"
      )
      success(
        `Authorized download: ${file.fileName}`,
        `Verified permission for ${webViewLink}`
      )
    } catch (err) {
      toastError(
        "Download denied",
        err instanceof Error ? err.message : "Access denied"
      )
    }
  }

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!renameTarget) return
    try {
      renameFile(companyId, renameTarget.id, renameValue)
      success("File renamed")
      setRenameTarget(null)
    } catch (err) {
      toastError(
        "Rename denied",
        err instanceof Error ? err.message : "Permission denied"
      )
    }
  }

  const handleGrantAccess = (e: React.FormEvent) => {
    e.preventDefault()
    if (!accessTarget) return
    try {
      grantFilePermission({
        companyId,
        fileRecordId: accessTarget.id,
        membershipId: grantMemberId || companyStaff[0]?.id || null,
        accessLevel: grantLevel,
      })
      success("File access permission granted")
    } catch (err) {
      toastError(
        "Permission update blocked",
        err instanceof Error ? err.message : "Permission denied"
      )
    }
  }

  const columns: DataTableColumn<FileRecord>[] = [
    {
      id: "name",
      header: "File Name",
      accessorKey: "fileName",
      sortable: true,
      cell: (r) => (
        <div className="flex items-start gap-2">
          <FileIcon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div>
            <div className="font-semibold">{r.fileName}</div>
            <div className="text-xs text-muted-foreground">
              {r.extensionLabel} · {formatFileSize(r.fileSizeBytes)} · Drive ID:{" "}
              <code>{r.googleFileId}</code>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: "category",
      header: "Category / Ver.",
      cell: (r) => (
        <div className="text-xs">
          <div>{r.fileCategory}</div>
          {r.fileCategory === "Task Submission" && (
            <div className="text-muted-foreground">v{r.submissionVersion}</div>
          )}
        </div>
      ),
    },
    {
      id: "folder",
      header: "Drive Folder",
      cell: (r) =>
        folders.find((fl) => fl.id === r.folderId)?.folderName ?? "Company Root",
    },
    {
      id: "uploader",
      header: "Uploaded By",
      cell: (r) => (
        <div className="text-xs">
          <div>{r.uploadedByName}</div>
          <div className="text-muted-foreground">{r.createdAt.slice(0, 10)}</div>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (r) => (
        <StatusBadge
          status={r.uploadStatus}
          variant={
            r.uploadStatus === "Uploaded"
              ? "success"
              : r.uploadStatus === "Failed"
                ? "destructive"
                : "warning"
          }
          label={r.uploadStatus}
        />
      ),
    },
  ]

  const targetPermissions = accessTarget
    ? accessPermissions.filter((p) => p.fileRecordId === accessTarget.id)
    : []

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchBar
          value={search}
          onValueChange={setSearch}
          placeholder="Search files by filename or uploader..."
          containerClassName="flex-1"
        />
        <div className="w-44">
          <SelectInput
            value={extFilter}
            onChange={(e) =>
              setExtFilter(e.target.value as "ALL" | SupportedDocumentExt)
            }
            options={[
              { value: "ALL", label: "All Formats" },
              ...SUPPORTED_EXTENSIONS_LIST.map((ext) => ({
                value: ext,
                label: ext,
              })),
            ]}
          />
        </div>
        <Button size="sm" onClick={handleOpenUpload}>
          <Upload className="mr-1.5 h-4 w-4" />
          Upload File
        </Button>
      </div>

      {filteredFiles.length === 0 ? (
        <EmptyState
          title={emptyTitle}
          description="Upload supported formats (PDF, DOCX, XLSX, PPTX, JPG, PNG, MP4, MP3) directly into this company Drive folder."
          actionLabel="Upload File"
          onAction={handleOpenUpload}
        />
      ) : (
        <DataTable
          data={filteredFiles}
          columns={columns}
          getRowId={(r) => r.id}
          paginated
          pageSize={8}
          actions={[
            { label: "Preview", icon: Eye, onClick: handlePreview },
            { label: "Download", icon: Download, onClick: handleDownload },
            {
              label: "Rename",
              icon: Edit3,
              onClick: (row) => {
                setRenameTarget(row)
                setRenameValue(row.fileName)
              },
            },
            {
              label: "Manage Access",
              icon: Shield,
              onClick: (row) => {
                setAccessTarget(row)
                setGrantMemberId(companyStaff[0]?.id ?? "")
              },
            },
          ]}
        />
      )}

      {/* Upload Dialog */}
      <FormDialog
        open={isUploadOpen}
        onOpenChange={setIsUploadOpen}
        title="Upload Document to Company Google Drive"
        description="Enforces Drive OAuth token validity, storage quota check, and MIME whitelist."
        submitLabel="Start Upload"
        onSubmit={handleUploadSubmit}
      >
        <TextInput
          label="Filename (include extension)"
          value={uploadName}
          onChange={(e) => setUploadName(e.target.value)}
          placeholder="Campaign-Brief.pdf / Cut-v2.mp4 / Sheet.xlsx"
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            label="Target Drive Folder"
            value={uploadFolderId}
            onChange={(e) => setUploadFolderId(e.target.value)}
            options={folders.map((fl) => ({
              value: fl.id,
              label: `${fl.folderName} (${fl.folderCategory})`,
            }))}
          />
          <NumberInput
            label="Simulated File Size (KB)"
            value={uploadSizeKb}
            min={1}
            onChange={(e) => setUploadSizeKb(e.target.value)}
          />
        </div>
        <CheckboxInput
          label="Simulate Google Drive API quota exceeded error"
          checked={simulateQuotaErr}
          onChange={(e) => setSimulateQuotaErr(e.target.checked)}
        />
        {uploadProgress > 0 && (
          <div className="space-y-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="text-right text-xs text-muted-foreground">
              {uploadProgress}%
            </p>
          </div>
        )}
      </FormDialog>

      {/* Preview Dialog */}
      <Dialog
        open={Boolean(previewTarget)}
        onOpenChange={(open) => !open && setPreviewTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{previewTarget?.fileName}</DialogTitle>
            <DialogDescription>
              {previewTarget?.mimeType} ·{" "}
              {previewTarget ? formatFileSize(previewTarget.fileSizeBytes) : ""}
            </DialogDescription>
          </DialogHeader>
          {previewTarget && (
            <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4 text-xs">
              <div>
                <strong>Google Drive File ID:</strong>{" "}
                <code>{previewTarget.googleFileId}</code>
              </div>
              <div>
                <strong>Uploaded By:</strong> {previewTarget.uploadedByName} on{" "}
                {previewTarget.createdAt.slice(0, 19).replace("T", " ")}
              </div>
              <div>
                <strong>Authorized Link:</strong>{" "}
                <span className="break-all text-primary">
                  {previewTarget.webViewLink}
                </span>
              </div>
              <p className="text-muted-foreground">
                Live embedded Google Drive viewer renders once real Google OAuth
                file streaming is connected.
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Rename Dialog */}
      <FormDialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => !open && setRenameTarget(null)}
        title="Rename Drive File"
        submitLabel="Save Name"
        size="sm"
        onSubmit={handleRenameSubmit}
      >
        <TextInput
          label="New File Name"
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          required
        />
      </FormDialog>

      {/* Access Management Dialog */}
      <FormDialog
        open={Boolean(accessTarget)}
        onOpenChange={(open) => !open && setAccessTarget(null)}
        title={`Access Control: ${accessTarget?.fileName ?? ""}`}
        description="Manage granular member-level file_access_permissions."
        submitLabel="Grant Access"
        onSubmit={handleGrantAccess}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            label="Company Employee"
            value={grantMemberId}
            onChange={(e) => setGrantMemberId(e.target.value)}
            options={companyStaff.map((s) => ({
              value: s.id,
              label: `${s.name} (${s.role})`,
            }))}
          />
          <SelectInput
            label="Access Level"
            value={grantLevel}
            onChange={(e) => setGrantLevel(e.target.value as FileAccessLevel)}
            options={["View", "Download", "Edit", "Manage"].map((lv) => ({
              value: lv,
              label: lv,
            }))}
          />
        </div>
        <div className="space-y-2 rounded-lg border border-border p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-muted-foreground">
            <Lock className="h-3.5 w-3.5" />
            Active Permission Grants ({targetPermissions.length})
          </div>
          {targetPermissions.length === 0 ? (
            <p className="text-muted-foreground">
              Only uploader and role-authorized admins can access this file.
            </p>
          ) : (
            targetPermissions.map((p) => {
              const member = companyStaff.find((s) => s.id === p.membershipId)
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded border border-border px-2.5 py-1.5"
                >
                  <span>
                    <strong>{member?.name ?? p.roleName ?? p.membershipId}</strong>{" "}
                    — {p.accessLevel}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() => revokeFilePermission(companyId, p.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                  </Button>
                </div>
              )
            })
          )}
        </div>
        <div className="text-[11px] text-muted-foreground">
          <Plus className="mr-1 inline h-3 w-3" />
          Submit to append grant into `file_access_permissions`.
        </div>
      </FormDialog>
    </div>
  )
}
