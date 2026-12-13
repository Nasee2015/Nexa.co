import type { SupabaseEnvStatus } from "@/types"

function isSecretOrServiceRoleKey(key: string): boolean {
  const trimmed = key.trim()
  if (trimmed.startsWith("sb_secret_")) {
    return true
  }

  const parts = trimmed.split(".")
  if (parts.length === 3) {
    try {
      const json = atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))
      const parsed = JSON.parse(json) as { role?: string }
      if (parsed.role === "service_role") {
        return true
      }
    } catch {
      return false
    }
  }

  return false
}

function isValidSupabaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false
    }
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

export function getSupabaseEnvStatus(
  envSource?: Record<string, string | undefined>
): SupabaseEnvStatus {
  const env = envSource ?? (import.meta.env as Record<string, string | undefined>)
  const url = (env.VITE_SUPABASE_URL ?? "").trim().replace(/\/+$/, "")
  const anonKey =
    (env.VITE_SUPABASE_ANON_KEY ?? "").trim() ||
    (env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "").trim()

  if (!url || !anonKey) {
    return {
      isConfigured: false,
      url,
      anonKey,
      issue: "missing",
      message:
        "Supabase environment variables are not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.",
    }
  }

  if (!isValidSupabaseUrl(url)) {
    return {
      isConfigured: false,
      url,
      anonKey,
      issue: "invalid_url",
      message:
        "VITE_SUPABASE_URL must be your base Supabase API URL (https://<project-ref>.supabase.co).",
    }
  }

  if (isSecretOrServiceRoleKey(anonKey)) {
    return {
      isConfigured: false,
      url,
      anonKey: "",
      issue: "forbidden_secret_key",
      message:
        "Secret or service-role keys are forbidden in frontend code. Use the public anon/publishable key only.",
    }
  }

  return {
    isConfigured: true,
    url,
    anonKey,
    message: "Supabase client environment validated (public anon key).",
  }
}
