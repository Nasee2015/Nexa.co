import type { AuthUserProfile } from "@/types/auth"
import type {
  CompanyStorageSummary,
  DriveFolderCategory,
  DriveFolderRecord,
  FileAccessLevel,
  FileAccessPermissionRecord,
  FileRecord,
  GoogleDriveConnectionRecord,
  SupportedDocumentExt,
  SupportedDocumentMimeType,
} from "@/types/documents"

export const SUPPORTED_DOCUMENT_MAP: Record<
  string,
  { ext: SupportedDocumentExt; mimeType: SupportedDocumentMimeType }
> = {
  pdf: { ext: "PDF", mimeType: "application/pdf" },
  docx: {
    ext: "DOCX",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  xlsx: {
    ext: "XLSX",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  pptx: {
    ext: "PPTX",
    mimeType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  },
  jpg: { ext: "JPG", mimeType: "image/jpeg" },
  jpeg: { ext: "JPG", mimeType: "image/jpeg" },
  png: { ext: "PNG", mimeType: "image/png" },
  mp4: { ext: "MP4", mimeType: "video/mp4" },
  mp3: { ext: "MP3", mimeType: "audio/mpeg" },
}

export const SUPPORTED_EXTENSIONS_LIST: SupportedDocumentExt[] = [
  "PDF",
  "DOCX",
  "XLSX",
  "PPTX",
  "JPG",
  "PNG",
  "MP4",
  "MP3",
]

export function resolveSupportedFileFormat(fileName: string): {
  ext: SupportedDocumentExt
  mimeType: SupportedDocumentMimeType
} | null {
  const parts = fileName.trim().toLowerCase().split(".")
  if (parts.length < 2) return null
  const extKey = parts[parts.length - 1]
  return SUPPORTED_DOCUMENT_MAP[extKey] ?? null
}

const ACCESS_RANK: Record<FileAccessLevel, number> = {
  View: 1,
  Download: 2,
  Edit: 3,
  Manage: 4,
}

export function checkUserFileAccess(params: {
  user: AuthUserProfile | null
  actingMembershipId?: string | null
  companyId: string
  file: FileRecord
  permissions: FileAccessPermissionRecord[]
  requiredLevel: FileAccessLevel
}): { allowed: boolean; reason?: string } {
  const {
    user,
    actingMembershipId = null,
    companyId,
    file,
    permissions,
    requiredLevel,
  } = params

  if (!user) {
    return { allowed: false, reason: "Sign in required for file access." }
  }
  if (file.companyId !== companyId) {
    return {
      allowed: false,
      reason: "Cross-company file access is strictly prohibited.",
    }
  }
  if (user.role === "Super Admin" || user.role === "Administrator") {
    return { allowed: true }
  }
  if (
    file.uploadedById === user.id &&
    (requiredLevel === "View" || requiredLevel === "Download")
  ) {
    return { allowed: true }
  }
  if (
    user.role === "Finance Manager" &&
    (file.fileCategory === "Finance" ||
      file.fileCategory === "Client" ||
      file.fileCategory === "General") &&
    requiredLevel !== "Manage"
  ) {
    return { allowed: true }
  }
  if (
    user.role === "HR Manager" &&
    (file.fileCategory === "Employee HR" || file.fileCategory === "General") &&
    requiredLevel !== "Manage"
  ) {
    return { allowed: true }
  }

  const reqRank = ACCESS_RANK[requiredLevel]
  const matching = permissions.filter(
    (p) =>
      p.companyId === companyId &&
      p.fileRecordId === file.id &&
      ((actingMembershipId && p.membershipId === actingMembershipId) ||
        p.membershipId === user.id ||
        p.roleName === user.role)
  )

  const highestGranted = matching.reduce(
    (max, p) => Math.max(max, ACCESS_RANK[p.accessLevel]),
    0
  )

  if (highestGranted >= reqRank) {
    return { allowed: true }
  }

  return {
    allowed: false,
    reason: `Missing ${requiredLevel} permission on "${file.fileName}".`,
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  let val = bytes
  let idx = 0
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024
    idx += 1
  }
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`
}

export function computeCompanyStorageSummary(params: {
  companyId: string
  connection: GoogleDriveConnectionRecord | null
  files: FileRecord[]
}): CompanyStorageSummary {
  const { companyId, connection, files } = params
  const companyFiles = files.filter(
    (f) => f.companyId === companyId && f.uploadStatus !== "Deleted"
  )
  const uploadedFiles = companyFiles.filter(
    (f) => f.uploadStatus === "Uploaded"
  )
  const failedUploads = companyFiles.filter(
    (f) => f.uploadStatus === "Failed"
  ).length
  const totalBytesUsed = uploadedFiles.reduce(
    (sum, f) => sum + f.fileSizeBytes,
    0
  )
  const quotaBytesTotal = connection?.quotaBytesTotal ?? 16106127360 // 15 GB default Google Workspace/Drive tier
  const quotaUsedPct =
    quotaBytesTotal > 0
      ? Math.round((totalBytesUsed / quotaBytesTotal) * 1000) / 10
      : 0

  return {
    companyId,
    totalFiles: companyFiles.length,
    uploadedFiles: uploadedFiles.length,
    failedUploads,
    totalBytesUsed,
    quotaBytesTotal,
    quotaUsedPct,
    connectionStatus: connection?.connectionStatus ?? "Disconnected",
  }
}

export function buildProjectSubfolderNodes(params: {
  companyId: string
  connectionId: string | null
  existingFolders: DriveFolderRecord[]
  clientId: string
  clientName: string
  projectId: string
  projectName: string
}): DriveFolderRecord[] {
  const {
    companyId,
    connectionId,
    existingFolders,
    clientId,
    clientName,
    projectId,
    projectName,
  } = params

  const now = new Date().toISOString()
  const created: DriveFolderRecord[] = []
  const pool = () => [...existingFolders, ...created]

  const clientsRoot = pool().find(
    (f) => f.companyId === companyId && f.folderCategory === "Clients"
  )
  if (!clientsRoot) return []

  let clientFolder = pool().find(
    (f) =>
      f.companyId === companyId &&
      f.clientId === clientId &&
      f.folderCategory === "Client Folder"
  )
  if (!clientFolder) {
    clientFolder = {
      id: `df-${companyId}-${clientId}`,
      companyId,
      connectionId,
      parentFolderId: clientsRoot.id,
      clientId,
      projectId: null,
      membershipId: null,
      folderName: clientName,
      folderCategory: "Client Folder",
      googleFolderId: `gd-cli-${clientId}-${Date.now().toString(36)}`,
      createdAt: now,
    }
    created.push(clientFolder)
  }

  let projectsContainer = pool().find(
    (f) =>
      f.companyId === companyId &&
      f.parentFolderId === clientFolder.id &&
      f.folderCategory === "Projects"
  )
  if (!projectsContainer) {
    projectsContainer = {
      id: `df-${companyId}-${clientId}-projects`,
      companyId,
      connectionId,
      parentFolderId: clientFolder.id,
      clientId,
      projectId: null,
      membershipId: null,
      folderName: "Projects",
      folderCategory: "Projects",
      googleFolderId: `gd-prjs-${clientId}-${Date.now().toString(36)}`,
      createdAt: now,
    }
    created.push(projectsContainer)
  }

  let projectFolder = pool().find(
    (f) =>
      f.companyId === companyId &&
      f.projectId === projectId &&
      f.folderCategory === "Project Folder"
  )
  if (!projectFolder) {
    projectFolder = {
      id: `df-${companyId}-${projectId}`,
      companyId,
      connectionId,
      parentFolderId: projectsContainer.id,
      clientId,
      projectId,
      membershipId: null,
      folderName: projectName,
      folderCategory: "Project Folder",
      googleFolderId: `gd-prj-${projectId}-${Date.now().toString(36)}`,
      createdAt: now,
    }
    created.push(projectFolder)
  }

  const subCategories: DriveFolderCategory[] = [
    "Documents",
    "Scripts",
    "Posters",
    "Videos",
    "Deliverables",
    "Reports",
  ]

  for (const cat of subCategories) {
    const exists = pool().some(
      (f) =>
        f.companyId === companyId &&
        f.parentFolderId === projectFolder.id &&
        f.folderCategory === cat
    )
    if (!exists) {
      created.push({
        id: `df-${companyId}-${projectId}-${cat.toLowerCase()}`,
        companyId,
        connectionId,
        parentFolderId: projectFolder.id,
        clientId,
        projectId,
        membershipId: null,
        folderName: cat,
        folderCategory: cat,
        googleFolderId: `gd-sub-${projectId}-${cat.toLowerCase()}`,
        createdAt: now,
      })
    }
  }

  return created
}
