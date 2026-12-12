import type {
  AuthActionResult,
  LoginCredentials,
  ResetPasswordPayload,
  UserSession,
} from "@/types/auth"

/**
 * Provider-agnostic Authentication Service Contract.
 *
 * Step 15.5 uses MockAuthService for UI testing.
 * In the Supabase integration phase, implement this interface with
 * `supabase.auth` without modifying UI components or AuthContext consumers.
 */
export interface IAuthService {
  readonly providerName: string
  readonly isMock: boolean

  getSession(): Promise<UserSession | null>
  getRememberedEmail(): string | null
  login(credentials: LoginCredentials): Promise<UserSession>
  logout(): Promise<void>
  requestPasswordReset(email: string): Promise<AuthActionResult>
  resetPassword(payload: ResetPasswordPayload): Promise<AuthActionResult>
}
