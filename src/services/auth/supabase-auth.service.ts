import type { AuthChangeEvent, Session, User } from "@supabase/supabase-js"
import { supabaseConfigStatus } from "@/config/env"
import { getSupabaseClient, supabase } from "@/lib/supabase"
import type {
  AuthActionResult,
  AuthChangeEventType,
  AuthPermission,
  AuthRole,
  AuthStateChangeCallback,
  AuthUserProfile,
  LoginCredentials,
  ResetPasswordPayload,
  UserSession,
} from "@/types/auth"
import type { IAuthService } from "./auth.service"

const REMEMBERED_EMAIL_KEY = "business_erp_remembered_email"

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
  "Finance Manager": ["dashboard:view", "employees:view", "finance:view"],
  "HR Manager": ["dashboard:view", "employees:view"],
  Viewer: ["dashboard:view", "crm:view", "employees:view"],
}

function deriveNameAndInitials(
  email: string,
  fullName?: unknown
): { name: string; initials: string } {
  if (typeof fullName === "string" && fullName.trim().length > 0) {
    const clean = fullName.trim()
    const initials =
      clean
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? "")
        .join("") || "EU"
    return { name: clean, initials }
  }

  const localPart = email.split("@")[0] ?? "User"
  const words = localPart
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())

  const name = words.length > 0 ? words.join(" ") : "ERP User"
  const initials =
    words
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "EU"

  return { name, initials }
}

export function resolveUserRole(user: User): AuthRole {
  // Only inspect server-controlled app_metadata for role assignment (never user_metadata)
  const appRole = user.app_metadata?.role
  if (typeof appRole === "string" && appRole in ROLE_PERMISSIONS) {
    return appRole as AuthRole
  }
  // Fail closed to least-privileged role when app_metadata.role is missing or unrecognized
  return "Viewer"
}

export function validateExpectedRole(
  actualRole: AuthRole,
  expectedRole?: AuthRole,
  isPlatformAdmin = false
): { valid: boolean; message?: string } {
  if (!expectedRole) {
    return { valid: true }
  }
  // Allow authenticated non-platform-admins selecting "Super Admin" to proceed
  // to /super-admin/dashboard where ProtectedRoute enforces /unauthorized cleanly
  if (expectedRole === "Super Admin") {
    return { valid: true }
  }
  if (actualRole !== expectedRole && !(isPlatformAdmin && actualRole === "Super Admin")) {
    return {
      valid: false,
      message: `Your account is assigned '${actualRole}', not '${expectedRole}'. Select your authorized role or 'Auto (Use Server Assigned Role)'.`,
    }
  }
  return { valid: true }
}

export async function verifyPlatformAdminStatus(userId: string): Promise<boolean> {
  if (!supabase || !userId) {
    return false
  }
  try {
    const { data, error } = await supabase
      .from("platform_admins")
      .select("id, status")
      .eq("user_id", userId)
      .eq("status", "active")
      .maybeSingle()

    if (error || !data) {
      return false
    }
    return data.status === "active"
  } catch {
    return false
  }
}

function mapSupabaseUser(
  user: User,
  isPlatformAdmin = false
): AuthUserProfile {
  const email = user.email ?? ""
  const appRole = resolveUserRole(user)
  const effectiveRole: AuthRole = isPlatformAdmin
    ? "Super Admin"
    : appRole === "Super Admin"
      ? "Viewer"
      : appRole
  const { name, initials } = deriveNameAndInitials(
    email,
    user.user_metadata?.full_name
  )

  return {
    id: user.id,
    name,
    email,
    role: effectiveRole,
    initials,
    permissions: ROLE_PERMISSIONS[effectiveRole],
    isPlatformAdmin,
    avatarUrl:
      typeof user.user_metadata?.avatar_url === "string"
        ? user.user_metadata.avatar_url
        : undefined,
  }
}

