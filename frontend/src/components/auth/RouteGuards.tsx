import * as React from "react";
import { Navigate, Outlet } from "react-router-dom";
import type { WaytoneAuthRole } from "@/types";

export interface ProtectedRouteProps {
  allowedRoles?: WaytoneAuthRole[];
  children?: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  return children ? <>{children}</> : <Outlet />;
};

export const PublicRoute: React.FC<{ children?: React.ReactNode }> = () => {
  return <Navigate to="/" replace />;
};

export const RoleDashboardRedirect: React.FC = () => {
  return <Navigate to="/" replace />;
};
