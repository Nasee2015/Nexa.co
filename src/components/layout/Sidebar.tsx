import * as React from "react"
import { NavLink } from "react-router-dom"
import {
  BarChart3,
  Bell,
  Blocks,
  Building2,
  CalendarCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  DatabaseBackup,
  DollarSign,
  FilePlus2,
  Files,
  FolderKanban,
  LayoutDashboard,
  Palette,
  Receipt,
  Settings,
  ShieldCheck,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useAuth } from "@/hooks/use-auth"
import { useModules } from "@/hooks/use-modules"
import { cn } from "@/lib/utils"
import type { NavSection } from "@/types"

const navigationSections: NavSection[] = [
  {
    title: "Overview",
    items: [
      {
        title: "Dashboard",
        href: "/",
        icon: LayoutDashboard,
        moduleKey: "dashboard",
      },
    ],
  },
  {
    title: "Operations & Work",
    items: [
      {
        title: "CRM",
        href: "/crm",
        icon: Target,
        moduleKey: "crm",
        badge: "Demo",
      },
      {
        title: "Clients",
        href: "/clients",
        icon: Users,
        moduleKey: "clients",
      },
      {
        title: "Projects",
        href: "/projects",
        icon: FolderKanban,
        moduleKey: "projects",
        badge: "38",
      },
      {
        title: "Services",
        href: "/services",
        icon: Wrench,
        moduleKey: "services",
      },
      {
        title: "Tasks",
        href: "/tasks",
        icon: CheckSquare,
        moduleKey: "tasks",
        badge: "14 Due",
      },
    ],
  },
  {
    title: "People & HR",
    items: [
      {
        title: "Employees",
        href: "/employees",
        icon: UserCheck,
        moduleKey: "employees",
      },
      {
        title: "HR & Attendance",
        href: "/hr",
        icon: CalendarCheck,
        moduleKey: "hr",
      },
      {
        title: "Performance",
        href: "/performance",
        icon: TrendingUp,
        moduleKey: "performance",
      },
    ],
  },
  {
    title: "Finance & Documents",
    items: [
      {
        title: "Finance",
        href: "/finance",
        icon: DollarSign,
        moduleKey: "finance",
      },
      {
        title: "Payroll",
        href: "/payroll",
        icon: Receipt,
        moduleKey: "payroll",
      },
      {
        title: "Reports",
        href: "/reports",
        icon: BarChart3,
        moduleKey: "reports",
      },
      {
        title: "Documents",
        href: "/documents",
        icon: Files,
        moduleKey: "documents",
      },
      {
        title: "Notifications",
        href: "/notifications",
        icon: Bell,
        moduleKey: "notifications",
      },
    ],
  },
  {
    title: "Administration",
    items: [
      {
        title: "Super Admin Dashboard",
        href: "/super-admin/dashboard",
        icon: Building2,
        badge: "Live DB",
      },
      {
        title: "Platform Overview",
        href: "/admin/overview",
        icon: Building2,
        badge: "Super Admin",
      },
      {
        title: "Module Management",
        href: "/admin/modules",
        icon: Blocks,
        badge: "Super Admin",
      },
      {
        title: "Feature Requests",
        href: "/feature-requests",
        icon: FilePlus2,
      },
      {
        title: "Data & Backups",
        href: "/data/import",
        icon: DatabaseBackup,
      },
      {
        title: "Security & Audit",
        href: "/security",
        icon: ShieldCheck,
      },
      {
        title: "Settings",
        href: "/settings",
        icon: Settings,
        moduleKey: "settings",
      },
      {
        title: "UI Foundation",
        href: "/ui-foundation",
        icon: Palette,
        badge: "Test Lab",
      },
    ],
  },
]

