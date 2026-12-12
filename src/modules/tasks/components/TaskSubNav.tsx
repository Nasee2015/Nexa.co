import * as React from "react"
import { NavLink } from "react-router-dom"
import {
  Briefcase,
  GitMerge,
  ListTodo,
  UserCog,
} from "lucide-react"
import { cn } from "@/lib/utils"

const TASK_NAV_ITEMS = [
  { label: "All Tasks", href: "/tasks", icon: ListTodo, end: true },
  { label: "Manager Dashboard", href: "/tasks/manager", icon: UserCog },
  { label: "Employee Dashboard", href: "/tasks/my-work", icon: Briefcase },
  { label: "Workflow Engine", href: "/tasks/workflows", icon: GitMerge },
]

export const TaskSubNav: React.FC = () => {
  return (
    <nav
      aria-label="Task & Workflow Navigation"
      className="flex items-center gap-1.5 overflow-x-auto border-b border-border pb-2"
    >
      {TASK_NAV_ITEMS.map((item) => {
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
