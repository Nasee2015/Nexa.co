import * as React from "react"
import { NavLink, Outlet } from "react-router-dom"
import {
  GraduationCap,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useApp } from "@/hooks"
import { WAYTONE_PLANNED_MODULES } from "@/modules"
import { WAYTONE_ORGANIZATION } from "@/services"
import { cn } from "@/utils"

export const MainLayout: React.FC = () => {
  const { isSidebarCollapsed, toggleSidebarCollapsed } = useApp()
  const [isMobileOpen, setIsMobileOpen] = React.useState(false)

  return (
    <div className="flex min-h-screen w-full bg-slate-50 text-slate-900">
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-xs lg:hidden"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Single-Company Left Navigation */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-200 bg-white transition-all duration-200 lg:static",
          isSidebarCollapsed ? "lg:w-[72px]" : "lg:w-64",
          isMobileOpen
            ? "w-64 translate-x-0"
            : "w-64 -translate-x-full lg:translate-x-0"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs">
              <GraduationCap className="h-5 w-5" />
            </div>
            {!isSidebarCollapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-bold tracking-tight text-slate-900">
                  Waytone ERP
                </div>
                <div className="truncate text-[11px] font-medium text-slate-500">
                  Skill Development Centre
                </div>
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setIsMobileOpen(false)}
            className="h-8 w-8 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav
          aria-label="Waytone ERP Navigation"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          <NavLink
            to="/"
            end
            onClick={() => setIsMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
                isActive
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                isSidebarCollapsed && "lg:justify-center lg:px-2"
              )
            }
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            {!isSidebarCollapsed && <span>Project Foundation</span>}
          </NavLink>

          {!isSidebarCollapsed && (
            <div className="pt-4">
              <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Planned Modules ({WAYTONE_PLANNED_MODULES.length})
              </div>
              <div className="space-y-0.5">
                {WAYTONE_PLANNED_MODULES.map((mod) => (
                  <div
                    key={mod.key}
                    className="flex items-center justify-between rounded-md px-3 py-1.5 text-xs text-slate-500"
                  >
                    <span className="truncate">{mod.name}</span>
                    <span className="text-[10px] text-slate-400">
                      {mod.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </nav>

        <div className="border-t border-slate-200 p-3">
          {!isSidebarCollapsed && (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              <div className="font-semibold text-slate-700">
                {WAYTONE_ORGANIZATION.code}
              </div>
              <div>Step 15.1 Initialization</div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsMobileOpen(true)}
              className="h-8 w-8 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggleSidebarCollapsed}
              className="hidden h-8 w-8 lg:inline-flex"
              aria-label={
                isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
              }
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>
            <div>
              <h1 className="text-sm font-semibold text-slate-900 sm:text-base">
                {WAYTONE_ORGANIZATION.name}
              </h1>
              <p className="text-[11px] text-slate-500">
                Private Single-Company ERP Workspace
              </p>
            </div>
          </div>

          <Badge variant="outline" className="text-xs font-medium">
            Step 15.1 Foundation
          </Badge>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
