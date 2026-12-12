export type AuditModuleKey =
  | "user_management"
  | "crm"
  | "projects"
  | "tasks"
  | "hr"
  | "payroll"
  | "finance"
  | "reports"
  | "documents"
  | "automation"
  | "platform"
  | "security"

export type LoginEventStatus =
  | "Login Success"
  | "Failed Login"
  | "Logout"
  | "Session Revoked"
  | "Password Reset Requested"
  | "Password Updated"

export type SecurityEventType =
  | "Repeated Failed Login"
  | "Unauthorized Access Attempt"
  | "Cross-Company Access Attempt"
  | "Repeated Permission Failure"
  | "Unusual Export Activity"
  | "Failed Backup Operation"
  | "Repeated Integration Failure"
  | "Session Access Revoked"

export type SecurityEventSeverity = "Low" | "Medium" | "High" | "Critical"

export type SecurityEventStatus =
  | "Open"
  | "Investigating"
  | "Resolved"
  | "Dismissed"

export interface AuditLogRecord {
  id: string
  companyId: string | null
  companyName: string | null
  userId: string | null
  userName: string
  userRole: string
  action: string
  module: AuditModuleKey
  recordType: string
  recordId: string | null
  oldValues: Record<string, unknown> | null
  newValues: Record<string, unknown> | null
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
  immutable: true
}

export interface LoginEventRecord {
  id: string
  companyId: string | null
  companyName: string | null
  userId: string | null
  userName: string
  email: string
  eventStatus: LoginEventStatus
  failureReason: string
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
}

export interface SecurityEventRecord {
  id: string
  companyId: string | null
  companyName: string | null
  userId: string | null
  userName: string
  eventType: SecurityEventType
  severity: SecurityEventSeverity
  sourceModule: string
  targetResource: string
  attemptCount: number
  details: Record<string, unknown>
  status: SecurityEventStatus
  resolvedBy: string | null
  resolvedAt: string | null
  resolutionNotes: string
  createdAt: string
}

export interface AuditLogFilterOptions {
  companyId?: string | null
  search?: string
  module?: string
  action?: string
  userName?: string
  dateStart?: string
  dateEnd?: string
}

export interface AnomalyDetectionInput {
  failedLoginsByEmail: Record<string, number>
  permissionDenialsByUser: Record<string, number>
  recentExportsCountByCompany: Record<string, number>
  failedBackupsCountByCompany: Record<string, number>
  failedOAuthCountByCompany: Record<string, number>
}

export interface DetectedSecurityAnomaly {
  companyId: string | null
  eventType: SecurityEventType
  severity: SecurityEventSeverity
  sourceModule: string
  targetResource: string
  attemptCount: number
  summary: string
}
