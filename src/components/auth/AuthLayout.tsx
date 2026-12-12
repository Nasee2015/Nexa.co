import * as React from "react"
import { Outlet } from "react-router-dom"
import { AlertTriangle, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { useAuth } from "@/hooks/use-auth"

export const AuthLayout: React.FC = () => {
  const { isConfigured } = useAuth()

  return (
    <div className="flex min-h-screen flex-col justify-between bg-muted/30 px-4 py-8 sm:px-6 lg:px-8">
      {/* Top Brand Header */}
      <div className="mx-auto flex w-full max-w-md flex-col items-center text-center">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold shadow-xs">
            BE
          </div>
          <div className="text-left">
            <div className="text-base font-bold tracking-tight text-foreground">
              Business ERP
            </div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Multi-Company Enterprise Platform
            </div>
          </div>
        </div>

        {isConfigured ? (
          <Badge
            variant="outline"
            className="mt-4 gap-1.5 border-primary/30 bg-background text-[11px] font-medium text-muted-foreground"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
            Protected by Supabase Authentication
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="mt-4 gap-1.5 border-amber-500/40 bg-amber-500/10 text-[11px] font-medium text-amber-700 dark:text-amber-300"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Authentication Configuration Pending
          </Badge>
        )}
      </div>

      {/* Main Auth Card Outlet */}
      <main className="mx-auto my-8 w-full max-w-md">
        <Outlet />
      </main>

      {/* Footer Notice */}
      <footer className="mx-auto w-full max-w-md text-center text-[11px] text-muted-foreground space-y-1">
        <p>
          Access is restricted to provisioned organization accounts.
        </p>
        <p className="text-muted-foreground/80">
          Contact your system administrator if you require onboarding or permissions.
        </p>
      </footer>
    </div>
  )
}
