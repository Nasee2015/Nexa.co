import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { supabaseConfigStatus } from "@/config/env"

let supabaseClient: SupabaseClient | null = null

if (supabaseConfigStatus.isConfigured) {
  supabaseClient = createClient(
    supabaseConfigStatus.url,
    supabaseConfigStatus.anonKey,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: typeof window !== "undefined" ? window.localStorage : undefined,
      },
    }
  )
}

export const supabase = supabaseClient

export function getSupabaseClient(): SupabaseClient {
  if (!supabaseClient) {
    throw new Error(
      supabaseConfigStatus.userMessage ??
        "Authentication service is currently unavailable."
    )
  }
  return supabaseClient
}

export interface SupabaseConnectionResult {
  connected: boolean
  message: string
}

/**
 * Verifies that the configured Supabase project is reachable without exposing
 * environment URLs, API keys, or internal error details.
 */
export async function verifySupabaseConnection(): Promise<SupabaseConnectionResult> {
  if (!supabaseConfigStatus.isConfigured || !supabaseClient) {
    return {
      connected: false,
      message:
        supabaseConfigStatus.userMessage ??
        "Authentication service is not configured.",
    }
  }

  try {
    const { error } = await supabaseClient.auth.getSession()
    if (error) {
      return {
        connected: false,
        message: "Unable to verify connection with the authentication service.",
      }
    }
    return {
      connected: true,
      message: "Connected to Supabase authentication service.",
    }
  } catch {
    return {
      connected: false,
      message: "Network error while connecting to the authentication service.",
    }
  }
}
