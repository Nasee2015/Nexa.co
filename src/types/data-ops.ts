export type ImportEntityType =
  | "crm_leads"
  | "contacts"
  | "clients"
  | "employees"
  | "services"
  | "projects"
  | "tasks"
  | "income_records"
  | "expense_records"

export type ImportFileFormat = "CSV" | "XLSX"

export type ExportEntityType =
  | "leads"
  | "contacts"
  | "clients"
  | "projects"
  | "tasks"
  | "employees"
  | "attendance"
  | "performance"
  | "income"
  | "expenses"
  | "invoices"
  | "payroll"
  | "reports"

export interface ImportFieldDef {
  key: string
  label: string
  required: boolean
  type: "string" | "number" | "email" | "date"
}

export interface ImportJobRecord {
  id: string
  companyId: string
  entityType: ImportEntityType
  fileName: string
  fileFormat: ImportFileFormat
  columnMapping: Record<string, string>
  totalRecords: number
  successfulRecords: number
  failedRecords: number
  duplicateRecords: number
  rollbackOnFailure: boolean
  status:
    | "Draft"
    | "Validating"
    | "Processing"
    | "Completed"
    | "Rolled Back"
    | "Failed"
  importedById: string
  importedByName: string
  createdAt: string
  completedAt: string | null
}

export interface ImportErrorRecord {
  id: string
  companyId: string
  importJobId: string
  rowNumber: number
  errorType: "Validation" | "Duplicate" | "Reference" | "Processing"
  errorMessage: string
  rawRow: Record<string, string>
  resolutionStatus: "Unresolved" | "Skipped" | "Merged" | "Imported"
  createdAt: string
}

export interface ValidatedImportRow {
  rowNumber: number
  rawRow: Record<string, string>
  mapped: Record<string, string>
  isValid: boolean
  isDuplicate: boolean
  duplicateMatchLabel: string | null
  errorMessage: string | null
}

export type BackupType = "Daily" | "Weekly" | "Manual"
export type BackupScope = "Platform" | "Company"
export type BackupStatus =
  | "Pending"
  | "Running"
  | "Completed"
  | "Verified"
  | "Failed"

export interface BackupScheduleRecord {
  id: string
  companyId: string | null
  scope: BackupScope
  frequency: BackupType
  retentionDays: number
  notifyOnFailure: boolean
  isActive: boolean
  lastRunAt: string | null
  nextRunAt: string | null
}

export interface BackupRecord {
  id: string
  companyId: string | null
  companyName: string | null
  backupType: BackupType
  backupScope: BackupScope
  storageProvider: "Private Storage" | "Supabase Managed"
  storageReference: string
  checksumSha256: string
  backupStatus: BackupStatus
  fileSizeBytes: number
  recordCounts: Record<string, number>
  startedAt: string
  completedAt: string | null
  errorMessage: string | null
  createdByName: string
  snapshotPayload?: string
}

export interface BackupVerificationRecord {
  id: string
  backupId: string
  companyId: string | null
  verificationStatus: "Passed" | "Failed"
  checksumMatched: boolean
  recordCounts: Record<string, number>
  verifiedByName: string
  notes: string
  verifiedAt: string
}

export interface RestoreRecord {
  id: string
  backupId: string
  companyId: string | null
  restoreScope: BackupScope
  restoreStatus:
    | "Pending Confirmation"
    | "In Progress"
    | "Completed"
    | "Blocked"
    | "Failed"
  authorizationConfirmed: boolean
  preRestoreSnapshotId: string | null
  integrityCheckPassed: boolean
  restoredRowCounts: Record<string, number>
  notes: string
  initiatedByName: string
  startedAt: string
  completedAt: string | null
}

export interface BackupAuditRecord {
  id: string
  companyId: string | null
  actorName: string
  action:
    | "BACKUP_CREATED"
    | "BACKUP_VERIFIED"
    | "BACKUP_FAILED"
    | "RESTORE_INITIATED"
    | "RESTORE_COMPLETED"
    | "RESTORE_BLOCKED"
    | "IMPORT_COMPLETED"
    | "IMPORT_ROLLED_BACK"
  summary: string
  createdAt: string
}
