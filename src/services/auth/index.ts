import type { IAuthService } from "./auth.service"
import { supabaseAuthService } from "./supabase-auth.service"

/**
 * Active Authentication Service binding (Supabase Auth).
 */
export const authService: IAuthService = supabaseAuthService

export type { IAuthService } from "./auth.service"
export {
  SupabaseAuthService,
  supabaseAuthService,
} from "./supabase-auth.service"
