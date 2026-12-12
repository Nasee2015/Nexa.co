import * as React from "react"
import { Link } from "react-router-dom"
import { Eye, EyeOff, Loader2, Lock, LogIn } from "lucide-react"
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
import {
  CheckboxInput,
  EmailInput,
  FormField,
  SelectInput,
} from "@/components/forms"
import { useAuth } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"
import type { AuthRole } from "@/types/auth"

const DEMO_ROLES: AuthRole[] = [
  "Super Admin",
  "Administrator",
  "Finance Manager",
  "HR Manager",
  "Viewer",
]

export const LoginPage: React.FC = () => {
  const { login, rememberedEmail } = useAuth()
  const { success, error: toastError } = useToast()

  const [email, setEmail] = React.useState(rememberedEmail ?? "")
  const [password, setPassword] = React.useState("")
  const [showPassword, setShowPassword] = React.useState(false)
  const [rememberMe, setRememberMe] = React.useState(Boolean(rememberedEmail))
  const [demoRole, setDemoRole] = React.useState<AuthRole>("Super Admin")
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
    } else if (password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters."
    }

    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!validate()) return

    setIsSubmitting(true)
    setErrors({})

    try {
      const session = await login({
        email,
        password,
        rememberMe,
        demoRole,
      })
      success(
        "Signed in (Mock Session)",
        `Welcome, ${session.user.name} (${session.user.role}).`
      )
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to sign in. Please retry."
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
          Enter any valid email and a 6+ character password to start a temporary mock session.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit} noValidate>
        <CardContent className="space-y-4">
          {errors.form && (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {errors.form}
            </div>
          )}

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
                placeholder="Enter password"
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

          <SelectInput
            label="Mock Session Role (UI Testing Only)"
            value={demoRole}
            onChange={(e) => setDemoRole(e.target.value as AuthRole)}
            disabled={isSubmitting}
            helperText="Select 'Viewer' to test permission-denied routing on /settings."
            options={DEMO_ROLES.map((r) => ({ label: r, value: r }))}
          />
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
            Passwords are never stored or transmitted in mock authentication mode.
          </p>
        </CardFooter>
      </form>
    </Card>
  )
}
