import * as React from "react"
import { NavLink } from "react-router-dom"
import {
  Briefcase,
  CheckSquare,
  Cloud,
  DollarSign,
  Files,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react"
import { cn } from "@/lib/utils"

const DOC_NAV_ITEMS = [
  { label: "Document Centre", href: "/documents", icon: Files, end: true },
  {
    label: "Company Drive Settings",
    href: "/documents/drive-settings",
    icon: Cloud,
  },
  { label: "Client Docs", href: "/documents/clients", icon: Users },
  { label: "Project Docs", href: "/documents/projects", icon: Briefcase },
  { label: "Task Attachments", href: "/documents/tasks", icon: CheckSquare },
  { label: "Employee Docs", href: "/documents/employees", icon: UserCheck },
  { label: "Finance Docs", href: "/documents/finance", icon: DollarSign },
]

export const DocumentsSubNav: React.FC = () => {
  return (
    <nav
      aria-label="Document Management Navigation"
      className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2.5"
    >
      {DOC_NAV_ITEMS.map((item) => {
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
        Per-Company OAuth Vault · Server-Verified Links
      </span>
    </nav>
  )
}
