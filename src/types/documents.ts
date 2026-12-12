export type DriveConnectionStatus =
  | "Connected"
  | "Expired"
  | "Revoked"
  | "Disconnected"
  | "Error"

export type DriveFolderCategory =
  | "Company Root"
  | "General Documents"
  | "Employees"
  | "Clients"
  | "Client Folder"
  | "Projects"
  | "Project Folder"
  | "Documents"
  | "Scripts"
  | "Posters"
  | "Videos"
  | "Deliverables"
  | "Reports"
  | "Finance"
  | "Invoices"
  | "Quotations"
  | "Receipts"
  | "HR"
  | "Employee Documents"

export type FileCategory =
  | "General"
  | "Client"
  | "Project"
  | "Task Reference"
  | "Task Submission"
  | "Employee HR"
  | "Finance"

export type SupportedDocumentMimeType =
  | "application/pdf"
  | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  | "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  | "image/jpeg"
  | "image/png"
  | "video/mp4"
  | "audio/mpeg"

export type SupportedDocumentExt =
  | "PDF"
  | "DOCX"
  | "XLSX"
  | "PPTX"
  | "JPG"
  | "PNG"
  | "MP4"
  | "MP3"

export type FileAccessLevel = "View" | "Download" | "Edit" | "Manage"

export interface GoogleDriveConnectionRecord {
  id: string
  companyId: string
  googleAccountEmail: string
  driveFolderId: string
  connectionStatus: DriveConnectionStatus
  oauthScopes: string[]
  quotaBytesTotal: number
  quotaBytesUsed: number
  lastSyncedAt: string | null
  lastError: string | null
  connectedByName: string | null
  connectedAt: string | null
}

export interface DriveFolderRecord {
  id: string
  companyId: string
  connectionId: string | null
  parentFolderId: string | null
  clientId: string | null
  projectId: string | null
  membershipId: string | null
  folderName: string
  folderCategory: DriveFolderCategory
  googleFolderId: string
  createdAt: string
}

export interface FileRecord {
  id: string
  companyId: string
  folderId: string | null
  clientId: string | null
  projectId: string | null
  taskId: string | null
  membershipId: string | null
  submissionId: string | null
  submissionVersion: number
  fileCategory: FileCategory
  fileName: string
  mimeType: SupportedDocumentMimeType
  extensionLabel: SupportedDocumentExt
  fileSizeBytes: number
  googleFileId: string
  webViewLink: string
  uploadStatus: "Pending" | "Uploaded" | "Failed" | "Deleted"
  errorMessage: string | null
  uploadedById: string
  uploadedByName: string
  createdAt: string
  updatedAt: string
}

export interface FileAccessPermissionRecord {
  id: string
  companyId: string
  fileRecordId: string
  membershipId: string | null
  roleName: string | null
  accessLevel: FileAccessLevel
  createdByName: string
  createdAt: string
}

export interface FileActivityLogRecord {
  id: string
  companyId: string
  fileRecordId: string | null
  actorName: string
  action:
    | "UPLOAD"
    | "DOWNLOAD"
    | "PREVIEW"
    | "RENAME"
    | "MOVE"
    | "PERMISSION_GRANTED"
    | "UPLOAD_FAILED"
    | "OAUTH_CONNECTED"
    | "OAUTH_REVOKED"
  summary: string
  createdAt: string
}

export interface CompanyStorageSummary {
  companyId: string
  totalFiles: number
  uploadedFiles: number
  failedUploads: number
  totalBytesUsed: number
  quotaBytesTotal: number
  quotaUsedPct: number
  connectionStatus: DriveConnectionStatus
}
