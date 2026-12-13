import * as React from "react";
import { ArrowLeft, Mail } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorMessage,
  Input,
  Label,
  SuccessMessage,
} from "@/components";
import { requestPasswordResetEmail } from "@/services";
import { normalizeErrorMessage, validateEmail, validateRequired } from "@/utils";

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const reqErr = validateRequired("Email address")(email);
    const emailErr = validateEmail("Email")(email);
    if (reqErr || emailErr) {
      setError(reqErr || emailErr);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await requestPasswordResetEmail(email, `${window.location.origin}/reset-password`);
      setSent(true);
    } catch (err) {
      setError(normalizeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary px-4 py-10">
      <Card className="w-full max-w-md border-border bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-lg">Reset Staff Password</CardTitle>
          <CardDescription>
            Enter your registered Waytone email to receive a password reset link.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error ? <ErrorMessage message={error} /> : null}
          {sent ? (
            <SuccessMessage message="If an authorized account matches that email, a reset link has been sent." />
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="forgot-email">Email Address</Label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@waytone.org"
                  className="pl-9"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "Sending Reset Link..." : "Send Reset Link"}
            </Button>
          </form>

          <Button asChild variant="ghost" size="sm" className="w-full gap-1.5">
            <Link to="/login">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Sign In
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};
