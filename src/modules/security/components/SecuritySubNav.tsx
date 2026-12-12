import * as React from "react"
import { NavLink } from "react-router-dom"
import { LockKeyhole, ShieldAlert, ShieldCheck } from "lucide-react"
import { useAuth } from "@/hooks/use-auth"
import { cn } from "@/lib/utils"

export const SecuritySubNav: React.FC = () => {
  const { hasRole } = useAuth()
  const isSuperAdmin = hasRole(["Super Admin"])

  return (
    <nav
      aria-label="Security & Audit Navigation"
      className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2.5"
    >
      <NavLink
        to="/security"
        end
        className={({ isActive }) =>
          cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
            isActive
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )
        }
      >
        <ShieldCheck className="h-3.5 w-3.5" />
        <span>Company Security & Audit</span>
      </NavLink>

      {isSuperAdmin ? (
        <NavLink
          to="/security/platform"
          end
          className={({ isActive }) =>
            cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
              isActive
                ? "bg-primary text-primary-foreground shadow-xs"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )
          }
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>Super Admin Security & Platform Audit</span>
        </NavLink>
      ) : (
        <span
          className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-[11px] text-muted-foreground"
          title="Platform-level audit logs and cross-company security events require Super Admin privileges"
        >
          <LockKeyhole className="h-3 w-3" />
          <span>Platform Security Restricted (Super Admin Only)</span>
        </span>
      )}
    </nav>
  )
}
