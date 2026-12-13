export type RealCompanyBusinessType =
  | "Education / Training"
  | "Marketing Agency"
  | "Service Provider"
  | "Other"

export type RealCompanyStatus = "active" | "inactive"

export interface RealCompanyRecord {
  id: string
  name: string
  slug: string
  company_code: string | null
  logo_url: string | null
  business_type: string | null
  email: string | null
  phone: string | null
  address: string | null
  website: string | null
  status: "active" | "inactive" | "suspended"
  created_at: string
  updated_at: string
  employeeCount?: number
}

export interface CreateRealCompanyInput {
  name: string
  companyCode: string
  businessType: RealCompanyBusinessType
  email: string
  phone: string
  address: string
  website?: string
  logoUrl?: string
  status: RealCompanyStatus
}

export interface SuperAdminLiveStats {
  totalCompanies: number
  activeCompanies: number
  inactiveCompanies: number
  totalPlatformUsers: number
}

export interface PlatformActivityRecord {
  id: string
  company_id: string | null
  user_id: string | null
  action: string
  module: string
  record_type: string
  record_id: string | null
  new_values: Record<string, unknown> | null
  created_at: string
}

export interface PlatformUserRecord {
  id: string
  full_name: string
  alternate_phone: string | null
  address: string | null
  created_at: string
  membershipCount: number
}

export interface PlatformAdminRecord {
  id: string
  user_id: string
  status: "active" | "inactive" | "revoked"
  created_at: string
  full_name: string | null
}

export interface PlatformFeatureRequestRecord {
  id: string
  company_id: string
  title: string
  request_type: string
  description: string
  status: string
  created_at: string
}

export interface SuperAdminDashboardPayload {
  companies: RealCompanyRecord[]
  stats: SuperAdminLiveStats
  recentActivities: PlatformActivityRecord[]
}

export interface CompanyWorkspaceSummary {
  company: RealCompanyRecord
  activeEmployees: number
  totalLeads: number
  activeProjects: number
  pendingTasks: number
}
