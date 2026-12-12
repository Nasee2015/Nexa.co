import * as React from "react"
import { Link, useNavigate } from "react-router-dom"
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
} from "lucide-react"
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
import { FormField } from "@/components/forms"
import { useAuth } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"

export const ResetPasswordPage: React.FC = () => {
  const { resetPassword, isAuthenticated, isConfigured, configError } =
    useAuth()
  const { success, error: toastError } = useToast()
  const navigate = useNavigate()

  const [newPassword, setNewPassword] = React.useState("")
  const [confirmPassword, setConfirmPassword] = React.useState("")
  const [showNewPassword, setShowNewPassword] = React.useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [isResetComplete, setIsResetComplete] = React.useState(false)

  const [errors, setErrors] = React.useState<{
    newPassword?: string
    confirmPassword?: string
    form?: string
  }>({})

  const validate = (): boolean => {
    const nextErrors: {
      newPassword?: string
      confirmPassword?: string
    } = {}

    if (!newPassword) {
      nextErrors.newPassword = "New password is required."
    } else if (newPassword.length < 8) {
      nextErrors.newPassword = "Password must be at least 8 characters."
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your new password."
    } else if (confirmPassword !== newPassword) {
      nextErrors.confirmPassword = "Passwords do not match."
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
      const result = await resetPassword({ newPassword, confirmPassword })
      if (result.success) {
        setIsResetComplete(true)
        setNewPassword("")
        setConfirmPassword("")
        success("Password updated", result.message)
      } else {
        setErrors({ form: result.message })
        toastError("Password reset failed", result.message)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Card className="border-border bg-card shadow-sm">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl font-bold tracking-tight">
          Reset Password
        </CardTitle>
        <CardDescription>
          Choose a strong password for your Business ERP account.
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

          {isResetComplete && (
            <div
              role="status"
              className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2.5"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p className="font-semibold">Password updated successfully</p>
                <p className="leading-relaxed">
                  Your account credentials have been updated.
                </p>
                {isAuthenticated && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => navigate("/", { replace: true })}
                    className="h-7 text-xs"
                  >
                    Continue to Dashboard
                  </Button>
                )}
              </div>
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

          <FormField
            label="New password"
            htmlFor="reset-new-password"
            required
            error={errors.newPassword}
            helperText="Minimum 8 characters."
          >
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="reset-new-password"
                type={showNewPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Enter new password"
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value)
                  if (errors.newPassword) {
                    setErrors((p) => ({ ...p, newPassword: undefined }))
                  }
                }}
                error={Boolean(errors.newPassword)}
                disabled={isSubmitting}
                className="pl-8 pr-9"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((prev) => !prev)}
                aria-label={
                  showNewPassword ? "Hide new password" : "Show new password"
                }
                className="absolute right-2.5 top-2 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showNewPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </FormField>

          <FormField
            label="Confirm password"
            htmlFor="reset-confirm-password"
            required
            error={errors.confirmPassword}
          >
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="reset-confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value)
                  if (errors.confirmPassword) {
                    setErrors((p) => ({ ...p, confirmPassword: undefined }))
                  }
                }}
                error={Boolean(errors.confirmPassword)}
                disabled={isSubmitting}
                className="pl-8 pr-9"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={
                  showConfirmPassword
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
                className="absolute right-2.5 top-2 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                {showConfirmPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </FormField>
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
                Updating password...
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                Reset Password
              </>
            )}
          </Button>

          <Button asChild variant="ghost" size="sm" className="w-full gap-1.5">
            <Link to="/login">
              <ArrowLeft className="h-3.5 w-3.5" />
              Return to Sign In
            </Link>
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
