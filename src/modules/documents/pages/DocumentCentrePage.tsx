import * as React from "react"
import { Link, useOutletContext } from "react-router-dom"
import { Cloud, Folder, FolderPlus, HardDrive } from "lucide-react"
import { PageHeading, StatusBadge } from "@/components/common"
import { FormDialog } from "@/components/dialogs"
import { TextInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useDocuments } from "@/hooks/use-documents"
import { useToast } from "@/hooks/use-toast"
import { formatFileSize } from "@/services/documents"
import { DocumentsSubNav } from "../components/DocumentsSubNav"
import { FileExplorerPanel } from "../components/FileExplorerPanel"

export const DocumentCentrePage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const {
    folders,
    files,
    activityLogs,
    getCompanyConnection,
    getCompanyStorageSummary,
    createSubfolder,
  } = useDocuments()
  const { success, error: toastError } = useToast()

  const connection = getCompanyConnection(activeCompany.id)
  const storage = getCompanyStorageSummary(activeCompany.id)

  const companyFolders = React.useMemo(
    () => folders.filter((f) => f.companyId === activeCompany.id),
    [folders, activeCompany.id]
  )
  const companyFiles = React.useMemo(
    () => files.filter((f) => f.companyId === activeCompany.id),
    [files, activeCompany.id]
  )
  const companyLogs = React.useMemo(
    () => activityLogs.filter((l) => l.companyId === activeCompany.id).slice(0, 6),
    [activityLogs, activeCompany.id]
  )

  const [selectedFolderId, setSelectedFolderId] = React.useState<string>("")
  const [isNewFolderOpen, setIsNewFolderOpen] = React.useState(false)
  const [newFolderName, setNewFolderName] = React.useState("")

  const visibleFiles = React.useMemo(
    () =>
      selectedFolderId
        ? companyFiles.filter((f) => f.folderId === selectedFolderId)
        : companyFiles,
    [companyFiles, selectedFolderId]
  )

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault()
    const root = companyFolders.find(
      (f) => f.folderCategory === "Company Root"
    )
    if (!root) return
    try {
      const created = createSubfolder({
        companyId: activeCompany.id,
        parentFolderId: selectedFolderId || root.id,
        folderName: newFolderName,
        folderCategory: "General Documents",
      })
      success("Drive folder created", `Stored ID ${created.googleFolderId}.`)
      setNewFolderName("")
      setIsNewFolderOpen(false)
    } catch (err) {
      toastError(
        "Unable to create folder",
        err instanceof Error ? err.message : "Error"
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Document Centre & Google Drive Vault"
        description={`Company-isolated document storage for ${activeCompany.name} with dynamic Drive folder IDs, file permissions, and upload audit logs.`}
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Documents" },
        ]}
        badge={
          <StatusBadge
            status={storage.connectionStatus}
            variant={
              storage.connectionStatus === "Connected"
                ? "success"
                : storage.connectionStatus === "Expired" ||
                    storage.connectionStatus === "Revoked"
                  ? "destructive"
                  : "warning"
            }
            label={`Drive: ${storage.connectionStatus}`}
          />
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIsNewFolderOpen(true)}
            >
              <FolderPlus className="mr-1.5 h-4 w-4" />
              New Folder
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to="/documents/drive-settings">
                <Cloud className="mr-1.5 h-4 w-4" />
                Drive OAuth Settings
              </Link>
            </Button>
          </div>
        }
      />

      <DocumentsSubNav />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Connected Account
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="truncate text-sm font-semibold">
              {connection?.googleAccountEmail ?? "Not Connected"}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Root ID: <code>{connection?.driveFolderId ?? "—"}</code>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Total Files & Failures
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{storage.uploadedFiles}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {storage.failedUploads} failed upload attempt(s) logged
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Company Storage Usage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-lg font-bold">
              <HardDrive className="h-4 w-4 text-primary" />
              {formatFileSize(storage.totalBytesUsed)}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              of {formatFileSize(storage.quotaBytesTotal)} quota (
              {storage.quotaUsedPct}%)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Provisioned Folders
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyFolders.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Dynamic Google Drive folder tree
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-4">
        <Card className="h-fit lg:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Folder Navigation</CardTitle>
            <CardDescription className="text-xs">
              Stored per-company folder IDs
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-xs">
            <button
              type="button"
              onClick={() => setSelectedFolderId("")}
              className={`flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left font-medium ${
                selectedFolderId === ""
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-muted"
              }`}
            >
              <Folder className="h-3.5 w-3.5" />
              <span>All Company Files ({companyFiles.length})</span>
            </button>
            {companyFolders.map((fl) => (
              <button
                key={fl.id}
                type="button"
                onClick={() => setSelectedFolderId(fl.id)}
                className={`flex w-full items-center justify-between gap-2 rounded px-2.5 py-1.5 text-left ${
                  selectedFolderId === fl.id
                    ? "bg-primary text-primary-foreground"
                    : "hover:bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                <span className="flex items-center gap-1.5 truncate">
                  <Folder className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{fl.folderName}</span>
                </span>
                <span className="shrink-0 text-[10px] opacity-75">
                  {companyFiles.filter((f) => f.folderId === fl.id).length}
                </span>
              </button>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-3">
          <FileExplorerPanel
            companyId={activeCompany.id}
            files={visibleFiles}
            folders={companyFolders}
            defaultCategory="General"
            defaultFolderId={selectedFolderId || null}
          />

          {companyLogs.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  Upload & Access Audit History
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {companyLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-3 py-1.5"
                  >
                    <span>
                      <strong>{log.actorName}</strong> ·{" "}
                      <code>{log.action}</code> — {log.summary}
                    </span>
                    <span className="text-muted-foreground">
                      {log.createdAt.slice(0, 19).replace("T", " ")}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <FormDialog
        open={isNewFolderOpen}
        onOpenChange={setIsNewFolderOpen}
        title="Create Subfolder in Company Drive"
        submitLabel="Create Folder"
        size="sm"
        onSubmit={handleCreateFolder}
      >
        <TextInput
          label="Folder Name"
          value={newFolderName}
          onChange={(e) => setNewFolderName(e.target.value)}
          placeholder="Compliance & Contracts"
          required
        />
      </FormDialog>
    </div>
  )
}
