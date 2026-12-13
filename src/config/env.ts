export type SupabaseConfigIssue =
  | "missing"
  | "invalid_url"
  | "forbidden_secret_key"

export interface SupabaseConfigStatus {
  isConfigured: boolean
  url: string
  anonKey: string
  issue?: SupabaseConfigIssue
  userMessage?: string
}

function isServiceOrSecretKey(key: string): boolean {
  const trimmed = key.trim()
  if (trimmed.startsWith("sb_secret_")) {
    return true
  }

  // Detect legacy JWT-based service_role keys without logging or exposing them
  const parts = trimmed.split(".")
  if (parts.length === 3) {
    try {
      const payloadJson = atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))
      const payload = JSON.parse(payloadJson) as { role?: string }
      if (payload.role === "service_role") {
        return true
      }
    } catch {
      // Ignore malformed JWT parsing; let Supabase client validate public keys
    }
  }

  return false
}

function isValidSupabaseApiUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false
    }
    // Reject Supabase web dashboard URLs or /rest/v1 paths pasted instead of the base Project API URL
    if (
      (parsed.hostname === "supabase.com" &&
        parsed.pathname.includes("/dashboard/")) ||
      parsed.pathname.includes("/rest/v1")
    ) {
      return false
    }
    return true
  } catch {
    return false
  }
}

export function getSupabaseConfigStatus(): SupabaseConfigStatus {
  const url = (import.meta.env.VITE_SUPABASE_URL ?? "")
    .trim()
    .replace(/\/+$/, "")
  const anonKey =
    (import.meta.env.VITE_SUPABASE_ANON_KEY ?? "").trim() ||
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "").trim()

  if (!url || !anonKey) {
    return {
      isConfigured: false,
      url,
      anonKey,
      issue: "missing",
      userMessage:
        "Authentication service is not configured. Add your Supabase Project URL and public anon key to your local environment configuration.",
    }
  }

  if (!isValidSupabaseApiUrl(url)) {
    return {
      isConfigured: false,
      url,
      anonKey,
      issue: "invalid_url",
      userMessage:
        "Authentication service URL is invalid. Use your Supabase Project API URL (for example, https://<project-ref>.supabase.co) instead of a dashboard URL.",
    }
  }

  if (isServiceOrSecretKey(anonKey)) {
    return {
      isConfigured: false,
      url,
      anonKey: "",
      issue: "forbidden_secret_key",
      userMessage:
        "Invalid client key configuration detected. Secret or service-role keys must never be used in frontend code—use the public anon/publishable key instead.",
    }
  }

  return {
    isConfigured: true,
    url,
    anonKey,
  }
}

export const supabaseConfigStatus = getSupabaseConfigStatus()
