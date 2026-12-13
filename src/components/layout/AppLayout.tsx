import * as React from "react"
import { Outlet, useLocation, useNavigate } from "react-router-dom"
import { Building2 } from "lucide-react"
import { CardGridSkeleton, EmptyState } from "@/components/common"
import { useAuth } from "@/hooks/use-auth"
import { useCompanies } from "@/hooks/use-companies"
import type { Company } from "@/types"
import { Header } from "./Header"
import { Sidebar } from "./Sidebar"

export interface LayoutContextType {
  activeCompany: Company
  setActiveCompany: (company: Company) => void
}

const NO_COMPANY_SCOPE: Company = {
  id: "",
  name: "Platform Workspace",
  code: "PLATFORM",
  currency: "USD",
  status: "active",
  role: "Owner",
}

export const AppLayout: React.FC = () => {
  const { user } = useAuth()
  const { activeCompany, setActiveCompany, isLoading } = useCompanies()
  const location = useLocation()
  const navigate = useNavigate()

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false)

  const isPlatformRoute =
    location.pathname.startsWith("/super-admin") ||
    location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/security/platform") ||
    location.pathname.startsWith("/company/")

  const resolvedCompany = activeCompany ?? NO_COMPANY_SCOPE

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      <Sidebar
        activeCompanyId={activeCompany?.id ?? null}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        <Header
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(true)}
          activeCompany={activeCompany}
          onSelectCompany={(company) => {
            setActiveCompany(company)
            navigate(`/company/${company.id}/dashboard`)
          }}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            {!isPlatformRoute && isLoading && !activeCompany ? (
              <CardGridSkeleton count={4} />
            ) : !isPlatformRoute && !activeCompany ? (
              <EmptyState
                icon={Building2}
                title="No company available"
                description={
                  user?.isPlatformAdmin
                    ? "Create your first company from the Super Admin Dashboard to inspect or manage company workspaces."
                    : "Your account does not currently belong to an active company workspace."
                }
                actionLabel={
                  user?.isPlatformAdmin
                    ? "Go to Super Admin Dashboard"
                    : undefined
                }
                onAction={
                  user?.isPlatformAdmin
                    ? () => navigate("/super-admin/dashboard")
                    : undefined
                }
              />
            ) : (
              <Outlet
                context={{
                  activeCompany: resolvedCompany,
                  setActiveCompany: (company: Company) =>
                    setActiveCompany(company),
                }}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
