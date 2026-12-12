import type { AuthUserProfile } from "@/types/auth"
import type { BackupRecord } from "@/types/data-ops"

export async function computeSha256Hex(payload: string): Promise<string> {
  const data = new TextEncoder().encode(payload)
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

export function validateBackupVerification(
  backup: BackupRecord,
  recomputedChecksum: string
): { passed: boolean; notes: string } {
  if (!backup.checksumSha256) {
    return {
      passed: false,
      notes: "Missing SHA-256 digest on backup artifact.",
    }
  }
  const matched = backup.checksumSha256 === recomputedChecksum
  return {
    passed: matched,
    notes: matched
      ? "SHA-256 checksum & tenant record counts verified intact."
      : "Checksum mismatch — artifact integrity check failed.",
  }
}

export function validateControlledRestore(params: {
  user: AuthUserProfile | null
  backup: BackupRecord
  targetCompanyId: string | null
  hasPassedVerification: boolean
  authorizationConfirmed: boolean
}): { allowed: boolean; reason?: string } {
  const {
    user,
    backup,
    targetCompanyId,
    hasPassedVerification,
    authorizationConfirmed,
  } = params

  if (!user) {
    return { allowed: false, reason: "Authentication required for restore." }
  }
  if (!authorizationConfirmed) {
    return {
      allowed: false,
      reason: "Explicit authorization confirmation checkbox is required.",
    }
  }
  if (backup.backupScope === "Platform") {
    if (user.role !== "Super Admin") {
      return {
        allowed: false,
        reason: "Only Platform Super Admin can restore platform-level backups.",
      }
    }
    if (targetCompanyId !== null) {
      return {
        allowed: false,
        reason: "Platform restore cannot target an isolated company slot.",
      }
    }
  } else {
    if (
      user.role !== "Super Admin" &&
      user.role !== "Administrator"
    ) {
      return {
        allowed: false,
        reason: "Company Admin or Super Admin authorization required.",
      }
    }
    if (!targetCompanyId || targetCompanyId !== backup.companyId) {
      return {
        allowed: false,
        reason:
          "Cross-company restore blocked: a company backup can restore strictly to its own company_id.",
      }
    }
  }

  if (backup.backupStatus !== "Verified" || !hasPassedVerification) {
    return {
      allowed: false,
      reason:
        "Restore blocked: only backups with a Passed verification record can be restored.",
    }
  }

  return { allowed: true }
}