interface SidebarProps {
  activeCompanyId: string | null
  isMobileOpen: boolean
  onCloseMobile: () => void
  isCollapsed: boolean
  onToggleCollapse: () => void
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeCompanyId,
  isMobileOpen,
  onCloseMobile,
  isCollapsed,
  onToggleCollapse,
}) => {
  const { isModuleEnabled } = useModules()
  const { user, hasRole, hasPermission } = useAuth()

  const visibleSections = React.useMemo(() => {
    return navigationSections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => {
          if (item.href === "/super-admin/dashboard" && !user?.isPlatformAdmin) {
            return false
          }
          if (
            (item.href === "/admin/modules" || item.href === "/admin/overview") &&
            !hasRole(["Super Admin"])
          ) {
            return false
          }
          if (
            (item.href === "/feature-requests" || item.href === "/security") &&
            !hasRole(["Super Admin", "Administrator"]) &&
            !hasPermission("settings:manage")
          ) {
            return false
          }
          if (item.moduleKey) {
            if (!activeCompanyId) return false
            return isModuleEnabled(activeCompanyId, item.moduleKey)
          }
          return true
        }),
      }))
      .filter((section) => section.items.length > 0)
  }, [activeCompanyId, hasPermission, hasRole, isModuleEnabled, user?.isPlatformAdmin])

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={cn(
          "fixed top-0 bottom-0 left-0 z-50 flex flex-col border-r border-sidebar-border bg-sidebar transition-all duration-300 ease-in-out lg:static",
          isMobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          isCollapsed ? "lg:w-16" : "lg:w-64",
          "w-64"
        )}
      >
        {/* Brand Header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-4">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold shadow-xs">
              BE
            </div>
            {!isCollapsed && (
              <div className="flex flex-col">
                <span className="font-bold text-sm tracking-tight text-foreground truncate">
                  Business ERP
                </span>
                <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                  Multi-Company SaaS
                </span>
              </div>
            )}
          </div>

          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden h-8 w-8"
            onClick={onCloseMobile}
          >
            <X className="h-4 w-4" />
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="hidden lg:flex h-7 w-7 text-muted-foreground hover:text-foreground"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </Button>
        </div>

        {/* Navigation Sections with Scroll */}
        <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
          {visibleSections.map((section, idx) => (
            <div key={idx} className="space-y-1">
              {!isCollapsed ? (
                <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">
                  {section.title}
                </div>
              ) : (
                <div className="my-1 border-t border-sidebar-border/60 mx-2" />
              )}

              {section.items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.href}
                    to={item.href}
                    end={item.href === "/"}
                    onClick={onCloseMobile}
                    className={({ isActive }) =>
                      cn(
                        "group flex items-center gap-3 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                        isActive
                          ? "bg-primary text-primary-foreground shadow-2xs font-semibold"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        isCollapsed && "justify-center px-2 py-2"
                      )
                    }
                    title={isCollapsed ? item.title : undefined}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!isCollapsed && (
                      <div className="flex flex-1 items-center justify-between truncate">
                        <span className="truncate">{item.title}</span>
                        {item.badge && (
                          <Badge
                            variant="secondary"
                            className="ml-auto text-[10px] font-normal py-0 px-1.5 h-4"
                          >
                            {item.badge}
                          </Badge>
                        )}
                      </div>
                    )}
                  </NavLink>
                )
              })}
            </div>
          ))}
        </div>

        {/* Footer info */}
        <div className="shrink-0 border-t border-sidebar-border p-3">
          {!isCollapsed ? (
            <div className="rounded-lg bg-background/50 p-2 border border-border/50 text-xs">
              <div className="flex items-center justify-between text-muted-foreground mb-0.5">
                <span className="font-semibold text-[11px] text-foreground">
                  Step 15.10
                </span>
                <span className="text-[10px]">v0.3.0</span>
              </div>
              <p className="text-[10px] text-muted-foreground leading-snug">
                Dynamic Module Governance Active
              </p>
            </div>
          ) : (
            <div className="flex justify-center text-[10px] text-muted-foreground font-semibold">
              v0.3
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
