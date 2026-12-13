import { getSupabaseClient } from "@/lib/supabase"
import type { Company } from "@/types"
import type {
  CompanyWorkspaceSummary,
  CreateRealCompanyInput,
  PlatformActivityRecord,
  PlatformAdminRecord,
  PlatformFeatureRequestRecord,
  PlatformUserRecord,
  RealCompanyRecord,
  RealCompanyStatus,
  SuperAdminDashboardPayload,
  SuperAdminLiveStats,
} from "@/types/super-admin"

export const BUSINESS_TYPE_OPTIONS = [
  "Education / Training",
  "Marketing Agency",
  "Service Provider",
  "Other",
] as const

export const COMPANY_STATUS_OPTIONS = ["active", "inactive"] as const

const CODE_REGEX = /^[A-Z0-9]+(?:-[A-Z0-9]+)*$/
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function normalizeCompanyCode(rawValue: string): string {
  return rawValue
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function normalizeCompanySlug(rawValue: string): string {
  return rawValue
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function mapRealCompanyToLayoutCompany(
  record: RealCompanyRecord,
  isPlatformAdmin = false
): Company {
  return {
    id: record.id,
    name: record.name,
    code: record.company_code?.trim() || record.slug.toUpperCase(),
    currency: "USD",
    status: record.status,
    role: isPlatformAdmin ? "Owner" : "Viewer",
    businessType: record.business_type,
    email: record.email,
    phone: record.phone,
    address: record.address,
    website: record.website,
    logoUrl: record.logo_url,
  }
}

export function validateCreateCompanyInput(
  input: CreateRealCompanyInput
): Record<string, string> {
  const errors: Record<string, string> = {}
  const name = input.name.trim()
  const code = normalizeCompanyCode(input.companyCode)
  const email = input.email.trim()
  const phone = input.phone.trim()
  const address = input.address.trim()
  const website = (input.website ?? "").trim()
  const logoUrl = (input.logoUrl ?? "").trim()

  if (!name) {
    errors.name = "Company Name is required."
  } else if (name.length < 2) {
    errors.name = "Company Name must be at least 2 characters."
  }

  if (!code) {
    errors.companyCode = "Company Code is required."
  } else if (!CODE_REGEX.test(code)) {
    errors.companyCode =
      "Company Code must use uppercase letters, numbers, and hyphens (e.g., WAYTONE-01)."
  }

  if (!BUSINESS_TYPE_OPTIONS.includes(input.businessType)) {
    errors.businessType = "Please select a valid Business Type."
  }

  if (!email) {
    errors.email = "Email is required."
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = "Please enter a valid email address."
  }

  if (!phone) {
    errors.phone = "Phone Number is required."
  } else if (phone.replace(/\D/g, "").length < 7) {
    errors.phone = "Please enter a valid phone number (at least 7 digits)."
  }

  if (!address) {
    errors.address = "Address is required."
  }

  if (website) {
    try {
      const parsed = new URL(website)
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        errors.website = "Website must start with http:// or https://."
      }
    } catch {
      errors.website = "Please enter a valid Website URL (including https://)."
    }
  }

  if (logoUrl) {
    try {
      const parsed = new URL(logoUrl)
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        errors.logoUrl = "Company Logo URL must start with http:// or https://."
      }
    } catch {
      errors.logoUrl = "Please enter a valid Company Logo URL."
    }
  }

  if (!COMPANY_STATUS_OPTIONS.includes(input.status)) {
    errors.status = "Please select Active or Inactive."
  }

  return errors
}

export function computeSuperAdminCompanyStats(
  companies: Pick<RealCompanyRecord, "status">[],
  totalPlatformUsers: number
): SuperAdminLiveStats {
  const activeCompanies = companies.filter((c) => c.status === "active").length
  const inactiveCompanies = companies.filter((c) => c.status !== "active").length

  return {
    totalCompanies: companies.length,
    activeCompanies,
    inactiveCompanies,
    totalPlatformUsers,
  }
}

