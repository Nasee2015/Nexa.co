import * as React from "react"
import { Link } from "react-router-dom"
import { AlertTriangle, Eye, EyeOff, Loader2, Lock, LogIn } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { CheckboxInput, EmailInput, FormField, SelectInput } from "@/components/forms"
import { useAuth } from "@/hooks/use-auth"
import { useSecurity } from "@/hooks/use-security"
import { useToast } from "@/hooks/use-toast"
import type { AuthRole } from "@/types/auth"

type LoginRoleChoice = "auto" | AuthRole

const LOGIN_ROLE_OPTIONS: Array<{ value: LoginRoleChoice; label: string }> = [
  { value: "auto", label: "Auto (Use Server Assigned Role)" },
  { value: "Super Admin", label: "Super Admin (Platform Overview)" },
  { value: "Administrator", label: "Company CEO / Administrator" },
  { value: "Finance Manager", label: "Finance Manager" },
  { value: "HR Manager", label: "HR Manager" },
  { value: "Viewer", label: "Employee / Viewer" },
]

export const LoginPage: React.FC = () => {
  const { login, rememberedEmail, isConfigured, configError } = useAuth()
  const { recordLoginEvent, raiseSecurityEvent } = useSecurity()
  const { success, error: toastError } = useToast()

  const [email, setEmail] = React.useState(rememberedEmail ?? "")
  const [password, setPassword] = React.useState("")
  const [selectedRole, setSelectedRole] =
    React.useState<LoginRoleChoice>("auto")
  const [showPassword, setShowPassword] = React.useState(false)
  const [rememberMe, setRememberMe] = React.useState(Boolean(rememberedEmail))
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const [errors, setErrors] = React.useState<{
    email?: string
    password?: string
    form?: string
  }>({})

  const validate = (): boolean => {
    const nextErrors: { email?: string; password?: string } = {}

    if (!email.trim()) {
      nextErrors.email = "Email address is required."
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      nextErrors.email = "Please enter a valid email address."
    }

    if (!password) {
      nextErrors.password = "Password is required."
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!validate()) return

    if (!isConfigured) {
      const msg =
        configError ??
        "Authentication service is not configured. Please check environment settings."
      setErrors({ form: msg })
      toastError("Configuration required", msg)
      return
    }

    setIsSubmitting(true)
    setErrors({})

    try {
      const session = await login({
        email,
        password,
        rememberMe,
        expectedRole: selectedRole === "auto" ? undefined : selectedRole,
      })
      recordLoginEvent({
        userId: session.user.id,
        userName: session.user.name,
        email: session.user.email,
        eventStatus: "Login Success",
      })
      success("Signed in", `Welcome back, ${session.user.name}.`)
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to sign in. Please retry."
      recordLoginEvent({
        email: email.trim(),
        eventStatus: "Failed Login",
        failureReason: message,
      })
      if (selectedRole !== "auto" && message.includes("is assigned")) {
        raiseSecurityEvent({
          companyId: null,
          companyName: "Platform",
          eventType: "Unauthorized Access Attempt",
          severity: "Medium",
          sourceModule: "auth",
          targetResource: `login-role:${selectedRole}`,
          attemptCount: 1,
          details: {
            email: email.trim(),
            requestedRole: selectedRole,
          },
        })
      }
      setErrors({ form: message })
      toastError("Sign-in failed", message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Card className="border-border bg-card shadow-sm">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl font-bold tracking-tight">
          Sign in to Business ERP
        </CardTitle>
        <CardDescription>
          Sign in with your organization account credentials. Public registration is disabled.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit} noValidate>
        <CardContent className="space-y-4">
          {!isConfigured && configError && (
            <div
              role="alert"
              className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{configError}</span>
            </div>
          )}

          {errors.form && (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {errors.form}
            </div>
          )}

          <SelectInput
            label="Sign-in Role Portal"
            value={selectedRole}
            onChange={(e) =>
              setSelectedRole(e.target.value as LoginRoleChoice)
            }
            options={LOGIN_ROLE_OPTIONS}
            helperText="Verified against your Supabase server role; selecting a role never elevates permissions."
            disabled={isSubmitting}
          />

          <EmailInput
            label="Email address"
            required
            autoComplete="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              if (errors.email) setErrors((p) => ({ ...p, email: undefined }))
            }}
            error={errors.email}
            disabled={isSubmitting}
          />

          <FormField
            label="Password"
            htmlFor="login-password"
            required
            error={errors.password}
          >
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (errors.password) {
                    setErrors((p) => ({ ...p, password: undefined }))
                  }
                }}
                error={Boolean(errors.password)}
                disabled={isSubmitting}
                className="pl-8 pr-9"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-2.5 top-2 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </FormField>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <CheckboxInput
              label="Remember me"
              checked={rememberMe}
              onCheckedChange={setRememberMe}
              disabled={isSubmitting}
            />
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-primary hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-3 border-t border-border bg-muted/20 pt-4">
          <Button
            type="submit"
            className="w-full gap-2"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                Sign In
              </>
            )}
          </Button>
          <p className="text-center text-[11px] text-muted-foreground">
            New accounts are provisioned exclusively through administrator invitations.
          </p>
        </CardFooter>
      </form>
    </Card>
  )
}
