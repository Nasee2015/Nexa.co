import * as React from "react"
import { Outlet } from "react-router-dom"
import { ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"

export const AuthLayout: React.FC = () => {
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

        <Badge
          variant="outline"
          className="mt-4 gap-1.5 border-primary/30 bg-background text-[11px] font-medium text-muted-foreground"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          Temporary Mock Authentication (UI Only)
        </Badge>
      </div>

      {/* Main Auth Card Outlet */}
      <main className="mx-auto my-8 w-full max-w-md">
        <Outlet />
      </main>

      {/* Footer Notice */}
      <footer className="mx-auto w-full max-w-md text-center text-[11px] text-muted-foreground space-y-1">
        <p>
          Step 15.5 Authentication Foundation • No real credentials stored
        </p>
        <p className="text-muted-foreground/80">
          Supabase Auth &amp; server-side Row Level Security will replace mock auth in Phase 2.
        </p>
      </footer>
    </div>
  )
}
