import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { getSupabaseEnvStatus } from "@/utils"

const REMEMBER_ME_STORAGE_KEY = "waytone-erp-remember-me"

export function getAuthRememberMePreference(): boolean {
  if (typeof window === "undefined") {
    return true
  }
  return window.localStorage.getItem(REMEMBER_ME_STORAGE_KEY) !== "false"
}

export function setAuthRememberMePreference(remember: boolean): void {
  if (typeof window === "undefined") {
    return
  }
  window.localStorage.setItem(REMEMBER_ME_STORAGE_KEY, remember ? "true" : "false")
  // Clean stale auth tokens from the non-selected storage medium
  const clearKeys = (storage: Storage) => {
    for (let i = storage.length - 1; i >= 0; i -= 1) {
      const k = storage.key(i)
      if (k && k.startsWith("sb-") && k.endsWith("-auth-token")) {
        storage.removeItem(k)
      }
    }
  }
  clearKeys(remember ? window.sessionStorage : window.localStorage)
}

const adaptiveAuthStorage = {
  getItem(key: string): string | null {
    if (typeof window === "undefined") {
      return null
    }
    return window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key)
  },
  setItem(key: string, value: string): void {
    if (typeof window === "undefined") {
      return
    }
    const target = getAuthRememberMePreference() ? window.localStorage : window.sessionStorage
    target.setItem(key, value)
  },
  removeItem(key: string): void {
    if (typeof window === "undefined") {
      return
    }
    window.localStorage.removeItem(key)
    window.sessionStorage.removeItem(key)
  },
}

const envStatus = getSupabaseEnvStatus()

let client: SupabaseClient | null = null

if (envStatus.isConfigured) {
  client = createClient(envStatus.url, envStatus.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: adaptiveAuthStorage,
    },
  })
}

export const supabase: SupabaseClient | null = client

export function getSupabaseClient(): SupabaseClient {
  if (!client) {
    throw new Error(envStatus.message)
  }
  return client
}

export function getSupabaseConfigurationSummary() {
  return {
    isConfigured: envStatus.isConfigured,
    issue: envStatus.issue,
    message: envStatus.message,
  }
}
