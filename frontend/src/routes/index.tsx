import * as React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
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
  HomePage,
  MarketingManagerDashboardPage,
  ModulePlaceholderPage,
  NotFoundPage,
  UserManagementPage,
} from "@/pages";
import { DESIGN_SYSTEM_NAV_META, WAYTONE_NAV_ITEMS } from "./navigation";

const PLACEHOLDER_NAV_ITEMS = WAYTONE_NAV_ITEMS.filter(
  (item) => item.path !== "/" && item.key !== "crm" && item.key !== "user-management",
);

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Redirect legacy login routes straight into the ERP workspace */}
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/forgot-password" element={<Navigate to="/" replace />} />
      <Route path="/reset-password" element={<Navigate to="/" replace />} />
      <Route path="/unauthorized" element={<Navigate to="/" replace />} />

      {/* Direct Waytone ERP Application Routes (no login gate) */}
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />

        {/* Dashboards */}
        <Route path="/dashboard/ceo" element={<CeoDashboardPage />} />
        <Route path="/dashboard/marketing" element={<MarketingManagerDashboardPage />} />
        <Route path="/dashboard/counsellor" element={<CounsellorDashboardPage />} />
        <Route path="/dashboard/mentor" element={<DemoMentorDashboardPage />} />

        {/* Staff User Management */}
        <Route path="/admin/users" element={<UserManagementPage />} />

        {/* CRM & Lead Management Routes */}
        <Route path="/admissions" element={<Navigate to="/crm" replace />} />
        <Route path="/crm" element={<CrmDashboardPage />} />
        <Route path="/crm/leads" element={<CrmLeadsPage presetView="all" />} />
        <Route path="/crm/my-leads" element={<CrmLeadsPage presetView="mine" />} />
        <Route path="/crm/follow-ups" element={<CrmFollowupsPage />} />
        <Route path="/crm/demo-bookings" element={<CrmLeadsPage presetView="demo" />} />
        <Route path="/crm/converted-leads" element={<CrmLeadsPage presetView="converted" />} />
        <Route path="/crm/lost-leads" element={<CrmLeadsPage presetView="lost" />} />
        <Route path="/crm/import" element={<CrmImportPage />} />
        <Route path="/crm/faqs" element={<FaqManagementPage />} />
        <Route path="/crm/settings" element={<CrmSettingsPage />} />
        <Route path="/crm/leads/:leadId" element={<CrmLeadDetailsPage />} />

        {/* UI Design System & Future Placeholders */}
        <Route path="/overview" element={<HomePage />} />
        <Route path={DESIGN_SYSTEM_NAV_META.path} element={<DesignSystemPage />} />

        {PLACEHOLDER_NAV_ITEMS.map((item) => (
          <Route
            key={item.key}
            path={item.path}
            element={<ModulePlaceholderPage moduleConfig={item} />}
          />
        ))}

        <Route path="/404" element={<NotFoundPage />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Route>
    </Routes>
  );
};
