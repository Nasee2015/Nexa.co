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
  NotFoundPage,
  UserManagementPage,
} from "@/pages";
import { DESIGN_SYSTEM_NAV_META } from "./navigation";

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Legacy auth & removed ERP paths route cleanly back to active CRM */}
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/forgot-password" element={<Navigate to="/" replace />} />
      <Route path="/reset-password" element={<Navigate to="/" replace />} />
      <Route path="/unauthorized" element={<Navigate to="/" replace />} />

      {/* Direct Waytone CRM Routes */}
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />

        {/* Role Dashboards */}
        <Route path="/dashboard/ceo" element={<CeoDashboardPage />} />
        <Route path="/dashboard/marketing" element={<MarketingManagerDashboardPage section="overview" />} />
        <Route path="/marketing/team" element={<MarketingManagerDashboardPage section="team" />} />
        <Route path="/marketing/leads" element={<MarketingManagerDashboardPage section="leads" />} />
        <Route path="/marketing/lead-assignment" element={<MarketingManagerDashboardPage section="lead-assignment" />} />
        <Route path="/marketing/work-assignments" element={<MarketingManagerDashboardPage section="work-assignments" />} />
        <Route path="/marketing/calls" element={<MarketingManagerDashboardPage section="calls" />} />
        <Route path="/marketing/follow-ups" element={<MarketingManagerDashboardPage section="follow-ups" />} />
        <Route path="/marketing/reports" element={<MarketingManagerDashboardPage section="reports" />} />
        <Route path="/marketing/staff-comparison" element={<MarketingManagerDashboardPage section="staff-comparison" />} />
        <Route path="/marketing/leaderboard" element={<MarketingManagerDashboardPage section="leaderboard" />} />
        <Route path="/marketing/profile" element={<MarketingManagerDashboardPage section="profile" />} />
        <Route path="/dashboard/counsellor" element={<CounsellorDashboardPage section="overview" />} />
        <Route path="/counsellor/my-leads" element={<CounsellorDashboardPage section="my-leads" />} />
        <Route path="/counsellor/grab-leads" element={<CounsellorDashboardPage section="grab-leads" />} />
        <Route path="/counsellor/available-leads" element={<CounsellorDashboardPage section="available-leads" />} />
        <Route path="/counsellor/add-lead" element={<CounsellorDashboardPage section="add-lead" />} />
        <Route path="/counsellor/to-call" element={<CounsellorDashboardPage section="to-call" />} />
        <Route path="/counsellor/follow-ups" element={<CounsellorDashboardPage section="follow-ups" />} />
        <Route path="/counsellor/demos" element={<CounsellorDashboardPage section="demos" />} />
        <Route path="/counsellor/admissions" element={<CounsellorDashboardPage section="admissions" />} />
        <Route path="/counsellor/reports" element={<CounsellorDashboardPage section="reports" />} />
        <Route path="/counsellor/points" element={<CounsellorDashboardPage section="points" />} />
        <Route path="/counsellor/scoreboard" element={<CounsellorDashboardPage section="scoreboard" />} />
        <Route path="/counsellor/faq-search" element={<CounsellorDashboardPage section="faq-search" />} />
        <Route path="/counsellor/ask-question" element={<CounsellorDashboardPage section="ask-question" />} />
        <Route path="/counsellor/profile" element={<CounsellorDashboardPage section="profile" />} />
        <Route path="/dashboard/mentor" element={<DemoMentorDashboardPage section="overview" />} />
        <Route path="/mentor/demos" element={<DemoMentorDashboardPage section="students" />} />
        <Route path="/mentor/schedule" element={<DemoMentorDashboardPage section="schedule" />} />
        <Route path="/mentor/reports" element={<DemoMentorDashboardPage section="reports" />} />
        <Route path="/mentor/performance" element={<DemoMentorDashboardPage section="performance" />} />
        <Route path="/mentor/points" element={<DemoMentorDashboardPage section="points" />} />
        <Route path="/mentor/leaderboard" element={<DemoMentorDashboardPage section="leaderboard" />} />
        <Route path="/mentor/profile" element={<DemoMentorDashboardPage section="profile" />} />

        {/* Staff, Team, Performance & Reports */}
        <Route path="/admin/users" element={<UserManagementPage />} />
        <Route path="/performance" element={<CeoDashboardPage />} />
        <Route path="/reports" element={<MarketingManagerDashboardPage />} />

        {/* CRM Core Modules */}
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

        {/* Overview & UI Design System */}
        <Route path="/overview" element={<HomePage />} />
        <Route path={DESIGN_SYSTEM_NAV_META.path} element={<DesignSystemPage />} />

        <Route path="/404" element={<NotFoundPage />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Route>
    </Routes>
  );
};
