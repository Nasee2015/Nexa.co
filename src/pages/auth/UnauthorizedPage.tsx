import * as React from "react"
import { Link, useLocation, useNavigate } from "react-router-dom"
import { ArrowLeft, Ban, LogOut, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAuth } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"

interface UnauthorizedLocationState {
  reason?: "module_disabled" | "unauthorized" | "platform_admin_required"
  moduleKey?: string
  companyName?: string
}

export const UnauthorizedPage: React.FC = () => {
  const { user, isAuthenticated, logout } = useAuth()
  const { info } = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const state = (location.state as UnauthorizedLocationState | null) ?? null
  const isModuleDisabled = state?.reason === "module_disabled"
  const isPlatformAdminRequired = state?.reason === "platform_admin_required"

  const handleSignOut = async () => {
    await logout()
    info("Signed out", "You have been signed out.")
    navigate("/login", { replace: true })
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-12">
      <Card className="w-full max-w-md border-border bg-card text-center shadow-sm">
        <CardHeader className="space-y-2 pb-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            {isModuleDisabled ? (
              <Ban className="h-6 w-6" />
            ) : (
              <ShieldAlert className="h-6 w-6" />
            )}
          </div>
          <div className="flex justify-center">
            <Badge variant="destructive" className="text-[11px]">
              {isModuleDisabled ? "Module Disabled" : "403 • Access Denied"}
            </Badge>
          </div>
          <CardTitle className="text-xl font-bold">
            {isModuleDisabled
              ? "Module Unavailable for Company"
              : "Unauthorized Access"}
          </CardTitle>
          <CardDescription>
            {isModuleDisabled
              ? `The "${state?.moduleKey}" module is currently disabled for ${state?.companyName ?? "the active company"}.`
              : isPlatformAdminRequired
                ? "Active Super Admin authorization in the platform_admins registry is required to access the Super Admin Dashboard."
                : "Your current role does not have permission to view this resource."}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-3 text-xs text-muted-foreground">
          {user && (
            <div className="rounded-md border border-border bg-muted/40 p-3 text-left">
              <div className="flex items-center justify-between">
                <span className="font-medium text-foreground">{user.name}</span>
                <Badge variant="outline">{user.role}</Badge>
              </div>
              <p className="mt-0.5 text-[11px]">{user.email}</p>
            </div>
          )}
          <p className="leading-relaxed">
            {isModuleDisabled
              ? "Disabled modules cannot be accessed via direct routes. Contact a Platform Super Admin or submit a Feature Request to enable this module."
              : isPlatformAdminRequired
                ? "Super Admin access is verified from the platform_admins table after authentication, never from email or client form selection alone."
                : "If you believe you should have access, contact your Group Super Administrator or switch to an authorized role."}
          </p>
        </CardContent>

        <CardFooter className="flex flex-col gap-2 border-t border-border bg-muted/20 pt-4 sm:flex-row sm:justify-center">
          <Button asChild className="w-full sm:w-auto gap-2">
            <Link to={user?.isPlatformAdmin ? "/super-admin/dashboard" : "/"}>
              <ArrowLeft className="h-4 w-4" />
              Return to Dashboard
            </Link>
          </Button>
          {isModuleDisabled && (
            <Button asChild variant="outline" className="w-full sm:w-auto">
              <Link to="/feature-requests">Request Module</Link>
            </Button>
          )}
          {isAuthenticated && !isModuleDisabled && (
            <Button
              type="button"
              variant="outline"
              onClick={handleSignOut}
              className="w-full sm:w-auto gap-2"
            >
              <LogOut className="h-4 w-4" />
              Switch Account
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  )
}
