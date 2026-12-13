import * as React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { MainLayout } from "@/layouts";
import {
  CrmDashboardPage,
  CrmFollowupsPage,
  CrmImportPage,
  CrmLeadDetailsPage,
  CrmLeadsPage,
  CrmSettingsPage,
  DesignSystemPage,
  HomePage,
  ModulePlaceholderPage,
  NotFoundPage,
} from "@/pages";
import { DESIGN_SYSTEM_NAV_META, WAYTONE_NAV_ITEMS } from "./navigation";

const PLACEHOLDER_NAV_ITEMS = WAYTONE_NAV_ITEMS.filter(
  (item) => item.path !== "/" && item.key !== "crm",
);

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path={DESIGN_SYSTEM_NAV_META.path} element={<DesignSystemPage />} />

        {/* CRM & Lead Management Routes (replaces Admissions) */}
        <Route path="/admissions" element={<Navigate to="/crm" replace />} />
        <Route path="/crm" element={<CrmDashboardPage />} />
        <Route path="/crm/leads" element={<CrmLeadsPage presetView="all" />} />
        <Route path="/crm/my-leads" element={<CrmLeadsPage presetView="mine" />} />
        <Route path="/crm/follow-ups" element={<CrmFollowupsPage />} />
        <Route path="/crm/demo-bookings" element={<CrmLeadsPage presetView="demo" />} />
        <Route path="/crm/converted-leads" element={<CrmLeadsPage presetView="converted" />} />
        <Route path="/crm/lost-leads" element={<CrmLeadsPage presetView="lost" />} />
        <Route path="/crm/import" element={<CrmImportPage />} />
        <Route path="/crm/settings" element={<CrmSettingsPage />} />
        <Route path="/crm/leads/:leadId" element={<CrmLeadDetailsPage />} />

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
