import * as React from "react"
import { CompanyContext, type CompanyContextValue } from "@/context/company-context"
import { useAuth } from "@/hooks/use-auth"
import {
  fetchAuthorizedCompanies,
  mapRealCompanyToLayoutCompany,
} from "@/services/super-admin"
import type { Company } from "@/types"

export const CompanyProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { isAuthenticated, user } = useAuth()
  const isPlatformAdmin = Boolean(user?.isPlatformAdmin)

  const [companies, setCompanies] = React.useState<Company[]>([])
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const refreshCompanies = React.useCallback(async (): Promise<Company[]> => {
    if (!isAuthenticated) {
      setCompanies([])
      setSelectedId(null)
      setError(null)
      return []
    }

    setIsLoading(true)
    setError(null)
    try {
      const records = await fetchAuthorizedCompanies()
      const mapped = records.map((rec) =>
        mapRealCompanyToLayoutCompany(rec, isPlatformAdmin)
      )
      setCompanies(mapped)
      return mapped
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to load companies."
      setCompanies([])
      setError(message)
      return []
    } finally {
      setIsLoading(false)
    }
  }, [isAuthenticated, isPlatformAdmin])

  React.useEffect(() => {
    if (!isAuthenticated) {
      return
    }
    let mounted = true
    fetchAuthorizedCompanies()
      .then((records) => {
        if (!mounted) return
        setCompanies(
          records.map((rec) =>
            mapRealCompanyToLayoutCompany(rec, isPlatformAdmin)
          )
        )
        setError(null)
      })
      .catch((err) => {
        if (!mounted) return
        setCompanies([])
        setError(
          err instanceof Error ? err.message : "Unable to load companies."
        )
      })
    return () => {
      mounted = false
    }
  }, [isAuthenticated, isPlatformAdmin])

  const activeCompany = React.useMemo<Company | null>(() => {
    if (!isAuthenticated || companies.length === 0) {
      return null
    }
    if (selectedId) {
      const found = companies.find((c) => c.id === selectedId)
      if (found) return found
    }
    return companies[0]
  }, [companies, isAuthenticated, selectedId])

  const setActiveCompany = React.useCallback((company: Company | null) => {
    setSelectedId(company ? company.id : null)
  }, [])

  const selectCompanyById = React.useCallback((companyId: string) => {
    setSelectedId(companyId)
  }, [])

  const value = React.useMemo<CompanyContextValue>(
    () => ({
      companies: isAuthenticated ? companies : [],
      activeCompany,
      isLoading,
      error,
      setActiveCompany,
      selectCompanyById,
      refreshCompanies,
    }),
    [
      activeCompany,
      companies,
      error,
      isAuthenticated,
      isLoading,
      refreshCompanies,
      selectCompanyById,
      setActiveCompany,
    ]
  )

  return (
    <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>
  )
}
