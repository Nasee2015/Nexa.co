import * as React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute, PublicRoute, RoleDashboardRedirect } from "@/components";
import { MainLayout } from "@/layouts";
import {
  CeoDashboardPage,
  CounsellorDashboardPage,
  CrmDashboardPage,
  CrmDataSourcesPage,
  CrmFollowupsPage,
  CrmImportPage,
  CrmLeadDetailsPage,
  CrmLeadsPage,
  CrmSettingsPage,
  CrmStudentsPage,
  DemoMentorDashboardPage,
  DesignSystemPage,
  FaqManagementPage,
  ForgotPasswordPage,
  HomePage,
  LoginPage,
  MarketingManagerDashboardPage,
  NotFoundPage,
  ResetPasswordPage,
  UnauthorizedPage,
  UserManagementPage,
} from "@/pages";
import { DESIGN_SYSTEM_NAV_META } from "./navigation";

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route element={<PublicRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* Authenticated Waytone CRM Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route path="/" element={<RoleDashboardRedirect />} />

          {/* Role Dashboards */}
          <Route
            path="/dashboard/ceo"
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <CeoDashboardPage section="overview" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ceo/lead-status"
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <CeoDashboardPage section="lead-status" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ceo/delete-approvals"
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <CeoDashboardPage section="delete-approvals" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ceo/audit-ledger"
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <CeoDashboardPage section="audit-ledger" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ceo/activity-history"
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <CeoDashboardPage section="activity-history" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/marketing"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="overview" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/marketing/activity-graph"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="activity-graph" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/marketing/team"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="team" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/marketing/leads"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="leads" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/marketing/lead-assignment"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="lead-assignment" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/marketing/work-assignments"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="work-assignments" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/marketing/calls"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="calls" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/marketing/follow-ups"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="follow-ups" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/marketing/reports"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="reports" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/marketing/staff-comparison"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="staff-comparison" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/marketing/leaderboard"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="leaderboard" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/marketing/profile"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="profile" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/counsellor"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="overview" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/my-leads"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="my-leads" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/grab-leads"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="grab-leads" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/available-leads"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="available-leads" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/add-lead"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="add-lead" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/to-call"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="to-call" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/follow-ups"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="follow-ups" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/vacation"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="vacation-data" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/demos"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="demos" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/admissions"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="admissions" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/reports"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="reports" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/points"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="points" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/revenue"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="revenue" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/scoreboard"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="scoreboard" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/faq-search"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="faq-search" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/ask-question"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="ask-question" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/profile"
            element={
              <ProtectedRoute allowedRoles={["ceo", "academic_counsellor"]}>
                <CounsellorDashboardPage section="profile" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/dashboard/mentor"
            element={
              <ProtectedRoute allowedRoles={["ceo", "demo_mentor"]}>
                <DemoMentorDashboardPage section="overview" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mentor/demos"
            element={
              <ProtectedRoute allowedRoles={["ceo", "demo_mentor"]}>
                <DemoMentorDashboardPage section="students" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mentor/grab-demos"
            element={
              <ProtectedRoute allowedRoles={["ceo", "demo_mentor"]}>
                <DemoMentorDashboardPage section="grab-demos" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mentor/student-status"
            element={
              <ProtectedRoute allowedRoles={["ceo", "demo_mentor"]}>
                <DemoMentorDashboardPage section="student-status" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mentor/schedule"
            element={
              <ProtectedRoute allowedRoles={["ceo", "demo_mentor"]}>
                <DemoMentorDashboardPage section="schedule" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mentor/reports"
            element={
              <ProtectedRoute allowedRoles={["ceo", "demo_mentor"]}>
                <DemoMentorDashboardPage section="reports" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mentor/performance"
            element={
              <ProtectedRoute allowedRoles={["ceo", "demo_mentor"]}>
                <DemoMentorDashboardPage section="performance" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mentor/points"
            element={
              <ProtectedRoute allowedRoles={["ceo", "demo_mentor"]}>
                <DemoMentorDashboardPage section="points" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mentor/leaderboard"
            element={<Navigate to="/dashboard/mentor" replace />}
          />
          <Route
            path="/mentor/profile"
            element={
              <ProtectedRoute allowedRoles={["ceo", "demo_mentor"]}>
                <DemoMentorDashboardPage section="profile" />
              </ProtectedRoute>
            }
          />

          {/* Staff, Team, Performance & Reports */}
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <UserManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/performance"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="staff-comparison" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <MarketingManagerDashboardPage section="reports" />
              </ProtectedRoute>
            }
          />

          {/* CRM Core Modules */}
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
            path="/crm/students"
            element={
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
                <CrmStudentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/crm/data-sources"
            element={
              <ProtectedRoute allowedRoles={["ceo"]}>
                <CrmDataSourcesPage />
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
              <ProtectedRoute allowedRoles={["ceo", "marketing_manager"]}>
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

          {/* Overview & UI Design System */}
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

          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route path="/404" element={<NotFoundPage />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Route>
      </Route>
    </Routes>
  );
};
