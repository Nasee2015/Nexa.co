import type {
  AuthActionResult,
  AuthStateChangeCallback,
  LoginCredentials,
  ResetPasswordPayload,
  UserSession,
} from "@/types/auth"

/**
 * Provider-agnostic Authentication Service Contract.
 */
export interface IAuthService {
  readonly providerName: string
  readonly isMock: boolean

  isConfigured(): boolean
  getConfigError(): string | null
  getSession(): Promise<UserSession | null>
  getRememberedEmail(): string | null
  onAuthStateChange(callback: AuthStateChangeCallback): () => void
  login(credentials: LoginCredentials): Promise<UserSession>
  logout(): Promise<void>
  requestPasswordReset(email: string): Promise<AuthActionResult>
  resetPassword(payload: ResetPasswordPayload): Promise<AuthActionResult>
}