export function buildEmployeeCountMap(
  rows: Array<{ company_id: string; status: string }>
): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const row of rows) {
    if (row.status === "active") {
      counts[row.company_id] = (counts[row.company_id] ?? 0) + 1
    }
  }
  return counts
}

function mapSupabaseDbError(err: { code?: string; message?: string }): string {
  if (err.code === "23505") {
    return "A company with this Company Code or slug already exists."
  }
  if (err.code === "42501") {
    return "Access denied by PostgreSQL RLS: active platform_admins membership is required."
  }
  if (err.code === "42P01" || err.code === "PGRST205") {
    return "Required ERP database tables are not applied yet. Push migrations 20261213013000–20261213016000 to Supabase."
  }
  if (err.code === "42703" || err.code === "PGRST204") {
    return "Missing company_code or website column on public.companies. Apply migration 20261213016000."
  }
  return err.message || "Unable to complete database request."
}

const COMPANY_SELECT_COLUMNS =
  "id, name, slug, company_code, logo_url, business_type, email, phone, address, website, status, created_at, updated_at"

export async function fetchAuthorizedCompanies(): Promise<RealCompanyRecord[]> {
  const client = getSupabaseClient()
  const { data, error } = await client
    .from("companies")
    .select(COMPANY_SELECT_COLUMNS)
    .order("created_at", { ascending: false })

  if (error) {
    throw new Error(mapSupabaseDbError(error))
  }

  return (data ?? []) as RealCompanyRecord[]
}

export async function fetchRecentPlatformActivities(
  limit = 15
): Promise<PlatformActivityRecord[]> {
  const client = getSupabaseClient()
  const { data, error } = await client
    .from("audit_logs")
    .select(
      "id, company_id, user_id, action, module, record_type, record_id, new_values, created_at"
    )
    .in("module", ["platform", "user_management"])
    .order("created_at", { ascending: false })
    .limit(limit)

  // If audit_logs migration isn't applied yet, return empty list cleanly
  if (error) {
    return []
  }

  return (data ?? []) as PlatformActivityRecord[]
}

export async function fetchSuperAdminDashboardData(): Promise<SuperAdminDashboardPayload> {
  const client = getSupabaseClient()

  const [companiesRes, usersRes, membershipsRes, activities] =
    await Promise.all([
      client
        .from("companies")
        .select(COMPANY_SELECT_COLUMNS)
        .order("created_at", { ascending: false }),
      client.from("user_profiles").select("id", { count: "exact", head: true }),
      client
        .from("company_memberships")
        .select("company_id, status")
        .eq("status", "active"),
      fetchRecentPlatformActivities(12),
    ])

  if (companiesRes.error) {
    throw new Error(mapSupabaseDbError(companiesRes.error))
  }
  if (usersRes.error) {
    throw new Error(mapSupabaseDbError(usersRes.error))
  }

  const employeeCounts = membershipsRes.error
    ? {}
    : buildEmployeeCountMap(
        (membershipsRes.data ?? []) as Array<{
          company_id: string
          status: string
        }>
      )

  const companies = ((companiesRes.data ?? []) as RealCompanyRecord[]).map(
    (c) => ({
      ...c,
      employeeCount: employeeCounts[c.id] ?? 0,
    })
  )

  const stats = computeSuperAdminCompanyStats(companies, usersRes.count ?? 0)

  return { companies, stats, recentActivities: activities }
}

export async function fetchPlatformUsers(): Promise<PlatformUserRecord[]> {
  const client = getSupabaseClient()
  const [profilesRes, membershipsRes] = await Promise.all([
    client
      .from("user_profiles")
      .select("id, full_name, alternate_phone, address, created_at")
      .order("created_at", { ascending: false }),
    client.from("company_memberships").select("user_id, status"),
  ])

  if (profilesRes.error) {
    throw new Error(mapSupabaseDbError(profilesRes.error))
  }

  const countsByUser: Record<string, number> = {}
  if (!membershipsRes.error && membershipsRes.data) {
    for (const row of membershipsRes.data as Array<{
      user_id: string
      status: string
    }>) {
      if (row.status === "active") {
        countsByUser[row.user_id] = (countsByUser[row.user_id] ?? 0) + 1
      }
    }
  }

  return (
    (profilesRes.data ?? []) as Array<{
      id: string
      full_name: string
      alternate_phone: string | null
      address: string | null
      created_at: string
    }>
  ).map((p) => ({
    ...p,
    membershipCount: countsByUser[p.id] ?? 0,
  }))
}

