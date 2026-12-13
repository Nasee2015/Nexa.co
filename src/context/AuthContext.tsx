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
  const [isPasswordRecovery, setIsPasswordRecovery] = React.useState(false)
  const [requestedPortal, setRequestedPortal] = React.useState<AuthRole | null>(
    null
  )
  const [rememberedEmail, setRememberedEmail] = React.useState<string | null>(
    () => authService.getRememberedEmail()
  )

  const isConfigured = authService.isConfigured()
  const configError = authService.getConfigError()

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

    const unsubscribe = authService.onAuthStateChange((event, nextSession) => {
      if (!isMounted) return

      setSession(nextSession)
      if (event === "PASSWORD_RECOVERY") {
        setIsPasswordRecovery(true)
      } else if (event === "SIGNED_OUT") {
        setIsPasswordRecovery(false)
      }
      setIsLoading(false)
    })

    return () => {
      isMounted = false
      unsubscribe()
    }
  }, [])

  const login = React.useCallback(async (credentials: LoginCredentials) => {
    const newSession = await authService.login(credentials)
    setRequestedPortal(credentials.expectedRole ?? null)
    setSession(newSession)
    setIsPasswordRecovery(false)
    setRememberedEmail(authService.getRememberedEmail())
    return newSession
  }, [])

  const logout = React.useCallback(async () => {
    await authService.logout()
    setRequestedPortal(null)
    setSession(null)
    setIsPasswordRecovery(false)
  }, [])

  const requestPasswordReset = React.useCallback(
    async (email: string): Promise<AuthActionResult> => {
      return authService.requestPasswordReset(email)
    },
    []
  )

  const resetPassword = React.useCallback(
    async (payload: ResetPasswordPayload): Promise<AuthActionResult> => {
      const result = await authService.resetPassword(payload)
      if (result.success) {
        setIsPasswordRecovery(false)
      }
      return result
    },
    []
  )

  const clearPasswordRecovery = React.useCallback(() => {
    setIsPasswordRecovery(false)
  }, [])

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
      isConfigured,
      configError,
      isPasswordRecovery,
      rememberedEmail,
      requestedPortal,
      login,
      logout,
      requestPasswordReset,
      resetPassword,
      clearPasswordRecovery,
      hasRole,
      hasPermission,
    }),
    [
      session,
      isLoading,
      isConfigured,
      configError,
      isPasswordRecovery,
      rememberedEmail,
      requestedPortal,
      login,
      logout,
      requestPasswordReset,
      resetPassword,
      clearPasswordRecovery,
      hasRole,
      hasPermission,
    ]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
