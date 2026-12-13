import * as React from "react";
import { ShieldAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components";
import { useAuth } from "@/hooks";
import { WAYTONE_ROLE_HOME_PATH } from "@/utils";

export const UnauthorizedPage: React.FC = () => {
  const { session } = useAuth();
  const returnPath = session ? WAYTONE_ROLE_HOME_PATH[session.role] : "/login";

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <Card className="w-full max-w-md border-border bg-card text-center shadow-xs">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <CardTitle>Access Denied</CardTitle>
          <CardDescription>
            {session
              ? `Your role (${session.roleLabel}) does not have permission to access this page.`
              : "Authentication is required to view this resource."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild size="sm">
            <Link to={returnPath}>
              {session ? "Return to My Dashboard" : "Go to Login"}
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};
