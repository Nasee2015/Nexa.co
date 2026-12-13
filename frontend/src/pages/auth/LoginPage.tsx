import * as React from "react";
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import waytoneLogo from "@/assets/waytone-logo.svg";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmationAlert,
  ErrorMessage,
  Input,
  Label,
} from "@/components";
import { toast, useAuth } from "@/hooks";
import { WAYTONE_ROLE_HOME_PATH } from "@/utils";

export const LoginPage: React.FC = () => {
  const { signIn, isConfigured, configMessage, authError } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [rememberMe, setRememberMe] = React.useState(true);
  const [showPassword, setShowPassword] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (!email.trim()) {
      setErrorMessage("Email address is required.");
      return;
    }
    if (!password) {
      setErrorMessage("Password is required.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const verifiedSession = await signIn(email, password, rememberMe);
      toast.success(`Signed in as ${verifiedSession.roleLabel}`);
      navigate(WAYTONE_ROLE_HOME_PATH[verifiedSession.role], { replace: true });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Authentication failed. Please check credentials.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-secondary px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <div className="flex flex-col items-center space-y-2 text-center">
          <img
            src={waytoneLogo}
            alt="Waytone ERP Logo"
            className="h-11 w-11 rounded-lg border border-border"
          />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Waytone CRM Portal
            </h1>
            <p className="text-xs text-muted-foreground">
              Skill Development Centre · Role-Based Staff Sign In
            </p>
          </div>
        </div>

        <Card className="border-border bg-card shadow-xs">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Sign in to your account</CardTitle>
            <CardDescription>
              Access is restricted to active Waytone staff accounts authorized by administration.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {!isConfigured ? (
              <ConfirmationAlert
                tone="warning"
                title="Authentication Service Configuration"
                description={configMessage}
              />
            ) : null}

            {authError && !errorMessage ? <ErrorMessage message={authError} /> : null}
            {errorMessage ? <ErrorMessage message={errorMessage} /> : null}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email Address</Label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@waytone.org"
                    className="pl-9"
                    disabled={isSubmitting}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="login-password">Password</Label>
                  <Link
                    to="/forgot-password"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Forgot Password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="pl-9 pr-10"
                    disabled={isSubmitting}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none">
                  <Checkbox
                    id="login-remember-me"
                    checked={rememberMe}
                    onCheckedChange={(checked) => setRememberMe(checked === true)}
                    disabled={isSubmitting}
                  />
                  <span>Remember me on this device</span>
                </label>
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting || !isConfigured}>
                {isSubmitting ? "Signing In..." : "Sign In"}
              </Button>
            </form>

            <div className="flex items-start gap-2 rounded-md border border-border bg-secondary/70 p-3 text-xs text-muted-foreground">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Your dashboard and permissions are verified directly from PostgreSQL role records upon login. Public registration is disabled.
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
