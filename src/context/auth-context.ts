import * as React from "react"
import type {
  AuthActionResult,
  AuthPermission,
  AuthRole,
  AuthUserProfile,
  LoginCredentials,
  ResetPasswordPayload,
  UserSession,
} from "@/types/auth"

export interface AuthContextValue {
  user: AuthUserProfile | null
  session: UserSession | null
  isAuthenticated: boolean
  isLoading: boolean
  isConfigured: boolean
  configError: string | null
  isPasswordRecovery: boolean
  rememberedEmail: string | null
  requestedPortal: AuthRole | null
  login: (credentials: LoginCredentials) => Promise<UserSession>
  logout: () => Promise<void>
  requestPasswordReset: (email: string) => Promise<AuthActionResult>
  resetPassword: (payload: ResetPasswordPayload) => Promise<AuthActionResult>
  clearPasswordRecovery: () => void
  hasRole: (roles: AuthRole | AuthRole[]) => boolean
  hasPermission: (permission: AuthPermission) => boolean
}

export const AuthContext = React.createContext<AuthContextValue | undefined>(
  undefined
)
AuthContext.displayName = "AuthContext"
