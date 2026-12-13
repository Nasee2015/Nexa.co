import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { getSupabaseEnvStatus } from "@/utils"

const envStatus = getSupabaseEnvStatus()

let client: SupabaseClient | null = null

if (envStatus.isConfigured) {
  client = createClient(envStatus.url, envStatus.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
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
