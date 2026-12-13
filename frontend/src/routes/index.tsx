import * as React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute, PublicRoute, RoleDashboardRedirect } from "@/components";
import { MainLayout } from "@/layouts";
import {
  CeoDashboardPage,
  CounsellorDashboardPage,
  CrmDashboardPage,
  CrmFollowupsPage,
  CrmImportPage,
  CrmLeadDetailsPage,
  CrmLeadsPage,
  CrmSettingsPage,
  DemoMentorDashboardPage,
  DesignSystemPage,
  FaqManagementPage,
  ForgotPasswordPage,
  HomePage,
  LoginPage,
  MarketingManagerDashboardPage,
  ModulePlaceholderPage,
  NotFoundPage,
  ResetPasswordPage,
  UnauthorizedPage,
  UserManagementPage,
} from "@/pages";
import { DESIGN_SYSTEM_NAV_META, WAYTONE_NAV_ITEMS } from "./navigation";

const PLACEHOLDER_NAV_ITEMS = WAYTONE_NAV_ITEMS.filter(
  (item) => item.path !== "/" && item.key !== "crm" && item.key !== "user-management",
);

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route element={<PublicRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Authenticated Application Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route path="/" element={<RoleDashboardRedirect />} />

          {/* Role-Based CRM Dashboards */}
          <Route
            path="/dashboard/ceo"
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <CeoDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/marketing"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/counsellor"
            element={
              <ProtectedRoute allowedRoles={["academic_counsellor"]}>
                <CounsellorDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/mentor"
            element={
              <ProtectedRoute allowedRoles={["demo_mentor"]}>
                <DemoMentorDashboardPage />
              </ProtectedRoute>
            }
          />

          {/* Staff User Management (CEO Only) */}
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <UserManagementPage />
              </ProtectedRoute>
            }
          />

          {/* Role-Scoped CRM Routes */}
          <Route path="/admissions" element={<Navigate to="/crm" replace />} />
          <Route
            path="/crm"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <CrmDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/leads"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <CrmLeadsPage presetView="all" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/my-leads"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager", "academic_counsellor"]}>
                <CrmLeadsPage presetView="mine" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/follow-ups"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager", "academic_counsellor"]}>
                <CrmFollowupsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/demo-bookings"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager", "academic_counsellor"]}>
                <CrmLeadsPage presetView="demo" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/converted-leads"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <CrmLeadsPage presetView="converted" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/lost-leads"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <CrmLeadsPage presetView="lost" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/import"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <CrmImportPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/faqs"
            element={
              <ProtectedRoute
                allowedRoles={["ceo", "marketing_manager", "academic_counsellor", "demo_mentor"]}
              >
                <FaqManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/settings"
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <CrmSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/leads/:leadId"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager", "academic_counsellor"]}>
                <CrmLeadDetailsPage />
              </ProtectedRoute>
            }
          />

          {/* Design System & Future CEO Placeholders */}
          <Route
            path="/overview"
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <HomePage />
              </ProtectedRoute>
            }
          />
          <Route
            path={DESIGN_SYSTEM_NAV_META.path}
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <DesignSystemPage />
              </ProtectedRoute>
            }
          />

          {PLACEHOLDER_NAV_ITEMS.map((item) => (
            <Route
              key={item.key}
              path={item.path}
              element={
                <ProtectedRoute allowedRoles={["ceo"]}>
                  <ModulePlaceholderPage moduleConfig={item} />
                </ProtectedRoute>
              }
            />
          ))}

          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route path="/404" element={<NotFoundPage />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Route>
      </Route>
    </Routes>
  );
};
