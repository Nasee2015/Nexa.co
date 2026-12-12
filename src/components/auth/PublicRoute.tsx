import * as React from "react"
import { Navigate, Outlet, useLocation } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { useAuth } from "@/hooks/use-auth"

export interface PublicRouteProps {
  redirectTo?: string
  children?: React.ReactNode
}

interface LocationStateWithFrom {
  from?: {
    pathname?: string
    search?: string
  }
}

export const PublicRoute: React.FC<PublicRouteProps> = ({
  redirectTo = "/",
  children,
}) => {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-xs font-medium">Loading...</p>
      </div>
    )
  }

  if (isAuthenticated) {
    const state = location.state as LocationStateWithFrom | null
    const fromPath = state?.from?.pathname
    const target =
      fromPath && fromPath !== "/login" && fromPath !== "/unauthorized"
        ? `${fromPath}${state?.from?.search ?? ""}`
        : redirectTo

    return <Navigate to={target} replace />
  }

  return children ? <>{children}</> : <Outlet />
}