export async function fetchPlatformAdmins(): Promise<PlatformAdminRecord[]> {
  const client = getSupabaseClient()
  const [adminsRes, profilesRes] = await Promise.all([
    client
      .from("platform_admins")
      .select("id, user_id, status, created_at")
      .order("created_at", { ascending: false }),
    client.from("user_profiles").select("id, full_name"),
  ])

  if (adminsRes.error) {
    throw new Error(mapSupabaseDbError(adminsRes.error))
  }

  const namesMap = new Map<string, string>()
  if (!profilesRes.error && profilesRes.data) {
    for (const row of profilesRes.data as Array<{
      id: string
      full_name: string
    }>) {
      namesMap.set(row.id, row.full_name)
    }
  }

  return (
    (adminsRes.data ?? []) as Array<{
      id: string
      user_id: string
      status: "active" | "inactive" | "revoked"
      created_at: string
    }>
  ).map((pa) => ({
    ...pa,
    full_name: namesMap.get(pa.user_id) ?? null,
  }))
}

export async function fetchPlatformFeatureRequests(): Promise<
  PlatformFeatureRequestRecord[]
> {
  const client = getSupabaseClient()
  const { data, error } = await client
    .from("feature_requests")
    .select("id, company_id, title, request_type, description, status, created_at")
    .order("created_at", { ascending: false })

  if (error) {
    return []
  }
  return (data ?? []) as PlatformFeatureRequestRecord[]
}

export async function isCompanyCodeUnique(
  companyCode: string,
  excludeCompanyId?: string
): Promise<boolean> {
  const normalizedCode = normalizeCompanyCode(companyCode)
  const slugCandidate = normalizeCompanySlug(normalizedCode)
  if (!normalizedCode || !CODE_REGEX.test(normalizedCode)) {
    return false
  }

  const client = getSupabaseClient()
  let codeQuery = client
    .from("companies")
    .select("id")
    .ilike("company_code", normalizedCode)

  if (excludeCompanyId) {
    codeQuery = codeQuery.neq("id", excludeCompanyId)
  }

  const { data: codeMatch, error: codeErr } = await codeQuery.maybeSingle()
  if (codeErr) {
    throw new Error(mapSupabaseDbError(codeErr))
  }
  if (codeMatch !== null) {
    return false
  }

  if (slugCandidate && SLUG_REGEX.test(slugCandidate)) {
    let slugQuery = client
      .from("companies")
      .select("id")
      .eq("slug", slugCandidate)
    if (excludeCompanyId) {
      slugQuery = slugQuery.neq("id", excludeCompanyId)
    }
    const { data: slugMatch, error: slugErr } = await slugQuery.maybeSingle()
    if (slugErr) {
      throw new Error(mapSupabaseDbError(slugErr))
    }
    if (slugMatch !== null) {
      return false
    }
  }

  return true
}

