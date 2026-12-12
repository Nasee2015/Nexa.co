import * as React from "react"
import type {
  BackupAuditRecord,
  BackupRecord,
  BackupScheduleRecord,
  BackupScope,
  BackupType,
  BackupVerificationRecord,
  ExportEntityType,
  ImportEntityType,
  ImportErrorRecord,
  ImportFileFormat,
  ImportJobRecord,
  RestoreRecord,
  ValidatedImportRow,
} from "@/types/data-ops"

export interface ExecuteImportInput {
  companyId: string
  companyCode: string
  entityType: ImportEntityType
  fileName: string
  fileFormat: ImportFileFormat
  mapping: Record<string, string>
  validatedRows: ValidatedImportRow[]
  includeDuplicates?: boolean
  rollbackOnFailure?: boolean
}

export interface ExportEntityDatasetInput {
  companyId: string
  companyName: string
  entity: ExportEntityType
  format: "CSV" | "XLSX" | "PDF"
  statusFilter?: string
  dateStart?: string
  dateEnd?: string
}

export interface DataOpsContextValue {
  importJobs: ImportJobRecord[]
  importErrors: ImportErrorRecord[]
  backupSchedules: BackupScheduleRecord[]
  backupRecords: BackupRecord[]
  backupVerifications: BackupVerificationRecord[]
  restoreRecords: RestoreRecord[]
  auditLogs: BackupAuditRecord[]
  validateImportRows: (
    companyId: string,
    entityType: ImportEntityType,
    rows: Array<Record<string, string>>,
    mapping: Record<string, string>
  ) => ValidatedImportRow[]
  executeImportJob: (input: ExecuteImportInput) => ImportJobRecord
  resolveImportError: (
    companyId: string,
    errorId: string,
    resolution: "Skipped" | "Merged" | "Imported"
  ) => void
  exportEntityDataset: (input: ExportEntityDatasetInput) => {
    fileName: string
    rowCount: number
  }
  createBackup: (params: {
    companyId: string | null
    companyName: string | null
    backupType: BackupType
    backupScope: BackupScope
    simulateFailure?: boolean
  }) => Promise<BackupRecord>
  verifyBackup: (backupId: string) => Promise<BackupVerificationRecord>
  executeSafeRestore: (params: {
    backupId: string
    targetCompanyId: string | null
    authorizationConfirmed: boolean
    notes: string
  }) => Promise<RestoreRecord>
  updateBackupSchedule: (
    scheduleId: string,
    patch: Partial<
      Pick<
        BackupScheduleRecord,
        "frequency" | "retentionDays" | "notifyOnFailure" | "isActive"
      >
    >
  ) => void
}

export const DataOpsContext = React.createContext<
  DataOpsContextValue | undefined
>(undefined)
DataOpsContext.displayName = "DataOpsContext"
