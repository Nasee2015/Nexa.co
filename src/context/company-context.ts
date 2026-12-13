import * as React from "react"
import type { Company } from "@/types"

export interface CompanyContextValue {
  companies: Company[]
  activeCompany: Company | null
  isLoading: boolean
  error: string | null
  setActiveCompany: (company: Company | null) => void
  selectCompanyById: (companyId: string) => void
  refreshCompanies: () => Promise<Company[]>
}

export const CompanyContext = React.createContext<
  CompanyContextValue | undefined
>(undefined)
CompanyContext.displayName = "CompanyContext"
