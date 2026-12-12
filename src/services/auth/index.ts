import type { IAuthService } from "./auth.service"
import { mockAuthService } from "./mock-auth.service"

/**
 * Active Authentication Service binding.
 * Replace `mockAuthService` with `supabaseAuthService` during Supabase integration.
 */
export const authService: IAuthService = mockAuthService

export type { IAuthService } from "./auth.service"
export { MockAuthService, mockAuthService } from "./mock-auth.service"
