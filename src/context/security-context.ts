import * as React from "react"
import type {
  AuditLogRecord,
  AuditModuleKey,
  LoginEventRecord,
  LoginEventStatus,
  SecurityEventRecord,
  SecurityEventSeverity,
  SecurityEventStatus,
  SecurityEventType,
} from "@/types/security"

export interface RecordAuditInput {
  companyId: string | null
  companyName: string | null
  action: string
  module: AuditModuleKey
  recordType: string
  recordId?: string | null
  oldValues?: Record<string, unknown> | null
  newValues?: Record<string, unknown> | null
}

export interface RecordLoginEventInput {
  companyId?: string | null
  companyName?: string | null
  userId?: string | null
  userName?: string
  email: string
  eventStatus: LoginEventStatus
  failureReason?: string
}

export interface RaiseSecurityEventInput {
  companyId: string | null
  companyName: string | null
  eventType: SecurityEventType
  severity: SecurityEventSeverity
  sourceModule: string
  targetResource: string
  attemptCount?: number
  details?: Record<string, unknown>
}

export interface SecurityContextValue {
  auditLogs: AuditLogRecord[]
  loginEvents: LoginEventRecord[]
  securityEvents: SecurityEventRecord[]
  recordAuditEvent: (input: RecordAuditInput) => AuditLogRecord
  recordLoginEvent: (input: RecordLoginEventInput) => LoginEventRecord
  raiseSecurityEvent: (input: RaiseSecurityEventInput) => SecurityEventRecord
  triageSecurityEvent: (
    eventId: string,
    status: SecurityEventStatus,
    resolutionNotes: string
  ) => void
}

export const SecurityContext = React.createContext<
  SecurityContextValue | undefined
>(undefined)
SecurityContext.displayName = "SecurityContext"
