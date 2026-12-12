import * as React from "react"
import { NavLink } from "react-router-dom"
import {
  Award,
  BarChart3,
  Briefcase,
  Building2,
  CalendarClock,
  Crown,
  Download,
  Target,
} from "lucide-react"
import { useAuth } from "@/hooks/use-auth"
import { cn } from "@/lib/utils"

const REPORT_NAV_ITEMS = [
  { label: "Financial BI", href: "/reports", icon: BarChart3, end: true },
  { label: "CEO Dashboard", href: "/reports/ceo", icon: Crown },
  { label: "CRM Analytics", href: "/reports/crm", icon: Target },
  { label: "Projects & Services", href: "/reports/projects", icon: Briefcase },
  { label: "Performance", href: "/reports/performance", icon: Award },
  { label: "HR & Cost", href: "/reports/hr", icon: CalendarClock },
  { label: "Export Jobs", href: "/reports/exports", icon: Download },
]

export const ReportsSubNav: React.FC = () => {
  const { hasRole } = useAuth()

  return (
    <nav
      aria-label="Analytics and Reports Navigation"
      className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2.5"
    >
      {REPORT_NAV_ITEMS.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.href}
            to={item.href}
            end={item.end}
            className={({ isActive }) =>
              cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )
            }
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{item.label}</span>
          </NavLink>
        )
      })}
      {hasRole(["Super Admin"]) && (
        <NavLink
          to="/admin/overview"
          className={({ isActive }) =>
            cn(
              "ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )
          }
        >
          <Building2 className="h-3.5 w-3.5" />
          <span>Super Admin Platform Overview</span>
        </NavLink>
      )}
    </nav>
  )
}
