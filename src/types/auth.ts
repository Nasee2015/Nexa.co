export type AuthRole =
  | "Super Admin"
  | "Administrator"
  | "Finance Manager"
  | "HR Manager"
  | "Viewer"

export type AuthPermission =
  | "dashboard:view"
  | "crm:view"
  | "employees:view"
  | "finance:view"
  | "settings:manage"

export interface AuthUserProfile {
  id: string
  name: string
  email: string
  role: AuthRole
  initials: string
  permissions: AuthPermission[]
  avatarUrl?: string
}

export interface UserSession {
  /** Temporary mock session identifier (never a real JWT or secret) */
  sessionId: string
  /** Explicit flag indicating this session is from temporary mock auth */
  isMock: true
  issuedAt: string
  expiresAt: string
  rememberMe: boolean
  user: AuthUserProfile
}

export interface LoginCredentials {
  email: string
  password: string
  rememberMe?: boolean
  /** Optional demo role selector for UI permission testing only */
  demoRole?: AuthRole
}

export interface ResetPasswordPayload {
  newPassword: string
  confirmPassword: string
  token?: string
}

export interface AuthActionResult {
  success: boolean
  message: string
}
