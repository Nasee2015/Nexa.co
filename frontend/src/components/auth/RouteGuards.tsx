import * as React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { LoadingState } from "@/components/common/LoadingState";
import { useAuth } from "@/hooks";
import type { WaytoneAuthRole } from "@/types";
import { WAYTONE_ROLE_HOME_PATH } from "@/utils";

export interface ProtectedRouteProps {
  allowedRoles?: WaytoneAuthRole[];
  children?: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles,
  children,
}) => {
  const { session, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="mx-auto flex min-h-screen max-w-3xl items-center justify-center p-6">
        <LoadingState
          label="Verifying authenticated staff session..."
          rows={4}
          className="w-full"
        />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(session.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};

export const PublicRoute: React.FC<{ children?: React.ReactNode }> = ({
  children,
}) => {
  const { session, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md items-center justify-center p-6">
        <LoadingState label="Checking session..." rows={3} className="w-full" />
      </div>
    );
  }

  if (session) {
    return <Navigate to={WAYTONE_ROLE_HOME_PATH[session.role]} replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};

export const RoleDashboardRedirect: React.FC = () => {
  const { session } = useAuth();
  if (!session) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={WAYTONE_ROLE_HOME_PATH[session.role]} replace />;
};
