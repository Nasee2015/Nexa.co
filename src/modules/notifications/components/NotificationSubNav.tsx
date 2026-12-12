import * as React from "react"
import { NavLink } from "react-router-dom"
import {
  Bell,
  History,
  Settings2,
  ShieldCheck,
  Sliders,
} from "lucide-react"
import { cn } from "@/lib/utils"

const NOTIFICATION_NAV_ITEMS = [
  { label: "Notification Centre", href: "/notifications", icon: Bell, end: true },
  {
    label: "Preferences",
    href: "/notifications/preferences",
    icon: Sliders,
  },
  {
    label: "Automation & Reminders",
    href: "/notifications/automation",
    icon: Settings2,
  },
  {
    label: "Execution History",
    href: "/notifications/history",
    icon: History,
  },
]

export const NotificationSubNav: React.FC = () => {
  return (
    <nav
      aria-label="Notifications and Automation Navigation"
      className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2.5"
    >
      {NOTIFICATION_NAV_ITEMS.map((item) => {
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
      <span className="ml-auto hidden items-center gap-1 text-[11px] text-muted-foreground xl:inline-flex">
        <ShieldCheck className="h-3.5 w-3.5" />
        In-App Channel · Idempotent Event Queue
      </span>
    </nav>
  )
}
