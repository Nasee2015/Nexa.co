import * as React from "react"
import {
  initialDriveConnections,
  initialDriveFolders,
  initialFileAccessPermissions,
  initialFileActivityLogs,
  initialFileRecords,
} from "@/config/documents-demo"
import {
  DocumentContext,
  type DocumentContextValue,
  type GrantFilePermissionInput,
  type UploadDocumentInput,
} from "@/context/document-context"
import { useAuth } from "@/hooks/use-auth"
import {
  buildProjectSubfolderNodes,
  checkUserFileAccess,
  computeCompanyStorageSummary,
  resolveSupportedFileFormat,
} from "@/services/documents"
import type {
  CompanyStorageSummary,
  DriveConnectionStatus,
  DriveFolderCategory,
  DriveFolderRecord,
  FileAccessPermissionRecord,
  FileActivityLogRecord,
  FileRecord,
  GoogleDriveConnectionRecord,
} from "@/types/documents"

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export const DocumentProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, hasRole, hasPermission } = useAuth()

  const [connections, setConnections] = React.useState<
    GoogleDriveConnectionRecord[]
  >(initialDriveConnections)
  const [folders, setFolders] =
    React.useState<DriveFolderRecord[]>(initialDriveFolders)
  const [files, setFiles] = React.useState<FileRecord[]>(initialFileRecords)
  const [accessPermissions, setAccessPermissions] = React.useState<
    FileAccessPermissionRecord[]
  >(initialFileAccessPermissions)
  const [activityLogs, setActivityLogs] = React.useState<
    FileActivityLogRecord[]
  >(initialFileActivityLogs)

  const canManageDriveSettings =
    hasRole(["Super Admin", "Administrator"]) || hasPermission("settings:manage")

  const getCompanyConnection = React.useCallback(
    (companyId: string) =>
      connections.find((c) => c.companyId === companyId) ?? null,
    [connections]
  )

  const getCompanyStorageSummary = React.useCallback(
    (companyId: string): CompanyStorageSummary =>
      computeCompanyStorageSummary({
        companyId,
        connection: getCompanyConnection(companyId),
        files,
      }),
    [getCompanyConnection, files]
  )

  const connectCompanyDrive = React.useCallback(
    (companyId: string, googleEmail: string): GoogleDriveConnectionRecord => {
      if (!canManageDriveSettings) {
        throw new Error(
          "Company Admin or Super Admin permission required to link Google Drive."
        )
      }
      const cleanEmail = googleEmail.trim().toLowerCase()
      if (!cleanEmail.includes("@")) {
        throw new Error("Enter a valid Google Workspace or Drive email.")
      }

      const now = new Date().toISOString()
      const existing = connections.find((c) => c.companyId === companyId)
      const rootFolder = folders.find(
        (f) => f.companyId === companyId && f.folderCategory === "Company Root"
      )

      const updated: GoogleDriveConnectionRecord = existing
        ? {
            ...existing,
            googleAccountEmail: cleanEmail,
            connectionStatus: "Connected",
            lastError: null,
            lastSyncedAt: now,
            connectedByName: user?.name ?? "Company Admin",
            connectedAt: now,
          }
        : {
            id: createId("gdc"),
            companyId,
            googleAccountEmail: cleanEmail,
            driveFolderId: rootFolder?.googleFolderId ?? `gd-root-${companyId}`,
            connectionStatus: "Connected",
            oauthScopes: ["https://www.googleapis.com/auth/drive.file"],
            quotaBytesTotal: 16106127360,
            quotaBytesUsed: 0,
            lastSyncedAt: now,
            lastError: null,
            connectedByName: user?.name ?? "Company Admin",
            connectedAt: now,
          }

      setConnections((prev) =>
        existing
          ? prev.map((c) => (c.companyId === companyId ? updated : c))
          : [...prev, updated]
      )

      setActivityLogs((prev) => [
        {
          id: createId("flog"),
          companyId,
          fileRecordId: null,
          actorName: user?.name ?? "Company Admin",
          action: "OAUTH_CONNECTED",
          summary: `Connected Drive OAuth (${cleanEmail}) with drive.file scope; refresh token vaulted server-side.`,
          createdAt: now,
        },
        ...prev,
      ])

      return updated
    },
    [canManageDriveSettings, connections, folders, user]
  )

  const setDriveConnectionStatus = React.useCallback(
    (companyId: string, status: DriveConnectionStatus, reason?: string) => {
      if (!canManageDriveSettings) {
        throw new Error(
          "Administrator permission required to change OAuth connection state."
        )
      }
      const now = new Date().toISOString()
      setConnections((prev) =>
        prev.map((c) =>
          c.companyId === companyId
            ? {
                ...c,
                connectionStatus: status,
                lastError:
                  status === "Connected"
                    ? null
                    : reason ||
                      `Google Drive OAuth access is ${status}. Reconnect or refresh token.`,
              }
            : c
        )
      )
      setActivityLogs((prev) => [
        {
          id: createId("flog"),
          companyId,
          fileRecordId: null,
          actorName: user?.name ?? "System Security",
          action: status === "Connected" ? "OAUTH_CONNECTED" : "OAUTH_REVOKED",
          summary: `OAuth connection state changed to ${status}${reason ? `: ${reason}` : ""}`,
          createdAt: now,
        },
        ...prev,
      ])
    },
    [canManageDriveSettings, user]
  )

  const refreshDriveOAuthToken = React.useCallback(
    (companyId: string) => {
      const conn = connections.find((c) => c.companyId === companyId)
      if (!conn) {
        throw new Error("No Google Drive connection configured for this company.")
      }
      if (conn.connectionStatus === "Revoked") {
        throw new Error(
          "OAuth refresh blocked: access was revoked by account owner. Re-authorize OAuth consent."
        )
      }
      const now = new Date().toISOString()
      setConnections((prev) =>
        prev.map((c) =>
          c.companyId === companyId
            ? {
                ...c,
                connectionStatus: "Connected",
                lastError: null,
                lastSyncedAt: now,
              }
            : c
        )
      )
    },
    [connections]
  )

  const ensureProjectFolderHierarchy = React.useCallback(
    ({
      companyId,
      clientId,
      clientName,
      projectId,
      projectName,
    }: {
      companyId: string
      clientId: string
      clientName: string
      projectId: string
      projectName: string
    }): DriveFolderRecord[] => {
      const conn = getCompanyConnection(companyId)
      const createdNodes = buildProjectSubfolderNodes({
        companyId,
        connectionId: conn?.id ?? null,
        existingFolders: folders,
        clientId,
        clientName,
        projectId,
        projectName,
      })
      if (createdNodes.length > 0) {
        setFolders((prev) => [...prev, ...createdNodes])
      }
      return createdNodes
    },
    [getCompanyConnection, folders]
  )

  const createSubfolder = React.useCallback(
    ({
      companyId,
      parentFolderId,
      folderName,
      folderCategory,
    }: {
      companyId: string
      parentFolderId: string
      folderName: string
      folderCategory: DriveFolderCategory
    }): DriveFolderRecord => {
      const conn = getCompanyConnection(companyId)
      const cleanName = folderName.trim()
      if (!cleanName) {
        throw new Error("Folder name is required.")
      }
      const created: DriveFolderRecord = {
        id: createId("df"),
        companyId,
        connectionId: conn?.id ?? null,
        parentFolderId,
        clientId: null,
        projectId: null,
        membershipId: null,
        folderName: cleanName,
        folderCategory,
        googleFolderId: `gd-fld-${Date.now().toString(36)}`,
        createdAt: new Date().toISOString(),
      }
      setFolders((prev) => [...prev, created])
      return created
    },
    [getCompanyConnection]
  )

  const uploadFile = React.useCallback(
    (input: UploadDocumentInput): FileRecord => {
      const conn = getCompanyConnection(input.companyId)
      const format = resolveSupportedFileFormat(input.fileName)
      if (!format) {
        throw new Error(
          "Unsupported file format. Allowed: PDF, DOCX, XLSX, PPTX, JPG, PNG, MP4, MP3."
        )
      }

      const now = new Date().toISOString()
      const storage = computeCompanyStorageSummary({
        companyId: input.companyId,
        connection: conn,
        files,
      })

      const tokenFailure =
        !conn ||
        conn.connectionStatus === "Expired" ||
        conn.connectionStatus === "Revoked" ||
        conn.connectionStatus === "Disconnected" ||
        conn.connectionStatus === "Error"

      const quotaFailure =
        Boolean(input.simulateQuotaFailure) ||
        storage.totalBytesUsed + input.fileSizeBytes > storage.quotaBytesTotal

      if (tokenFailure || quotaFailure) {
        const reason = tokenFailure
          ? `Google Drive connection is ${conn?.connectionStatus ?? "Disconnected"}. Refresh or reconnect OAuth first.`
          : "Google Drive storage quota exceeded for this company."

        const failedRecord: FileRecord = {
          id: createId("file"),
          companyId: input.companyId,
          folderId: input.folderId,
          clientId: input.clientId ?? null,
          projectId: input.projectId ?? null,
          taskId: input.taskId ?? null,
          membershipId: input.membershipId ?? null,
          submissionId: input.submissionId ?? null,
          submissionVersion: 1,
          fileCategory: input.fileCategory,
          fileName: input.fileName.trim(),
          mimeType: format.mimeType,
          extensionLabel: format.ext,
          fileSizeBytes: Math.max(1024, input.fileSizeBytes),
          googleFileId: `failed-${Date.now().toString(36)}`,
          webViewLink: "",
          uploadStatus: "Failed",
          errorMessage: reason,
          uploadedById: user?.id ?? "usr-001",
          uploadedByName: user?.name ?? "Staff Member",
          createdAt: now,
          updatedAt: now,
        }

        setFiles((prev) => [failedRecord, ...prev])
        setActivityLogs((prev) => [
          {
            id: createId("flog"),
            companyId: input.companyId,
            fileRecordId: failedRecord.id,
            actorName: user?.name ?? "Staff Member",
            action: "UPLOAD_FAILED",
            summary: `Upload failed for ${failedRecord.fileName}: ${reason}`,
            createdAt: now,
          },
          ...prev,
        ])
        throw new Error(reason)
      }

      const priorTaskFiles = input.taskId
        ? files.filter(
            (f) =>
              f.companyId === input.companyId &&
              f.taskId === input.taskId &&
              f.fileCategory === "Task Submission"
          ).length
        : 0

      const nextVersion =
        input.fileCategory === "Task Submission" ? priorTaskFiles + 1 : 1
      const gFileId = `gd-file-${Date.now().toString(36)}`

      const created: FileRecord = {
        id: createId("file"),
        companyId: input.companyId,
        folderId: input.folderId,
        clientId: input.clientId ?? null,
        projectId: input.projectId ?? null,
        taskId: input.taskId ?? null,
        membershipId: input.membershipId ?? null,
        submissionId: input.submissionId ?? null,
        submissionVersion: nextVersion,
        fileCategory: input.fileCategory,
        fileName: input.fileName.trim(),
        mimeType: format.mimeType,
        extensionLabel: format.ext,
        fileSizeBytes: Math.max(1024, input.fileSizeBytes),
        googleFileId: gFileId,
        webViewLink: `https://drive.google.com/file/d/${gFileId}/view`,
        uploadStatus: "Uploaded",
        errorMessage: null,
        uploadedById: user?.id ?? "usr-001",
        uploadedByName: user?.name ?? "Staff Member",
        createdAt: now,
        updatedAt: now,
      }

      setFiles((prev) => [created, ...prev])
      setConnections((prev) =>
        prev.map((c) =>
          c.companyId === input.companyId
            ? {
                ...c,
                quotaBytesUsed: c.quotaBytesUsed + created.fileSizeBytes,
                lastSyncedAt: now,
              }
            : c
        )
      )
      setActivityLogs((prev) => [
        {
          id: createId("flog"),
          companyId: input.companyId,
          fileRecordId: created.id,
          actorName: user?.name ?? "Staff Member",
          action: "UPLOAD",
          summary: `Uploaded ${created.fileName} (v${created.submissionVersion})`,
          createdAt: now,
        },
        ...prev,
      ])

      return created
    },
    [getCompanyConnection, files, user]
  )

  const authorizeFileAction = React.useCallback(
    (companyId: string, fileId: string, action: "Preview" | "Download") => {
      const file = files.find((f) => f.id === fileId)
      if (!file) {
        throw new Error("File record not found.")
      }
      if (file.uploadStatus !== "Uploaded") {
        throw new Error(
          `Cannot ${action.toLowerCase()} file with status "${file.uploadStatus}".`
        )
      }

      const check = checkUserFileAccess({
        user,
        companyId,
        file,
        permissions: accessPermissions,
        requiredLevel: action === "Preview" ? "View" : "Download",
      })
      if (!check.allowed) {
        throw new Error(check.reason ?? "Access denied for file operation.")
      }

      setActivityLogs((prev) => [
        {
          id: createId("flog"),
          companyId,
          fileRecordId: file.id,
          actorName: user?.name ?? "Authorized User",
          action: action === "Preview" ? "PREVIEW" : "DOWNLOAD",
          summary: `Authorized ${action.toLowerCase()} for ${file.fileName}`,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ])

      return { webViewLink: file.webViewLink, file }
    },
    [files, user, accessPermissions]
  )

  const renameFile = React.useCallback(
    (companyId: string, fileId: string, nextName: string) => {
      const target = files.find(
        (f) => f.id === fileId && f.companyId === companyId
      )
      if (!target) {
        throw new Error("File record not found.")
      }
      const check = checkUserFileAccess({
        user,
        companyId,
        file: target,
        permissions: accessPermissions,
        requiredLevel: "Edit",
      })
      if (!check.allowed) {
        throw new Error(check.reason ?? "Insufficient permissions to rename.")
      }
      const cleanName = nextName.trim()
      if (!cleanName) {
        throw new Error("New file name cannot be empty.")
      }
      const now = new Date().toISOString()
      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileId ? { ...f, fileName: cleanName, updatedAt: now } : f
        )
      )
      setActivityLogs((prev) => [
        {
          id: createId("flog"),
          companyId,
          fileRecordId: fileId,
          actorName: user?.name ?? "Editor",
          action: "RENAME",
          summary: `Renamed "${target.fileName}" to "${cleanName}"`,
          createdAt: now,
        },
        ...prev,
      ])
    },
    [files, user, accessPermissions]
  )

  const moveFile = React.useCallback(
    (companyId: string, fileId: string, targetFolderId: string) => {
      const target = files.find(
        (f) => f.id === fileId && f.companyId === companyId
      )
      const folder = folders.find(
        (fl) => fl.id === targetFolderId && fl.companyId === companyId
      )
      if (!target || !folder) {
        throw new Error("Target file or destination folder not found.")
      }
      const check = checkUserFileAccess({
        user,
        companyId,
        file: target,
        permissions: accessPermissions,
        requiredLevel: "Edit",
      })
      if (!check.allowed) {
        throw new Error(check.reason ?? "Insufficient permissions to move file.")
      }
      const now = new Date().toISOString()
      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileId
            ? { ...f, folderId: targetFolderId, updatedAt: now }
            : f
        )
      )
      setActivityLogs((prev) => [
        {
          id: createId("flog"),
          companyId,
          fileRecordId: fileId,
          actorName: user?.name ?? "Editor",
          action: "MOVE",
          summary: `Moved "${target.fileName}" to folder "${folder.folderName}"`,
          createdAt: now,
        },
        ...prev,
      ])
    },
    [files, folders, user, accessPermissions]
  )

  const grantFilePermission = React.useCallback(
    (input: GrantFilePermissionInput): FileAccessPermissionRecord => {
      if (!canManageDriveSettings) {
        throw new Error(
          "Company Admin or Document Manage permission required to share files."
        )
      }
      if (!input.membershipId && !input.roleName) {
        throw new Error("Specify an employee membership or role target.")
      }
      const now = new Date().toISOString()
      const created: FileAccessPermissionRecord = {
        id: createId("fperm"),
        companyId: input.companyId,
        fileRecordId: input.fileRecordId,
        membershipId: input.membershipId ?? null,
        roleName: input.roleName ?? null,
        accessLevel: input.accessLevel,
        createdByName: user?.name ?? "Administrator",
        createdAt: now,
      }
      setAccessPermissions((prev) => [created, ...prev])
      setActivityLogs((prev) => [
        {
          id: createId("flog"),
          companyId: input.companyId,
          fileRecordId: input.fileRecordId,
          actorName: user?.name ?? "Administrator",
          action: "PERMISSION_GRANTED",
          summary: `Granted ${input.accessLevel} permission (${input.membershipId ?? input.roleName})`,
          createdAt: now,
        },
        ...prev,
      ])
      return created
    },
    [canManageDriveSettings, user]
  )

  const revokeFilePermission = React.useCallback(
    (companyId: string, permissionId: string) => {
      if (!canManageDriveSettings) {
        throw new Error("Insufficient permission to revoke file access.")
      }
      setAccessPermissions((prev) =>
        prev.filter(
          (p) => !(p.id === permissionId && p.companyId === companyId)
        )
      )
    },
    [canManageDriveSettings]
  )

  const value = React.useMemo<DocumentContextValue>(
    () => ({
      connections,
      folders,
      files,
      accessPermissions,
      activityLogs,
      getCompanyConnection,
      getCompanyStorageSummary,
      connectCompanyDrive,
      setDriveConnectionStatus,
      refreshDriveOAuthToken,
      ensureProjectFolderHierarchy,
      createSubfolder,
      uploadFile,
      authorizeFileAction,
      renameFile,
      moveFile,
      grantFilePermission,
      revokeFilePermission,
    }),
    [
      connections,
      folders,
      files,
      accessPermissions,
      activityLogs,
      getCompanyConnection,
      getCompanyStorageSummary,
      connectCompanyDrive,
      setDriveConnectionStatus,
      refreshDriveOAuthToken,
      ensureProjectFolderHierarchy,
      createSubfolder,
      uploadFile,
      authorizeFileAction,
      renameFile,
      moveFile,
      grantFilePermission,
      revokeFilePermission,
    ]
  )

  return (
    <DocumentContext.Provider value={value}>
      {children}
    </DocumentContext.Provider>
  )
}
