import * as React from "react"
import type {
  CompanyStorageSummary,
  DriveConnectionStatus,
  DriveFolderCategory,
  DriveFolderRecord,
  FileAccessLevel,
  FileAccessPermissionRecord,
  FileActivityLogRecord,
  FileCategory,
  FileRecord,
  GoogleDriveConnectionRecord,
} from "@/types/documents"

export interface UploadDocumentInput {
  companyId: string
  folderId: string | null
  fileName: string
  fileSizeBytes: number
  fileCategory: FileCategory
  clientId?: string | null
  projectId?: string | null
  taskId?: string | null
  membershipId?: string | null
  submissionId?: string | null
  simulateQuotaFailure?: boolean
}

export interface GrantFilePermissionInput {
  companyId: string
  fileRecordId: string
  membershipId?: string | null
  roleName?: string | null
  accessLevel: FileAccessLevel
}

export interface DocumentContextValue {
  connections: GoogleDriveConnectionRecord[]
  folders: DriveFolderRecord[]
  files: FileRecord[]
  accessPermissions: FileAccessPermissionRecord[]
  activityLogs: FileActivityLogRecord[]
  getCompanyConnection: (companyId: string) => GoogleDriveConnectionRecord | null
  getCompanyStorageSummary: (companyId: string) => CompanyStorageSummary
  connectCompanyDrive: (
    companyId: string,
    googleEmail: string
  ) => GoogleDriveConnectionRecord
  setDriveConnectionStatus: (
    companyId: string,
    status: DriveConnectionStatus,
    reason?: string
  ) => void
  refreshDriveOAuthToken: (companyId: string) => void
  ensureProjectFolderHierarchy: (params: {
    companyId: string
    clientId: string
    clientName: string
    projectId: string
    projectName: string
  }) => DriveFolderRecord[]
  createSubfolder: (params: {
    companyId: string
    parentFolderId: string
    folderName: string
    folderCategory: DriveFolderCategory
  }) => DriveFolderRecord
  uploadFile: (input: UploadDocumentInput) => FileRecord
  authorizeFileAction: (
    companyId: string,
    fileId: string,
    action: "Preview" | "Download"
  ) => { webViewLink: string; file: FileRecord }
  renameFile: (companyId: string, fileId: string, nextName: string) => void
  moveFile: (companyId: string, fileId: string, targetFolderId: string) => void
  grantFilePermission: (
    input: GrantFilePermissionInput
  ) => FileAccessPermissionRecord
  revokeFilePermission: (companyId: string, permissionId: string) => void
}

export const DocumentContext = React.createContext<
  DocumentContextValue | undefined
>(undefined)
DocumentContext.displayName = "DocumentContext"
