export type RealCompanyBusinessType =
  | "Education / Training"
  | "Digital Marketing Agency"
  | "Service Business"
  | "Other"

export type RealCompanyStatus = "active" | "inactive" | "suspended"

export interface RealCompanyRecord {
  id: string
  name: string
  slug: string
  logo_url: string | null
  business_type: string | null
  email: string | null
  phone: string | null
  address: string | null
  status: RealCompanyStatus
  created_at: string
  updated_at: string
}

export interface CreateRealCompanyInput {
  name: string
  slug: string
  businessType: RealCompanyBusinessType
  email: string
  phone: string
  address: string
  status: RealCompanyStatus
}

export interface SuperAdminLiveStats {
  totalCompanies: number
  activeCompanies: number
  inactiveCompanies: number
  totalUsers: number
  totalActiveEmployees: number
}

export interface SuperAdminDashboardPayload {
  companies: RealCompanyRecord[]
  stats: SuperAdminLiveStats
}
