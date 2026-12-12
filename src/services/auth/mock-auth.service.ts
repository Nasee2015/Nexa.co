import type {
  AuthActionResult,
  AuthPermission,
  AuthRole,
  AuthStateChangeCallback,
  LoginCredentials,
  ResetPasswordPayload,
  UserSession,
} from "@/types/auth"
import type { IAuthService } from "./auth.service"

const MOCK_SESSION_KEY = "business_erp_mock_session"
const MOCK_REMEMBERED_EMAIL_KEY = "business_erp_remembered_email"

const ROLE_PERMISSIONS: Record<AuthRole, AuthPermission[]> = {
  "Super Admin": [
    "dashboard:view",
    "crm:view",
    "employees:view",
    "finance:view",
    "settings:manage",
  ],
  Administrator: [
    "dashboard:view",
    "crm:view",
    "employees:view",
    "finance:view",
    "settings:manage",
  ],
  "Finance Manager": [
    "dashboard:view",
    "employees:view",
    "finance:view",
  ],
  "HR Manager": [
    "dashboard:view",
    "employees:view",
  ],
  Viewer: [
    "dashboard:view",
    "crm:view",
    "employees:view",
  ],
}

function deriveNameFromEmail(email: string): { name: string; initials: string } {
  const localPart = email.split("@")[0] ?? "User"
  const words = localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())

  const name = words.length > 0 ? words.join(" ") : "ERP User"
  const initials = words
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "EU"

  return { name, initials }
}

/**
 * TEMPORARY MOCK AUTHENTICATION SERVICE (UI TESTING ONLY)
 *
 * Security notes:
 * - Never stores plain-text passwords in localStorage or sessionStorage.
 * - Never hardcodes real credentials or API secrets.
 * - Client-side session checks are for UI flow testing only; real authorization
 *   will be enforced server-side via Supabase Auth & PostgreSQL RLS.
 */
export class MockAuthService implements IAuthService {
  readonly providerName = "mock-ui-auth"
  readonly isMock = true

  isConfigured(): boolean {
    return true
  }

  getConfigError(): string | null {
    return null
  }

  onAuthStateChange(_callback: AuthStateChangeCallback): () => void {
    return () => {}
  }

  async getSession(): Promise<UserSession | null> {
    const rawSession =
      window.sessionStorage.getItem(MOCK_SESSION_KEY) ??
      window.localStorage.getItem(MOCK_SESSION_KEY)

    if (!rawSession) return null

    try {
      const parsed = JSON.parse(rawSession) as UserSession
      if (!parsed?.isMock || !parsed?.user?.email) {
        await this.logout()
        return null
      }
      if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
        await this.logout()
        return null
      }
      return parsed
    } catch {
      await this.logout()
      return null
    }
  }

  getRememberedEmail(): string | null {
    try {
      return window.localStorage.getItem(MOCK_REMEMBERED_EMAIL_KEY)
    } catch {
      return null
    }
  }

  async login(credentials: LoginCredentials): Promise<UserSession> {
    await new Promise((resolve) => setTimeout(resolve, 450))

    const email = credentials.email.trim().toLowerCase()
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Please enter a valid email address.")
    }

    if (!credentials.password || credentials.password.length < 6) {
      throw new Error("Password must be at least 6 characters.")
    }

    const role: AuthRole = "Super Admin"
    const { name, initials } = deriveNameFromEmail(email)
    const now = Date.now()
    const rememberMe = Boolean(credentials.rememberMe)
    const ttlMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 8 * 60 * 60 * 1000

    // Note: password is NEVER included in the stored session object.
    const session: UserSession = {
      sessionId: `mock-sess-${now}`,
      provider: "mock",
      isMock: true,
      issuedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + ttlMs).toISOString(),
      rememberMe,
      user: {
        id: `mock-usr-${now}`,
        name,
        email,
        role,
        initials,
        permissions: ROLE_PERMISSIONS[role],
      },
    }

    window.sessionStorage.removeItem(MOCK_SESSION_KEY)
    window.localStorage.removeItem(MOCK_SESSION_KEY)

    const targetStorage = rememberMe ? window.localStorage : window.sessionStorage
    targetStorage.setItem(MOCK_SESSION_KEY, JSON.stringify(session))

    if (rememberMe) {
      window.localStorage.setItem(MOCK_REMEMBERED_EMAIL_KEY, email)
    } else {
      window.localStorage.removeItem(MOCK_REMEMBERED_EMAIL_KEY)
    }

    return session
  }

  async logout(): Promise<void> {
    window.sessionStorage.removeItem(MOCK_SESSION_KEY)
    window.localStorage.removeItem(MOCK_SESSION_KEY)
  }

  async requestPasswordReset(email: string): Promise<AuthActionResult> {
    await new Promise((resolve) => setTimeout(resolve, 400))

    const normalized = email.trim().toLowerCase()
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return {
        success: false,
        message: "Please enter a valid registered email address.",
      }
    }

    return {
      success: true,
      message: `UI Demo: If ${normalized} exists in the system, reset instructions would be dispatched. No real email is sent in mock mode.`,
    }
  }

  async resetPassword(payload: ResetPasswordPayload): Promise<AuthActionResult> {
    await new Promise((resolve) => setTimeout(resolve, 400))

    if (!payload.newPassword || payload.newPassword.length < 8) {
      return {
        success: false,
        message: "New password must be at least 8 characters.",
      }
    }

    if (payload.newPassword !== payload.confirmPassword) {
      return {
        success: false,
        message: "Passwords do not match.",
      }
    }

    return {
      success: true,
      message:
        "UI Demo: Password validation succeeded. Real password updates will connect to Supabase Auth in a future phase.",
    }
  }
}

export const mockAuthService = new MockAuthService()
