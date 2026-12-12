import * as React from "react"
import { NavLink } from "react-router-dom"
import {
  CalendarClock,
  GitBranch,
  Kanban,
  LayoutDashboard,
  ListChecks,
  Share2,
  UserPlus,
} from "lucide-react"
import { cn } from "@/lib/utils"

const CRM_NAV_ITEMS = [
  { label: "Overview", href: "/crm", icon: LayoutDashboard, end: true },
  { label: "Leads List", href: "/crm/leads", icon: ListChecks },
  { label: "Kanban Pipeline", href: "/crm/pipeline", icon: Kanban },
  { label: "Follow-ups", href: "/crm/followups", icon: CalendarClock },
  { label: "Assignments", href: "/crm/assignments", icon: UserPlus },
  { label: "Pipeline Settings", href: "/crm/settings/pipelines", icon: GitBranch },
  { label: "Lead Sources", href: "/crm/settings/sources", icon: Share2 },
]

export const CrmSubNav: React.FC = () => {
  return (
    <nav
      aria-label="CRM Workspace Navigation"
      className="flex items-center gap-1.5 overflow-x-auto border-b border-border pb-2"
    >
      {CRM_NAV_ITEMS.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.href}
            to={item.href}
            end={item.end}
            className={({ isActive }) =>
              cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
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
    </nav>
  )
}