export async function createRealCompany(
  input: CreateRealCompanyInput
): Promise<RealCompanyRecord> {
  const normalizedCode = normalizeCompanyCode(input.companyCode)
  const normalizedSlug =
    normalizeCompanySlug(normalizedCode) || normalizeCompanySlug(input.name)

  const validationErrors = validateCreateCompanyInput({
    ...input,
    companyCode: normalizedCode,
  })
  const firstError = Object.values(validationErrors)[0]
  if (firstError) {
    throw new Error(firstError)
  }

  const unique = await isCompanyCodeUnique(normalizedCode)
  if (!unique) {
    throw new Error(
      `Company Code "${normalizedCode}" already exists. Choose a unique code.`
    )
  }

  const client = getSupabaseClient()
  const { data, error } = await client
    .from("companies")
    .insert({
      name: input.name.trim(),
      slug: normalizedSlug,
      company_code: normalizedCode,
      business_type: input.businessType,
      email: input.email.trim(),
      phone: input.phone.trim(),
      address: input.address.trim(),
      website: input.website?.trim() || null,
      logo_url: input.logoUrl?.trim() || null,
      status: input.status,
    })
    .select(COMPANY_SELECT_COLUMNS)
    .single()

  if (error || !data) {
    throw new Error(
      error ? mapSupabaseDbError(error) : "Failed to create company record."
    )
  }

  return data as RealCompanyRecord
}

export async function updateRealCompany(
  companyId: string,
  input: CreateRealCompanyInput
): Promise<RealCompanyRecord> {
  const normalizedCode = normalizeCompanyCode(input.companyCode)
  const normalizedSlug =
    normalizeCompanySlug(normalizedCode) || normalizeCompanySlug(input.name)

  const validationErrors = validateCreateCompanyInput({
    ...input,
    companyCode: normalizedCode,
  })
  const firstError = Object.values(validationErrors)[0]
  if (firstError) {
    throw new Error(firstError)
  }

  const unique = await isCompanyCodeUnique(normalizedCode, companyId)
  if (!unique) {
    throw new Error(
      `Company Code "${normalizedCode}" already belongs to another company.`
    )
  }

  const client = getSupabaseClient()
  const { data, error } = await client
    .from("companies")
    .update({
      name: input.name.trim(),
      slug: normalizedSlug,
      company_code: normalizedCode,
      business_type: input.businessType,
      email: input.email.trim(),
      phone: input.phone.trim(),
      address: input.address.trim(),
      website: input.website?.trim() || null,
      logo_url: input.logoUrl?.trim() || null,
      status: input.status,
    })
    .eq("id", companyId)
    .select(COMPANY_SELECT_COLUMNS)
    .single()

  if (error || !data) {
    throw new Error(
      error ? mapSupabaseDbError(error) : "Failed to update company record."
    )
  }

  return data as RealCompanyRecord
}

export async function toggleRealCompanyStatus(
  companyId: string,
  nextStatus: RealCompanyStatus
): Promise<RealCompanyRecord> {
  const client = getSupabaseClient()
  const { data, error } = await client
    .from("companies")
    .update({ status: nextStatus })
    .eq("id", companyId)
    .select(COMPANY_SELECT_COLUMNS)
    .single()

  if (error || !data) {
    throw new Error(
      error
        ? mapSupabaseDbError(error)
        : "Failed to update company active status."
    )
  }

  return data as RealCompanyRecord
}

export async function fetchCompanyWorkspaceSummary(
  companyId: string
): Promise<CompanyWorkspaceSummary> {
  const client = getSupabaseClient()
  const { data: company, error } = await client
    .from("companies")
    .select(COMPANY_SELECT_COLUMNS)
    .eq("id", companyId)
    .single()

  if (error || !company) {
    throw new Error(
      error ? mapSupabaseDbError(error) : "Company record not found."
    )
  }

  const [empRes, leadsRes, projectsRes, tasksRes] = await Promise.all([
    client
      .from("company_memberships")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .eq("status", "active"),
    client
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId),
    client
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .eq("status", "Active"),
    client
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("company_id", companyId)
      .in("status", ["Pending", "In Progress"]),
  ])

  return {
    company: company as RealCompanyRecord,
    activeEmployees: empRes.error ? 0 : (empRes.count ?? 0),
    totalLeads: leadsRes.error ? 0 : (leadsRes.count ?? 0),
    activeProjects: projectsRes.error ? 0 : (projectsRes.count ?? 0),
    pendingTasks: tasksRes.error ? 0 : (tasksRes.count ?? 0),
  }
}
