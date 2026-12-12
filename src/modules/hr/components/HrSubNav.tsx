import * as React from "react"
import { NavLink } from "react-router-dom"
import { Building2, Clock, ShieldCheck, UserCheck } from "lucide-react"
import { cn } from "@/lib/utils"

const HR_NAV_ITEMS = [
  { label: "Employee HR", href: "/hr", icon: UserCheck, end: true },
  { label: "Manager View", href: "/hr/manager", icon: Clock },
  { label: "CEO / Admin & Settings", href: "/hr/admin", icon: Building2 },
]

export const HrSubNav: React.FC = () => {
  return (
    <nav
      aria-label="HR, Attendance & Leave Navigation"
      className="flex items-center gap-1.5 overflow-x-auto border-b border-border pb-2"
    >
      {HR_NAV_ITEMS.map((item) => {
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
      <span className="ml-auto hidden items-center gap-1 text-[11px] text-muted-foreground md:inline-flex">
        <ShieldCheck className="h-3.5 w-3.5" />
        Separate from performance scores
      </span>
    </nav>
  )
}
