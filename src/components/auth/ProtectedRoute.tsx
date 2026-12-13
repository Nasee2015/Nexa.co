import * as React from "react"
import { Navigate, Outlet, useLocation } from "react-router-dom"
import { Loader2 } from "lucide-react"
import { useAuth } from "@/hooks/use-auth"
import type { AuthPermission, AuthRole } from "@/types/auth"

export interface ProtectedRouteProps {
  allowedRoles?: AuthRole[]
  requiredPermission?: AuthPermission
  requirePlatformAdmin?: boolean
  children?: React.ReactNode
}

/**
 * Route guard for authenticated pages.
 * NOTE: Frontend route guards provide UX navigation control only.
 * Real authorization and tenant data security are enforced by Supabase RLS.
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  requiredPermission,
  requirePlatformAdmin = false,
  children,
}) => {
  const {
    user,
    isAuthenticated,
    isLoading,
    isPasswordRecovery,
    hasRole,
    hasPermission,
  } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted-foreground">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-xs font-medium">Verifying session...</p>
      </div>
    )
  }

  if (isPasswordRecovery) {
    return <Navigate to="/reset-password" replace />
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (requirePlatformAdmin && !user?.isPlatformAdmin) {
    return (
      <Navigate
        to="/unauthorized"
        state={{ from: location, reason: "platform_admin_required" }}
        replace
      />
    )
  }

  if (allowedRoles && allowedRoles.length > 0 && !hasRole(allowedRoles)) {
    return <Navigate to="/unauthorized" state={{ from: location }} replace />
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <Navigate to="/unauthorized" state={{ from: location }} replace />
  }

  return children ? <>{children}</> : <Outlet />
}
