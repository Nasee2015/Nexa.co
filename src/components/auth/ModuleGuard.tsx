import * as React from "react"
import { Navigate, useLocation, useOutletContext } from "react-router-dom"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useModules } from "@/hooks/use-modules"

export interface ModuleGuardProps {
  moduleKey: string
  children: React.ReactNode
}

/**
 * Route-level guard preventing direct URL access to modules disabled for the active company.
 * Authoritative access control is enforced by PostgreSQL RLS & `evaluate_permission`.
 */
export const ModuleGuard: React.FC<ModuleGuardProps> = ({
  moduleKey,
  children,
}) => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { isModuleEnabled } = useModules()
  const location = useLocation()

  if (!isModuleEnabled(activeCompany.id, moduleKey)) {
    return (
      <Navigate
        to="/unauthorized"
        state={{
          from: location,
          reason: "module_disabled",
          moduleKey,
          companyName: activeCompany.name,
        }}
        replace
      />
    )
  }

  return <>{children}</>
}
