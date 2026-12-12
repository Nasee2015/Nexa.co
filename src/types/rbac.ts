export type PermissionAction =
  | "View"
  | "Create"
  | "Edit"
  | "Delete"
  | "Approve"
  | "Assign"
  | "Export"
  | "Manage"

export type PermissionScope =
  | "Own"
  | "Assigned"
  | "Team"
  | "Department"
  | "Entire Company"

export type PermissionEffect = "Allow" | "Deny"

export interface RoleDefinition {
  id: string
  companyId: string | null
  name: string
  description: string
  isSystemRole: boolean
}

export interface PermissionDefinition {
  id: string
  moduleKey: string
  featureKey: string
  action: PermissionAction
  description: string
}

export interface ScopedRolePermission {
  moduleKey: string
  featureKey: string
  action: PermissionAction
  scope: PermissionScope
}

export interface UserPermissionOverride {
  moduleKey: string
  featureKey: string
  action: PermissionAction
  effect: PermissionEffect
  scope?: PermissionScope
}

export interface RecordAuthorizationContext {
  ownerId?: string | null
  assigneeId?: string | null
  teamId?: string | null
  departmentId?: string | null
  actorTeamId?: string | null
  actorDepartmentId?: string | null
  forbidSelfApproval?: boolean
}

export interface PermissionEvaluationInput {
  isAuthenticated: boolean
  userId: string | null
  isPlatformAdmin?: boolean
  company: {
    id: string
    status: "active" | "inactive" | "suspended"
  } | null
  membership: {
    id: string
    companyId: string
    userId: string
    roleId: string | null
    roleCompanyId: string | null
    status: "active" | "inactive" | "invited" | "suspended"
  } | null
  enabledModules: string[]
  rolePermissions: ScopedRolePermission[]
  userOverrides: UserPermissionOverride[]
  target: {
    moduleKey: string
    featureKey: string
    action: PermissionAction
  }
  record?: RecordAuthorizationContext
}

export type PermissionDeniedReason =
  | "unauthenticated"
  | "missing_company"
  | "inactive_or_missing_membership"
  | "company_inactive"
  | "module_disabled"
  | "cross_company_role_mismatch"
  | "explicit_deny"
  | "permission_not_granted"
  | "self_approval_forbidden"
  | "scope_denied"

export interface PermissionEvaluationResult {
  allowed: boolean
  effectiveScope: PermissionScope | null
  deniedReason: PermissionDeniedReason | null
  source: "platform_admin" | "role" | "user_allow" | "denied"
}
