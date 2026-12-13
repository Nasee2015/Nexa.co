import * as React from "react"
import { CompanyContext, type CompanyContextValue } from "@/context/company-context"

export function useCompanies(): CompanyContextValue {
  const ctx = React.useContext(CompanyContext)
  if (!ctx) {
    throw new Error("useCompanies must be used within a CompanyProvider")
  }
  return ctx
}
