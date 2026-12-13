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

export interface SuperAdminDashboardPayload {
  companies: RealCompanyRecord[]
  stats: SuperAdminLiveStats
}

export interface CompanyWorkspaceSummary {
  company: RealCompanyRecord
  activeEmployees: number
  totalLeads: number
  activeProjects: number
  pendingTasks: number
}