function mapSupabaseSession(
  session: Session,
  isPlatformAdmin = false
): UserSession {
  const expiresAtMs = session.expires_at
    ? session.expires_at * 1000
    : Date.now() + 60 * 60 * 1000

  return {
    sessionId: session.user.id,
    provider: "supabase",
    isMock: false,
    issuedAt: new Date().toISOString(),
    expiresAt: new Date(expiresAtMs).toISOString(),
    rememberMe: true,
    user: mapSupabaseUser(session.user, isPlatformAdmin),
  }
}

async function hydrateSessionWithPlatformAdmin(
  session: Session
): Promise<UserSession> {
  const isPlatformAdmin = await verifyPlatformAdminStatus(session.user.id)
  return mapSupabaseSession(session, isPlatformAdmin)
}

function mapAuthEvent(event: AuthChangeEvent): AuthChangeEventType {
  switch (event) {
    case "INITIAL_SESSION":
      return "INITIAL_SESSION"
    case "SIGNED_IN":
      return "SIGNED_IN"
    case "SIGNED_OUT":
      return "SIGNED_OUT"
    case "TOKEN_REFRESHED":
      return "TOKEN_REFRESHED"
    case "USER_UPDATED":
      return "USER_UPDATED"
    case "PASSWORD_RECOVERY":
      return "PASSWORD_RECOVERY"
    default:
      return "SIGNED_IN"
  }
}

function sanitizeAuthError(err: unknown, fallback: string): string {
  if (!err || typeof err !== "object") {
    return fallback
  }

  const message =
    "message" in err && typeof err.message === "string"
      ? err.message.toLowerCase()
      : ""

  if (message.includes("invalid login credentials")) {
    return "Invalid email or password. Please verify your credentials and try again."
  }
  if (message.includes("email not confirmed")) {
    return "Your email address has not been confirmed yet. Please check your inbox."
  }
  if (
    message.includes("too many requests") ||
    message.includes("rate limit")
  ) {
    return "Too many attempts. Please wait a moment and try again."
  }
  if (
    message.includes("failed to fetch") ||
    message.includes("network") ||
    message.includes("fetch")
  ) {
    return "Unable to reach the authentication service. Please check your network connection."
  }
  if (
    message.includes("session") &&
    (message.includes("expired") || message.includes("missing"))
  ) {
    return "Your session has expired. Please sign in again."
  }
  if (message.includes("same password")) {
    return "Your new password must be different from your previous password."
  }
  if (message.includes("weak password") || message.includes("password should")) {
    return "Please choose a stronger password (at least 8 characters)."
  }

  return fallback
}

/**
 * Real Supabase Authentication Service.
 *
 * Security notes:
 * - Uses only the public Supabase anon/publishable key via src/lib/supabase.ts.
 * - Never stores plain-text passwords.
 * - Signup is intentionally omitted (admin/invitation provisioning only).
 */
export class SupabaseAuthService implements IAuthService {
  readonly providerName = "supabase"
  readonly isMock = false

  isConfigured(): boolean {
    return supabaseConfigStatus.isConfigured && Boolean(supabase)
  }

  getConfigError(): string | null {
    return supabaseConfigStatus.isConfigured
      ? null
      : (supabaseConfigStatus.userMessage ??
          "Authentication service is not configured.")
  }

  async getSession(): Promise<UserSession | null> {
    if (!supabase) {
      return null
    }

    try {
      const { data, error } = await supabase.auth.getSession()
      if (error || !data.session) {
        return null
      }

      const mapped = mapSupabaseSession(data.session)
      if (new Date(mapped.expiresAt).getTime() <= Date.now()) {
        // Attempt token refresh when expired; sign out cleanly if refresh fails
        const { data: refreshed, error: refreshError } =
          await supabase.auth.refreshSession()
        if (refreshError || !refreshed.session) {
          await supabase.auth.signOut()
          return null
        }
        return hydrateSessionWithPlatformAdmin(refreshed.session)
      }

      return hydrateSessionWithPlatformAdmin(data.session)
    } catch {
      return null
    }
  }

  getRememberedEmail(): string | null {
    try {
      return window.localStorage.getItem(REMEMBERED_EMAIL_KEY)
    } catch {
      return null
    }
  }

