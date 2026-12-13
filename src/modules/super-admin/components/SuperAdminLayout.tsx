import * as React from "react"
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import {
  Activity,
  Bell,
  Blocks,
  Building2,
  ChevronDown,
  CreditCard,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  User,
  Users,
  X,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { useAuth } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { fetchRecentPlatformActivities } from "@/services/super-admin"
import type { PlatformActivityRecord } from "@/types/super-admin"

export interface SuperAdminOutletContext {
  globalSearch: string
  setGlobalSearch: (value: string) => void
}

interface NavItemConfig {
  label: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  end?: boolean
}

const SUPER_ADMIN_NAV_ITEMS: NavItemConfig[] = [
  {
    label: "Overview",
    href: "/super-admin/dashboard",
    icon: LayoutDashboard,
    end: true,
  },
  {
    label: "Companies",
    href: "/super-admin/companies",
    icon: Building2,
  },
  {
    label: "Platform Users",
    href: "/super-admin/users",
    icon: Users,
  },
  {
    label: "Super Admins",
    href: "/super-admin/admins",
    icon: ShieldCheck,
  },
  {
    label: "Module Library",
    href: "/super-admin/modules",
    icon: Blocks,
  },
  {
    label: "Module Requests",
    href: "/super-admin/requests",
    icon: FilePlus2,
  },
  {
    label: "Subscription Plans",
    href: "/super-admin/plans",
    icon: CreditCard,
  },
  {
    label: "Activity Logs",
    href: "/super-admin/activity",
    icon: Activity,
  },
  {
    label: "System Settings",
    href: "/super-admin/settings",
    icon: Settings,
  },
]

function resolvePageTitle(pathname: string): string {
  if (pathname === "/super-admin/companies/new") {
    return "Add Company"
  }
  const matched = SUPER_ADMIN_NAV_ITEMS.find((item) =>
    item.end ? pathname === item.href : pathname.startsWith(item.href)
  )
  return matched?.label ?? "Overview"
}

export const SuperAdminLayout: React.FC = () => {
  const { user, logout } = useAuth()
  const { info } = useToast()
  const location = useLocation()
  const navigate = useNavigate()

  const [isCollapsed, setIsCollapsed] = React.useState(false)
  const [isMobileOpen, setIsMobileOpen] = React.useState(false)
  const [globalSearch, setGlobalSearch] = React.useState("")
  const [alerts, setAlerts] = React.useState<PlatformActivityRecord[]>([])

  React.useEffect(() => {
    let active = true
    fetchRecentPlatformActivities(5)
      .then((rows) => {
        if (active) setAlerts(rows)
      })
      .catch(() => {
        if (active) setAlerts([])
      })
    return () => {
      active = false
    }
  }, [])

  const pageTitle = resolvePageTitle(location.pathname)
  const adminDisplayName =
    user?.name && user.name.toLowerCase().includes("nasim")
      ? "Nasim"
      : (user?.name ?? "Nasim")
  const adminEmail = user?.email ?? ""

  const handleSignOut = async () => {
    await logout()
    info("Signed out", "You have been signed out of Platform Administration.")
    navigate("/login", { replace: true })
  }

  return (
    <div className="flex min-h-screen w-full bg-slate-50 text-slate-900">
      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Dark Charcoal Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col border-r border-slate-800 bg-slate-950 text-slate-200 transition-all duration-200 lg:static",
          isCollapsed ? "lg:w-[72px]" : "lg:w-64",
          isMobileOpen
            ? "w-64 translate-x-0"
            : "w-64 -translate-x-full lg:translate-x-0"
        )}
      >
        {/* Platform Brand */}
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white shadow-xs">
              BE
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-bold tracking-wide text-white">
                  BUSINESS ERP
                </div>
                <div className="truncate text-[11px] font-medium text-slate-400">
                  Platform Administration
                </div>
              </div>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setIsMobileOpen(false)}
            className="h-8 w-8 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Platform Administration Navigation"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {SUPER_ADMIN_NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.href}
                to={item.href}
                end={item.end}
                onClick={() => setIsMobileOpen(false)}
                title={isCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
                    isActive
                      ? "bg-blue-600 text-white shadow-xs"
                      : "text-slate-300 hover:bg-slate-800/80 hover:text-white",
                    isCollapsed && "lg:justify-center lg:px-2"
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            )
          })}
        </nav>

        {/* Bottom Super Admin Profile */}
        <div className="border-t border-slate-800 p-3">
          <div
            className={cn(
              "flex items-center gap-3 rounded-lg bg-slate-900/90 px-2.5 py-2.5",
              isCollapsed && "lg:justify-center lg:px-1.5"
            )}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
              {adminDisplayName.charAt(0).toUpperCase()}
            </div>
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold text-white">
                  {adminDisplayName}
                </div>
                <div className="truncate text-[11px] text-slate-400">
                  Super Administrator
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsMobileOpen(true)}
              className="h-8 w-8 text-slate-600 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setIsCollapsed((prev) => !prev)}
              className="hidden h-8 w-8 text-slate-600 hover:text-slate-900 lg:inline-flex"
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {isCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <span>Platform Administration</span>
                <span>/</span>
                <span className="font-medium text-slate-700">{pageTitle}</span>
              </div>
              <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                {pageTitle}
              </h1>
            </div>
          </div>

          {/* Global Search */}
          <div className="hidden max-w-sm flex-1 px-4 md:block">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                type="search"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search companies or platform logs..."
                className="h-9 w-full border-slate-200 bg-slate-50 pl-9 text-xs focus-visible:bg-white"
              />
            </div>
          </div>

          {/* Right Controls: Notifications & Profile */}
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="relative h-9 w-9 text-slate-600 hover:text-slate-900"
                  aria-label="Platform notifications"
                >
                  <Bell className="h-4 w-4" />
                  {alerts.length > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-blue-600" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 p-2">
                <div className="flex items-center justify-between px-2 py-1.5">
                  <span className="text-xs font-semibold text-slate-900">
                    Platform Activity Alerts
                  </span>
                  <Badge variant="outline" className="text-[10px]">
                    {alerts.length}
                  </Badge>
                </div>
                <DropdownMenuSeparator />
                {alerts.length === 0 ? (
                  <p className="px-2 py-4 text-center text-xs text-slate-500">
                    No platform events recorded yet.
                  </p>
                ) : (
                  <div className="max-h-64 space-y-1 overflow-y-auto py-1">
                    {alerts.map((act) => (
                      <div
                        key={act.id}
                        className="rounded-md px-2 py-1.5 text-xs hover:bg-slate-50"
                      >
                        <div className="font-medium text-slate-900">
                          {act.action}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {act.record_type} • {act.created_at.slice(0, 10)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer justify-center text-xs font-medium text-blue-600"
                  onClick={() => navigate("/super-admin/activity")}
                >
                  View All Activity Logs
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="flex items-center gap-2 px-2 hover:bg-slate-100"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                    {adminDisplayName.charAt(0).toUpperCase()}
                  </div>
                  <div className="hidden flex-col items-start text-left sm:flex">
                    <span className="text-xs font-semibold text-slate-900">
                      {adminDisplayName}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Super Administrator
                    </span>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56 p-1.5">
                <DropdownMenuLabel>
                  <div className="flex flex-col">
                    <span className="text-xs font-semibold text-slate-900">
                      {adminDisplayName}
                    </span>
                    <span className="text-[11px] font-normal text-slate-500">
                      {adminEmail}
                    </span>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer text-xs"
                  onClick={() => navigate("/super-admin/settings")}
                >
                  <User className="mr-2 h-3.5 w-3.5" />
                  Account & Settings
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer text-xs text-rose-600 focus:text-rose-600"
                  onClick={() => void handleSignOut()}
                >
                  <LogOut className="mr-2 h-3.5 w-3.5" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* White/Light-Grey Workspace Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl">
            <Outlet context={{ globalSearch, setGlobalSearch }} />
          </div>
        </main>
      </div>
    </div>
  )
}
