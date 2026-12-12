import * as React from "react"
import { Link } from "react-router-dom"
import { ArrowLeft, CheckCircle2, Loader2, MailCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { EmailInput } from "@/components/forms"
import { useAuth } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"

export const ForgotPasswordPage: React.FC = () => {
  const { requestPasswordReset } = useAuth()
  const { success, error: toastError } = useToast()

  const [email, setEmail] = React.useState("")
  const [emailError, setEmailError] = React.useState<string | undefined>()
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setFeedback(null)

    if (!email.trim()) {
      setEmailError("Email address is required.")
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setEmailError("Please enter a valid email address.")
      return
    }

    setEmailError(undefined)
    setIsSubmitting(true)

    try {
      const result = await requestPasswordReset(email)
      if (result.success) {
        setFeedback({ type: "success", message: result.message })
        success("Reset Request Recorded (Mock)", result.message)
      } else {
        setFeedback({ type: "error", message: result.message })
        toastError("Invalid request", result.message)
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Card className="border-border bg-card shadow-sm">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl font-bold tracking-tight">
          Forgot your password?
        </CardTitle>
        <CardDescription>
          Enter your work email address to preview the password recovery request flow.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit} noValidate>
        <CardContent className="space-y-4">
          {feedback && (
            <div
              role="status"
              className={`rounded-md border px-3.5 py-3 text-xs flex items-start gap-2.5 ${
                feedback.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}
            >
              {feedback.type === "success" && (
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1.5">
                <p className="leading-relaxed">{feedback.message}</p>
                {feedback.type === "success" && (
                  <Link
                    to="/reset-password"
                    className="inline-block font-semibold underline hover:opacity-80"
                  >
                    Preview Reset Password Page &rarr;
                  </Link>
                )}
              </div>
            </div>
          )}

          <EmailInput
            label="Work email address"
            required
            autoComplete="email"
            placeholder="name@company.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              if (emailError) setEmailError(undefined)
            }}
            error={emailError}
            disabled={isSubmitting}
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
                Sending instructions...
              </>
            ) : (
              <>
                <MailCheck className="h-4 w-4" />
                Send Reset Instructions
              </>
            )}
          </Button>

          <Button asChild variant="ghost" size="sm" className="w-full gap-1.5">
            <Link to="/login">
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Sign In
            </Link>
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