  onAuthStateChange(callback: AuthStateChangeCallback): () => void {
    if (!supabase) {
      return () => {}
    }

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) {
        callback(mapAuthEvent(event), null)
        return
      }
      void hydrateSessionWithPlatformAdmin(session).then((hydrated) => {
        callback(mapAuthEvent(event), hydrated)
      })
    })

    return () => {
      data.subscription.unsubscribe()
    }
  }

  async login(credentials: LoginCredentials): Promise<UserSession> {
    const client = getSupabaseClient()

    const email = credentials.email.trim()
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("Please enter a valid email address.")
    }

    if (!credentials.password) {
      throw new Error("Password is required.")
    }

    let data: { session: Session | null; user: User | null }
    let error: unknown

    try {
      const response = await client.auth.signInWithPassword({
        email,
        password: credentials.password,
      })
      data = response.data
      error = response.error
    } catch (networkErr) {
      throw new Error(
        sanitizeAuthError(
          networkErr,
          "Unable to reach the authentication service. Please check your connection."
        )
      )
    }

    if (error || !data.session) {
      throw new Error(
        sanitizeAuthError(
          error,
          "Unable to sign in. Please verify your email and password."
        )
      )
    }

    const mappedSession = await hydrateSessionWithPlatformAdmin(data.session)
    const roleCheck = validateExpectedRole(
      mappedSession.user.role,
      credentials.expectedRole,
      Boolean(mappedSession.user.isPlatformAdmin)
    )
    if (!roleCheck.valid) {
      await client.auth.signOut().catch(() => undefined)
      throw new Error(roleCheck.message)
    }

    // Store only email if Remember Me is enabled; never store password
    try {
      if (credentials.rememberMe) {
        window.localStorage.setItem(REMEMBERED_EMAIL_KEY, email)
      } else {
        window.localStorage.removeItem(REMEMBERED_EMAIL_KEY)
      }
    } catch {
      // Ignore storage quota / privacy mode failures
    }

    return mappedSession
  }

  async logout(): Promise<void> {
    if (!supabase) return
    try {
      await supabase.auth.signOut()
    } catch {
      // Ensure caller clears UI state even if network signOut fails
    }
  }

  async requestPasswordReset(email: string): Promise<AuthActionResult> {
    if (!this.isConfigured()) {
      return {
        success: false,
        message:
          this.getConfigError() ??
          "Authentication service is not configured.",
      }
    }

    const normalized = email.trim()
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return {
        success: false,
        message: "Please enter a valid registered email address.",
      }
    }

    try {
      const client = getSupabaseClient()
      const redirectTo = `${window.location.origin}/reset-password`
      const { error } = await client.auth.resetPasswordForEmail(normalized, {
        redirectTo,
      })

      if (error) {
        return {
          success: false,
          message: sanitizeAuthError(
            error,
            "Unable to process password reset right now. Please try again later."
          ),
        }
      }

      return {
        success: true,
        message:
          "If an account exists for that email address, password reset instructions have been sent.",
      }
    } catch (err) {
      return {
        success: false,
        message: sanitizeAuthError(
          err,
          "Unable to process password reset right now. Please check your connection."
        ),
      }
    }
  }

  async resetPassword(payload: ResetPasswordPayload): Promise<AuthActionResult> {
    if (!this.isConfigured()) {
      return {
        success: false,
        message:
          this.getConfigError() ??
          "Authentication service is not configured.",
      }
    }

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

    try {
      const client = getSupabaseClient()
      const { data: sessionData } = await client.auth.getSession()
      if (!sessionData.session) {
        return {
          success: false,
          message:
            "Your password reset link is missing or has expired. Please request a new reset email.",
        }
      }

      const { error } = await client.auth.updateUser({
        password: payload.newPassword,
      })

      if (error) {
        return {
          success: false,
          message: sanitizeAuthError(
            error,
            "Unable to update password. Please request a fresh reset link and try again."
          ),
        }
      }

      return {
        success: true,
        message: "Your password has been updated successfully.",
      }
    } catch (err) {
      return {
        success: false,
        message: sanitizeAuthError(
          err,
          "Unable to update password. Please check your connection and try again."
        ),
      }
    }
  }
}

export const supabaseAuthService = new SupabaseAuthService()
