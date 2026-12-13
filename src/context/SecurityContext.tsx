import * as React from "react"
import {
  initialAuditLogs,
  initialLoginEvents,
  initialSecurityEvents,
} from "@/config/security-demo"
import {
  SecurityContext,
  type RaiseSecurityEventInput,
  type RecordAuditInput,
  type RecordLoginEventInput,
  type SecurityContextValue,
} from "@/context/security-context"
import { useAuth } from "@/hooks/use-auth"
import { useCompanies } from "@/hooks/use-companies"
import { useDataOps } from "@/hooks/use-data-ops"
import { useModules } from "@/hooks/use-modules"
import { sanitizeAuditRecordValues } from "@/services/security"
import type {
  AuditLogRecord,
  LoginEventRecord,
  SecurityEventRecord,
  SecurityEventStatus,
} from "@/types/security"

function createSecurityId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export const SecurityProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { session } = useAuth()
  const { companies } = useCompanies()
  const { auditLogs: moduleAudits } = useModules()
  const { auditLogs: backupAudits } = useDataOps()

  const getCompanyName = React.useCallback(
    (companyId: string | null): string => {
      if (!companyId) return "Platform"
      return (
        companies.find((company) => company.id === companyId)?.name ?? companyId
      )
    },
    [companies]
  )

  const [manualAuditLogs, setManualAuditLogs] =
    React.useState<AuditLogRecord[]>(initialAuditLogs)
  const [loginEvents, setLoginEvents] =
    React.useState<LoginEventRecord[]>(initialLoginEvents)
  const [securityEvents, setSecurityEvents] =
    React.useState<SecurityEventRecord[]>(initialSecurityEvents)

  // Merge immutable manual/DB audit events with live Module & Backup/Restore audit streams
  const auditLogs = React.useMemo<AuditLogRecord[]>(() => {
    const bridgedModuleAudits: AuditLogRecord[] = moduleAudits.map((entry) => ({
      id: `mod-${entry.id}`,
      companyId: entry.companyId,
      companyName: getCompanyName(entry.companyId),
      userId: null,
      userName: entry.actorName,
      userRole: "Authorized Admin",
      action: entry.action.replace(/_/g, " "),
      module: "platform",
      recordType: entry.featureKey ? "company_module_features" : "company_modules",
      recordId: entry.featureKey ?? entry.moduleKey ?? null,
      oldValues: null,
      newValues: sanitizeAuditRecordValues({
        moduleKey: entry.moduleKey ?? null,
        featureKey: entry.featureKey ?? null,
        summary: entry.summary,
      }),
      ipAddress: "app-session",
      userAgent: "Business ERP UI",
      createdAt: entry.createdAt,
      immutable: true,
    }))

    const bridgedBackupAudits: AuditLogRecord[] = backupAudits.map((entry) => ({
      id: `bak-${entry.id}`,
      companyId: entry.companyId,
      companyName: getCompanyName(entry.companyId),
      userId: null,
      userName: entry.actorName,
      userRole: entry.companyId ? "Company Admin" : "Super Admin",
      action: entry.action.replace(/_/g, " "),
      module: "platform",
      recordType: "backup_restore",
      recordId: entry.id,
      oldValues: null,
      newValues: sanitizeAuditRecordValues({ summary: entry.summary }),
      ipAddress: "app-session",
      userAgent: "Business ERP UI",
      createdAt: entry.createdAt,
      immutable: true,
    }))

    return [...manualAuditLogs, ...bridgedModuleAudits, ...bridgedBackupAudits].sort(
      (a, b) => b.createdAt.localeCompare(a.createdAt)
    )
  }, [backupAudits, getCompanyName, manualAuditLogs, moduleAudits])

  // Append-only audit log writer: sanitizes secrets before storing and freezes record values
  const recordAuditEvent = React.useCallback(
    (input: RecordAuditInput): AuditLogRecord => {
      const entry: AuditLogRecord = Object.freeze({
        id: createSecurityId("aud"),
        companyId: input.companyId,
        companyName: input.companyName ?? getCompanyName(input.companyId),
        userId: session?.user.id ?? null,
        userName: session?.user.name ?? "System Actor",
        userRole: session?.user.role ?? "Viewer",
        action: input.action,
        module: input.module,
        recordType: input.recordType,
        recordId: input.recordId ?? null,
        oldValues: sanitizeAuditRecordValues(input.oldValues ?? null),
        newValues: sanitizeAuditRecordValues(input.newValues ?? null),
        ipAddress: "client-session",
        userAgent:
          typeof navigator !== "undefined" ? navigator.userAgent : "ERP Client",
        createdAt: new Date().toISOString(),
        immutable: true as const,
      })

      setManualAuditLogs((prev) => [entry, ...prev])
      return entry
    },
    [getCompanyName, session]
  )

  const recordLoginEvent = React.useCallback(
    (input: RecordLoginEventInput): LoginEventRecord => {
      const nowIso = new Date().toISOString()
      const record: LoginEventRecord = Object.freeze({
        id: createSecurityId("lgn"),
        companyId: input.companyId ?? null,
        companyName:
          input.companyName ??
          (input.companyId ? getCompanyName(input.companyId) : "Platform"),
        userId: input.userId ?? session?.user.id ?? null,
        userName: input.userName ?? session?.user.name ?? input.email,
        email: input.email,
        eventStatus: input.eventStatus,
        failureReason: input.failureReason ?? "",
        ipAddress: "client-session",
        userAgent:
          typeof navigator !== "undefined" ? navigator.userAgent : "ERP Client",
        createdAt: nowIso,
      })

      setLoginEvents((prev) => [record, ...prev])

      if (input.eventStatus === "Failed Login") {
        const normalizedEmail = input.email.trim().toLowerCase()
        const priorFailures = loginEvents.filter(
          (evt) =>
            evt.eventStatus === "Failed Login" &&
            evt.email.trim().toLowerCase() === normalizedEmail
        ).length
        const totalFailures = priorFailures + 1
        if (totalFailures >= 3) {
          setSecurityEvents((prev) => [
            {
              id: createSecurityId("sec"),
              companyId: input.companyId ?? null,
              companyName: input.companyName ?? "Platform",
              userId: null,
              userName: "Unauthenticated Client",
              eventType: "Repeated Failed Login",
              severity: totalFailures >= 5 ? "Critical" : "High",
              sourceModule: "auth",
              targetResource: normalizedEmail,
              attemptCount: totalFailures,
              details: {
                reason: input.failureReason ?? "Invalid credentials",
                thresholdTriggered: 3,
              },
              status: "Open",
              resolvedBy: null,
              resolvedAt: null,
              resolutionNotes: "",
              createdAt: nowIso,
            },
            ...prev,
          ])
        }
      }

      return record
    },
    [getCompanyName, loginEvents, session]
  )

  const raiseSecurityEvent = React.useCallback(
    (input: RaiseSecurityEventInput): SecurityEventRecord => {
      const nowIso = new Date().toISOString()
      const sanitizedDetails =
        sanitizeAuditRecordValues(input.details ?? {}) ?? {}
      const eventRecord: SecurityEventRecord = {
        id: createSecurityId("sec"),
        companyId: input.companyId,
        companyName:
          input.companyName ??
          (input.companyId ? getCompanyName(input.companyId) : "Platform"),
        userId: session?.user.id ?? null,
        userName: session?.user.name ?? "System Monitor",
        eventType: input.eventType,
        severity: input.severity,
        sourceModule: input.sourceModule,
        targetResource: input.targetResource,
        attemptCount: Math.max(1, input.attemptCount ?? 1),
        details: sanitizedDetails,
        status: "Open",
        resolvedBy: null,
        resolvedAt: null,
        resolutionNotes: "",
        createdAt: nowIso,
      }

      setSecurityEvents((prev) => [eventRecord, ...prev])
      return eventRecord
    },
    [getCompanyName, session]
  )

  const triageSecurityEvent = React.useCallback(
    (
      eventId: string,
      status: SecurityEventStatus,
      resolutionNotes: string
    ) => {
      const actor = session?.user.name ?? "Security Admin"
      const nowIso = new Date().toISOString()

      setSecurityEvents((prev) =>
        prev.map((evt) => {
          if (evt.id !== eventId) return evt
          const isTerminal = status === "Resolved" || status === "Dismissed"
          return {
            ...evt,
            status,
            resolvedBy: isTerminal ? actor : null,
            resolvedAt: isTerminal ? nowIso : null,
            resolutionNotes,
          }
        })
      )
    },
    [session]
  )

  const value = React.useMemo<SecurityContextValue>(
    () => ({
      auditLogs,
      loginEvents,
      securityEvents,
      recordAuditEvent,
      recordLoginEvent,
      raiseSecurityEvent,
      triageSecurityEvent,
    }),
    [
      auditLogs,
      loginEvents,
      securityEvents,
      recordAuditEvent,
      recordLoginEvent,
      raiseSecurityEvent,
      triageSecurityEvent,
    ]
  )

  return (
    <SecurityContext.Provider value={value}>{children}</SecurityContext.Provider>
  )
}
