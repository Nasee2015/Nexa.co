import { getSupabaseClient } from "@/lib/supabase"
import type {
  CreateRealCompanyInput,
  RealCompanyRecord,
  SuperAdminDashboardPayload,
  SuperAdminLiveStats,
} from "@/types/super-admin"

export const BUSINESS_TYPE_OPTIONS = [
  "Education / Training",
  "Digital Marketing Agency",
  "Service Business",
  "Other",
] as const

export const COMPANY_STATUS_OPTIONS = ["active", "inactive", "suspended"] as const

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeCompanySlug(rawValue: string): string {
  return rawValue
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function validateCreateCompanyInput(
  input: CreateRealCompanyInput
): Record<string, string> {
  const errors: Record<string, string> = {}
  const name = input.name.trim()
  const slug = input.slug.trim()
  const email = input.email.trim()
  const phone = input.phone.trim()
  const address = input.address.trim()

  if (!name) {
    errors.name = "Company name is required."
  } else if (name.length < 2) {
    errors.name = "Company name must be at least 2 characters."
  }

  if (!slug) {
    errors.slug = "Company slug is required."
  } else if (!SLUG_REGEX.test(slug)) {
    errors.slug =
      "Slug must contain only lowercase letters, numbers, and single hyphens (e.g., acme-corp)."
  }

  if (!BUSINESS_TYPE_OPTIONS.includes(input.businessType)) {
    errors.businessType = "Please select a valid business type."
  }

  if (!email) {
    errors.email = "Company email is required."
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = "Please enter a valid company email address."
  }

  if (!phone) {
    errors.phone = "Company phone number is required."
  } else if (phone.replace(/\D/g, "").length < 7) {
    errors.phone = "Please enter a valid phone number."
  }

  if (!address) {
    errors.address = "Company address is required."
  }

  if (!COMPANY_STATUS_OPTIONS.includes(input.status)) {
    errors.status = "Please select a valid company status."
  }

  return errors
}

export function computeSuperAdminCompanyStats(
  companies: Pick<RealCompanyRecord, "status">[],
  totalUsers: number,
  totalActiveEmployees: number
): SuperAdminLiveStats {
  const activeCompanies = companies.filter((c) => c.status === "active").length
  const inactiveCompanies = companies.filter((c) => c.status !== "active").length

  return {
    totalCompanies: companies.length,
    activeCompanies,
    inactiveCompanies,
    totalUsers,
    totalActiveEmployees,
  }
}

function mapSupabaseDbError(err: { code?: string; message?: string }): string {
  if (err.code === "23505") {
    return "A company with this slug already exists. Choose a unique slug."
  }
  if (err.code === "42501") {
    return "Access denied by PostgreSQL RLS: active platform_admins membership is required."
  }
  if (err.code === "42P01") {
    return "Core ERP tables are not created in Supabase yet. Apply migrations 20261213013000–20261213015800."
  }
  return err.message || "Unable to complete database request."
}

export async function fetchSuperAdminDashboardData(): Promise<SuperAdminDashboardPayload> {
  const client = getSupabaseClient()

  const [companiesRes, usersRes, activeEmployeesRes] = await Promise.all([
    client
      .from("companies")
      .select(
        "id, name, slug, logo_url, business_type, email, phone, address, status, created_at, updated_at"
      )
      .order("created_at", { ascending: false }),
    client.from("user_profiles").select("id", { count: "exact", head: true }),
    client
      .from("company_memberships")
      .select("id", { count: "exact", head: true })
      .eq("status", "active"),
  ])

  if (companiesRes.error) {
    throw new Error(mapSupabaseDbError(companiesRes.error))
  }
  if (usersRes.error) {
    throw new Error(mapSupabaseDbError(usersRes.error))
  }
  if (activeEmployeesRes.error) {
    throw new Error(mapSupabaseDbError(activeEmployeesRes.error))
  }

  const companies = (companiesRes.data ?? []) as RealCompanyRecord[]
  const stats = computeSuperAdminCompanyStats(
    companies,
    usersRes.count ?? 0,
    activeEmployeesRes.count ?? 0
  )

  return { companies, stats }
}

export async function isCompanySlugUnique(slug: string): Promise<boolean> {
  const normalized = normalizeCompanySlug(slug)
  if (!normalized || !SLUG_REGEX.test(normalized)) {
    return false
  }

  const client = getSupabaseClient()
  const { data, error } = await client
    .from("companies")
    .select("id")
    .eq("slug", normalized)
    .maybeSingle()

  if (error) {
    throw new Error(mapSupabaseDbError(error))
  }

  return data === null
}

export async function createRealCompany(
  input: CreateRealCompanyInput
): Promise<RealCompanyRecord> {
  const normalizedInput: CreateRealCompanyInput = {
    ...input,
    name: input.name.trim(),
    slug: normalizeCompanySlug(input.slug),
    email: input.email.trim(),
    phone: input.phone.trim(),
    address: input.address.trim(),
  }

  const validationErrors = validateCreateCompanyInput(normalizedInput)
  const firstError = Object.values(validationErrors)[0]
  if (firstError) {
    throw new Error(firstError)
  }

  const unique = await isCompanySlugUnique(normalizedInput.slug)
  if (!unique) {
    throw new Error(
      `Company slug "${normalizedInput.slug}" is already taken. Please enter a unique slug.`
    )
  }

  const client = getSupabaseClient()
  const { data, error } = await client
    .from("companies")
    .insert({
      name: normalizedInput.name,
      slug: normalizedInput.slug,
      business_type: normalizedInput.businessType,
      email: normalizedInput.email,
      phone: normalizedInput.phone,
      address: normalizedInput.address,
      status: normalizedInput.status,
    })
    .select(
      "id, name, slug, logo_url, business_type, email, phone, address, status, created_at, updated_at"
    )
    .single()

  if (error || !data) {
    throw new Error(
      error ? mapSupabaseDbError(error) : "Failed to create company record."
    )
  }

  return data as RealCompanyRecord
}
