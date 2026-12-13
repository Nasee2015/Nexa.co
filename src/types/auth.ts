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
  isPlatformAdmin?: boolean
  avatarUrl?: string
}

export interface UserSession {
  sessionId: string
  provider: "supabase" | "mock"
  isMock: boolean
  issuedAt: string
  expiresAt: string
  rememberMe: boolean
  user: AuthUserProfile
}

export interface LoginCredentials {
  email: string
  password: string
  rememberMe?: boolean
  expectedRole?: AuthRole
}

export interface ResetPasswordPayload {
  newPassword: string
  confirmPassword: string
}

export interface AuthActionResult {
  success: boolean
  message: string
}

export type AuthChangeEventType =
  | "INITIAL_SESSION"
  | "SIGNED_IN"
  | "SIGNED_OUT"
  | "TOKEN_REFRESHED"
  | "USER_UPDATED"
  | "PASSWORD_RECOVERY"

export type AuthStateChangeCallback = (
  event: AuthChangeEventType,
  session: UserSession | null
) => void
