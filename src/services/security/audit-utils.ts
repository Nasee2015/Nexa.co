import type { AuthUserProfile } from "@/types/auth"
import type {
  AnomalyDetectionInput,
  AuditLogFilterOptions,
  AuditLogRecord,
  DetectedSecurityAnomaly,
  SecurityEventRecord,
} from "@/types/security"

const SENSITIVE_KEY_PATTERN =
  /(password|passcode|token|secret|api_key|apikey|service_role|authorization|cookie|private_key|session_key|otp|credential|refresh_token|access_token)/i

const SECRET_VALUE_PATTERN = /(sb_secret_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/

/**
 * Recursively redacts passwords, tokens, API keys, cookies, and secret keys
 * before persisting any payload into immutable audit or security event stores.
 */
export function redactSensitiveAuditPayload(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value
  }

  if (typeof value === "string") {
    return SECRET_VALUE_PATTERN.test(value) ? "[REDACTED]" : value
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveAuditPayload(item))
  }

  if (typeof value === "object") {
    const input = value as Record<string, unknown>
    const output: Record<string, unknown> = {}
    for (const [key, entryVal] of Object.entries(input)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        output[key] = "[REDACTED]"
      } else {
        output[key] = redactSensitiveAuditPayload(entryVal)
      }
    }
    return output
  }

  return value
}

export function sanitizeAuditRecordValues(
  values: Record<string, unknown> | null
): Record<string, unknown> | null {
  if (!values) return null
  return redactSensitiveAuditPayload(values) as Record<string, unknown>
}

/**
 * Evaluates whether a given user is permitted to view an audit record.
 * Super Admin sees platform & company records.
 * Company CEO / Administrator (with `settings:manage`) sees ONLY their active
 * company's non-platform records (`companyId === activeCompanyId`).
 * Lower-privileged users cannot inspect audit logs.
 */
export function isAuditRecordVisibleToUser(
  user: Pick<AuthUserProfile, "role" | "permissions"> | null | undefined,
  activeCompanyId: string,
  record: Pick<AuditLogRecord, "companyId">
): boolean {
  if (!user) return false

  if (user.role === "Super Admin") {
    return true
  }

  const canAuditCompany =
    user.role === "Administrator" ||
    user.permissions.includes("settings:manage")

  if (!canAuditCompany) {
    return false
  }

  return record.companyId !== null && record.companyId === activeCompanyId
}

/**
 * Evaluates whether a user may view a security anomaly alert.
 * Never exposes platform-wide or cross-company alerts to company admins.
 */
export function isSecurityEventVisibleToUser(
  user: Pick<AuthUserProfile, "role" | "permissions"> | null | undefined,
  activeCompanyId: string,
  event: Pick<SecurityEventRecord, "companyId">
): boolean {
  if (!user) return false
  if (user.role === "Super Admin") return true

  const canReviewCompany =
    user.role === "Administrator" ||
    user.permissions.includes("settings:manage")

  if (!canReviewCompany) return false
  return event.companyId !== null && event.companyId === activeCompanyId
}

export function filterAuditLogs(
  logs: AuditLogRecord[],
  filters: AuditLogFilterOptions
): AuditLogRecord[] {
  const query = filters.search?.trim().toLowerCase() ?? ""

  return logs.filter((entry) => {
    if (filters.companyId !== undefined && filters.companyId !== "all") {
      if (filters.companyId === "platform") {
        if (entry.companyId !== null) return false
      } else if (entry.companyId !== filters.companyId) {
        return false
      }
    }

    if (filters.module && filters.module !== "all" && entry.module !== filters.module) {
      return false
    }

    if (filters.action && filters.action !== "all" && entry.action !== filters.action) {
      return false
    }

    if (
      filters.userName &&
      filters.userName !== "all" &&
      entry.userName !== filters.userName
    ) {
      return false
    }

    if (filters.dateStart) {
      const entryDate = entry.createdAt.slice(0, 10)
      if (entryDate < filters.dateStart) return false
    }

    if (filters.dateEnd) {
      const entryDate = entry.createdAt.slice(0, 10)
      if (entryDate > filters.dateEnd) return false
    }

    if (query) {
      const haystack = [
        entry.action,
        entry.module,
        entry.recordType,
        entry.recordId ?? "",
        entry.userName,
        entry.userRole,
        entry.companyName ?? "Platform",
      ]
        .join(" ")
        .toLowerCase()
      if (!haystack.includes(query)) return false
    }

    return true
  })
}

export function detectSecurityAnomalies(
  input: AnomalyDetectionInput
): DetectedSecurityAnomaly[] {
  const anomalies: DetectedSecurityAnomaly[] = []

  for (const [email, count] of Object.entries(input.failedLoginsByEmail)) {
    if (count >= 3) {
      anomalies.push({
        companyId: null,
        eventType: "Repeated Failed Login",
        severity: count >= 5 ? "Critical" : "High",
        sourceModule: "auth",
        targetResource: email,
        attemptCount: count,
        summary: `${count} failed sign-in attempts recorded for ${email}.`,
      })
    }
  }

  for (const [userKey, count] of Object.entries(input.permissionDenialsByUser)) {
    if (count >= 3) {
      anomalies.push({
        companyId: null,
        eventType: "Repeated Permission Failure",
        severity: count >= 5 ? "High" : "Medium",
        sourceModule: "rbac",
        targetResource: userKey,
        attemptCount: count,
        summary: `${count} denied permission probes by ${userKey}.`,
      })
    }
  }

  for (const [companyId, count] of Object.entries(input.recentExportsCountByCompany)) {
    if (count >= 5) {
      anomalies.push({
        companyId,
        eventType: "Unusual Export Activity",
        severity: "High",
        sourceModule: "reports",
        targetResource: `company:${companyId}/exports`,
        attemptCount: count,
        summary: `${count} bulk dataset exports executed in rapid succession.`,
      })
    }
  }

  for (const [companyId, count] of Object.entries(input.failedBackupsCountByCompany)) {
    if (count >= 1) {
      anomalies.push({
        companyId: companyId === "platform" ? null : companyId,
        eventType: "Failed Backup Operation",
        severity: count >= 2 ? "Critical" : "High",
        sourceModule: "backups",
        targetResource: `backup:${companyId}`,
        attemptCount: count,
        summary: `${count} backup job failure(s) require storage/verification review.`,
      })
    }
  }

  for (const [companyId, count] of Object.entries(input.failedOAuthCountByCompany)) {
    if (count >= 2) {
      anomalies.push({
        companyId,
        eventType: "Repeated Integration Failure",
        severity: "Medium",
        sourceModule: "documents",
        targetResource: `google-drive:${companyId}`,
        attemptCount: count,
        summary: `${count} consecutive Google Drive OAuth/sync errors detected.`,
      })
    }
  }

  return anomalies
}
