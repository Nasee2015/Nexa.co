import type {
  DriveFolderRecord,
  FileAccessPermissionRecord,
  FileActivityLogRecord,
  FileRecord,
  GoogleDriveConnectionRecord,
} from "@/types/documents"

export const initialDriveConnections: GoogleDriveConnectionRecord[] = []
export const initialDriveFolders: DriveFolderRecord[] = []
export const initialFileRecords: FileRecord[] = []
export const initialFileAccessPermissions: FileAccessPermissionRecord[] = []
export const initialFileActivityLogs: FileActivityLogRecord[] = []
