import { supabase } from "@/lib/supabase"
import type {
  PermissionAction,
  PermissionEvaluationInput,
  PermissionEvaluationResult,
  PermissionScope,
  RecordAuthorizationContext,
} from "@/types/rbac"

function matchesTarget(
  entry: { moduleKey: string; featureKey: string; action: PermissionAction },
  target: PermissionEvaluationInput["target"]
): boolean {
  return (
    entry.moduleKey === target.moduleKey &&
    entry.featureKey === target.featureKey &&
    entry.action === target.action
  )
}

function evaluateRecordScope(
  userId: string,
  action: PermissionAction,
  scope: PermissionScope,
  record: RecordAuthorizationContext,
  isPlatformAdmin: boolean
): { allowed: boolean; reason: "self_approval_forbidden" | "scope_denied" | null } {
  if (
    record.forbidSelfApproval &&
    action === "Approve" &&
    !isPlatformAdmin &&
    record.ownerId &&
    record.ownerId === userId
  ) {
    return { allowed: false, reason: "self_approval_forbidden" }
  }

  switch (scope) {
    case "Entire Company":
      return { allowed: true, reason: null }
    case "Department":
      return record.actorDepartmentId &&
        record.departmentId === record.actorDepartmentId
        ? { allowed: true, reason: null }
        : { allowed: false, reason: "scope_denied" }
    case "Team":
      return record.actorTeamId && record.teamId === record.actorTeamId
        ? { allowed: true, reason: null }
        : { allowed: false, reason: "scope_denied" }
    case "Assigned":
      return record.assigneeId === userId || record.ownerId === userId
        ? { allowed: true, reason: null }
        : { allowed: false, reason: "scope_denied" }
    case "Own":
      return record.ownerId === userId
        ? { allowed: true, reason: null }
        : { allowed: false, reason: "scope_denied" }
    default:
      return { allowed: false, reason: "scope_denied" }
  }
}

/**
 * Centralized 8-Step Permission Evaluation Engine.
 *
 * Evaluation order:
 *  1. Authentication
 *  2. Active company membership
 *  3. Company status
 *  4. Module enabled
 *  5. Role permission
 *  6. Individual permission override (Explicit Deny overrides Allow)
 *  7. Data scope
 *  8. Record-level authorization
 *
 * IMPORTANT: Frontend evaluation is for UI visibility/UX only.
 * Authoritative security is enforced in PostgreSQL via RLS and `evaluate_permission`.
 */
export function evaluatePermission(
  input: PermissionEvaluationInput
): PermissionEvaluationResult {
  // 1. Authentication
  if (!input.isAuthenticated || !input.userId) {
    return {
      allowed: false,
      effectiveScope: null,
      deniedReason: "unauthenticated",
      source: "denied",
    }
  }

  if (!input.company) {
    return {
      allowed: false,
      effectiveScope: null,
      deniedReason: "missing_company",
      source: "denied",
    }
  }

  // Platform Admin (separated via platform_admins)
  if (input.isPlatformAdmin) {
    if (input.record) {
      const recCheck = evaluateRecordScope(
        input.userId,
        input.target.action,
        "Entire Company",
        input.record,
        true
      )
      if (!recCheck.allowed) {
        return {
          allowed: false,
          effectiveScope: null,
          deniedReason: recCheck.reason,
          source: "denied",
        }
      }
    }
    return {
      allowed: true,
      effectiveScope: "Entire Company",
      deniedReason: null,
      source: "platform_admin",
    }
  }

  // 2. Active company membership
  if (
    !input.membership ||
    input.membership.userId !== input.userId ||
    input.membership.companyId !== input.company.id ||
    input.membership.status !== "active"
  ) {
    return {
      allowed: false,
      effectiveScope: null,
      deniedReason: "inactive_or_missing_membership",
      source: "denied",
    }
  }

  // 3. Company status
  if (input.company.status !== "active") {
    return {
      allowed: false,
      effectiveScope: null,
      deniedReason: "company_inactive",
      source: "denied",
    }
  }

  // 4. Module enabled
  if (!input.enabledModules.includes(input.target.moduleKey)) {
    return {
      allowed: false,
      effectiveScope: null,
      deniedReason: "module_disabled",
      source: "denied",
    }
  }

  // Validate role company binding if a custom role is attached
  if (
    input.membership.roleId &&
    input.membership.roleCompanyId !== null &&
    input.membership.roleCompanyId !== input.company.id
  ) {
    return {
      allowed: false,
      effectiveScope: null,
      deniedReason: "cross_company_role_mismatch",
      source: "denied",
    }
  }

  // 5. Role permission
  const matchedRolePerm = input.membership.roleId
    ? input.rolePermissions.find((rp) => matchesTarget(rp, input.target))
    : undefined

  // 6. Individual permission override (Explicit Deny ALWAYS overrides Role Allow)
  const matchedOverride = input.userOverrides.find((up) =>
    matchesTarget(up, input.target)
  )

  if (matchedOverride?.effect === "Deny") {
    return {
      allowed: false,
      effectiveScope: null,
      deniedReason: "explicit_deny",
      source: "denied",
    }
  }

  // 7. Data scope resolution
  let effectiveScope: PermissionScope | null = null
  let source: PermissionEvaluationResult["source"] = "denied"

  if (matchedOverride?.effect === "Allow") {
    effectiveScope = matchedOverride.scope ?? matchedRolePerm?.scope ?? "Own"
    source = "user_allow"
  } else if (matchedRolePerm) {
    effectiveScope = matchedRolePerm.scope
    source = "role"
  }

  if (!effectiveScope) {
    return {
      allowed: false,
      effectiveScope: null,
      deniedReason: "permission_not_granted",
      source: "denied",
    }
  }

  // 8. Record-level authorization
  if (input.record) {
    const recCheck = evaluateRecordScope(
      input.userId,
      input.target.action,
      effectiveScope,
      input.record,
      false
    )
    if (!recCheck.allowed) {
      return {
        allowed: false,
        effectiveScope: null,
        deniedReason: recCheck.reason,
        source: "denied",
      }
    }
  }

  return {
    allowed: true,
    effectiveScope,
    deniedReason: null,
    source,
  }
}

interface DbEvaluatePermissionRow {
  allowed: boolean
  effective_scope: PermissionScope | null
  denied_reason: string | null
}

/**
 * Authoritative server-side permission evaluation via Supabase RPC (`public.evaluate_permission`).
 */
export async function evaluatePermissionViaDatabase(
  companyId: string,
  moduleKey: string,
  featureKey: string,
  action: PermissionAction
): Promise<PermissionEvaluationResult> {
  if (!supabase) {
    return {
      allowed: false,
      effectiveScope: null,
      deniedReason: "unauthenticated",
      source: "denied",
    }
  }

  const { data, error } = await supabase.rpc("evaluate_permission", {
    target_company_id: companyId,
    target_module_key: moduleKey,
    target_feature_key: featureKey,
    target_action: action,
  })

  if (error || !Array.isArray(data) || data.length === 0) {
    return {
      allowed: false,
      effectiveScope: null,
      deniedReason: "permission_not_granted",
      source: "denied",
    }
  }

  const row = data[0] as DbEvaluatePermissionRow
  return {
    allowed: Boolean(row.allowed),
    effectiveScope: row.effective_scope,
    deniedReason:
      (row.denied_reason as PermissionEvaluationResult["deniedReason"]) ?? null,
    source: row.allowed ? "role" : "denied",
  }
}
