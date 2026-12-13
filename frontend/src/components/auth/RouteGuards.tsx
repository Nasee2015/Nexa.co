import * as React from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "@/hooks";
import type { WaytoneAuthRole } from "@/types";
import { WAYTONE_ROLE_HOME_PATH } from "@/utils";

export interface ProtectedRouteProps {
  allowedRoles?: WaytoneAuthRole[];
  children?: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  return children ? <>{children}</> : <Outlet />;
};

export const PublicRoute: React.FC<{ children?: React.ReactNode }> = () => {
  const { session } = useAuth();
  return <Navigate to={WAYTONE_ROLE_HOME_PATH[session?.role ?? "ceo"]} replace />;
};

export const RoleDashboardRedirect: React.FC = () => {
  const { session } = useAuth();
  return <Navigate to={WAYTONE_ROLE_HOME_PATH[session?.role ?? "ceo"]} replace />;
};
