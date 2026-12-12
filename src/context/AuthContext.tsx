import * as React from "react"
import { authService } from "@/services/auth"
import type {
  AuthActionResult,
  AuthPermission,
  AuthRole,
  LoginCredentials,
  ResetPasswordPayload,
  UserSession,
} from "@/types/auth"
import { AuthContext, type AuthContextValue } from "./auth-context"

export interface AuthProviderProps {
  children: React.ReactNode
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [session, setSession] = React.useState<UserSession | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [rememberedEmail, setRememberedEmail] = React.useState<string | null>(
    () => authService.getRememberedEmail()
  )

  React.useEffect(() => {
    let isMounted = true
    const initSession = async () => {
      try {
        const existing = await authService.getSession()
        if (isMounted) {
          setSession(existing)
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }
    void initSession()
    return () => {
      isMounted = false
    }
  }, [])

  const login = React.useCallback(async (credentials: LoginCredentials) => {
    const newSession = await authService.login(credentials)
    setSession(newSession)
    setRememberedEmail(authService.getRememberedEmail())
    return newSession
  }, [])

  const logout = React.useCallback(async () => {
    await authService.logout()
    setSession(null)
  }, [])

  const requestPasswordReset = React.useCallback(
    async (email: string): Promise<AuthActionResult> => {
      return authService.requestPasswordReset(email)
    },
    []
  )

  const resetPassword = React.useCallback(
    async (payload: ResetPasswordPayload): Promise<AuthActionResult> => {
      return authService.resetPassword(payload)
    },
    []
  )

  const hasRole = React.useCallback(
    (roles: AuthRole | AuthRole[]) => {
      if (!session?.user) return false
      const allowed = Array.isArray(roles) ? roles : [roles]
      return allowed.includes(session.user.role)
    },
    [session]
  )

  const hasPermission = React.useCallback(
    (permission: AuthPermission) => {
      if (!session?.user) return false
      return session.user.permissions.includes(permission)
    },
    [session]
  )

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      isAuthenticated: Boolean(session),
      isLoading,
      isMockAuth: authService.isMock,
      rememberedEmail,
      login,
      logout,
      requestPasswordReset,
      resetPassword,
      hasRole,
      hasPermission,
    }),
    [
      session,
      isLoading,
      rememberedEmail,
      login,
      logout,
      requestPasswordReset,
      resetPassword,
      hasRole,
      hasPermission,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
