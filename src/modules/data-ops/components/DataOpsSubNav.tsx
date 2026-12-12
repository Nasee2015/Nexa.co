import * as React from "react"
import { NavLink } from "react-router-dom"
import {
  AlertCircle,
  DatabaseBackup,
  Download,
  FileUp,
  History,
  RotateCcw,
  Settings2,
  ShieldCheck,
} from "lucide-react"
import { cn } from "@/lib/utils"

const DATA_OPS_NAV_ITEMS = [
  { label: "Import Centre", href: "/data/import", icon: FileUp, end: true },
  { label: "Import History", href: "/data/import-history", icon: History },
  { label: "Import Errors", href: "/data/import-errors", icon: AlertCircle },
  { label: "Export Centre", href: "/data/export", icon: Download },
  { label: "Export History", href: "/data/export-history", icon: History },
  {
    label: "Backup Dashboard",
    href: "/data/backups",
    icon: DatabaseBackup,
    end: true,
  },
  {
    label: "Backup History",
    href: "/data/backups/history",
    icon: History,
  },
  {
    label: "Restore",
    href: "/data/backups/restore",
    icon: RotateCcw,
  },
  {
    label: "Backup Settings",
    href: "/data/backups/settings",
    icon: Settings2,
  },
]

export const DataOpsSubNav: React.FC = () => {
  return (
    <nav
      aria-label="Import, Export, Backup & Restore Navigation"
      className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2.5"
    >
      {DATA_OPS_NAV_ITEMS.map((item) => {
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
      <span className="ml-auto hidden items-center gap-1 text-[11px] text-muted-foreground 2xl:inline-flex">
        <ShieldCheck className="h-3.5 w-3.5" />
        Tenant Isolated · SHA-256 Verified Backups
      </span>
    </nav>
  )
}
