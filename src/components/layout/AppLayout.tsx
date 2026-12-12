import * as React from "react"
import { Outlet } from "react-router-dom"
import { Header } from "./Header"
import { Sidebar } from "./Sidebar"
import { initialCompanies } from "@/config/site"
import type { Company } from "@/types"

export interface LayoutContextType {
  activeCompany: Company
  setActiveCompany: (company: Company) => void
}

export const AppLayout: React.FC = () => {
  const [activeCompany, setActiveCompany] = React.useState<Company>(
    initialCompanies[0]
  )
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = React.useState(false)

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Sidebar */}
      <Sidebar
        activeCompanyId={activeCompany.id}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(true)}
          activeCompany={activeCompany}
          onSelectCompany={setActiveCompany}
        />

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet context={{ activeCompany, setActiveCompany }} />
          </div>
        </main>
      </div>
    </div>
  )
}
