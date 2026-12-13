import * as React from "react"
import { Routes, Route, Navigate } from "react-router-dom"
import { Settings } from "lucide-react"

import { AppLayout } from "@/components/layout/AppLayout"
import {
  AuthLayout,
  ModuleGuard,
  ProtectedRoute,
  PublicRoute,
} from "@/components/auth"
import { useAuth } from "@/hooks/use-auth"
import { DashboardDemoPage } from "@/pages/DashboardDemoPage"
import { EmployeesPage } from "@/pages/EmployeesPage"
import { FeatureRequestsPage, ModuleManagementPage } from "@/pages/admin"
import {
  CrmDashboardPage,
  FollowupsPage,
  KanbanPipelinePage,
  LeadAssignmentPage,
  LeadSourcesSettingsPage,
  LeadsListPage,
  PipelineSettingsPage,
} from "@/modules/crm"
import {
  ClientDetailsPage,
  ClientsListPage,
  ProjectDetailsPage,
  ProjectsListPage,
  ServiceLibraryPage,
} from "@/modules/delivery"
import {
  EmployeeDashboardPage,
  ManagerDashboardPage,
  TasksWorkspacePage,
  WorkflowEnginePage,
} from "@/modules/tasks"
import {
  CeoPerformancePage,
  EmployeePerformancePage,
  LeaderboardPage,
  ManagerPerformancePage,
} from "@/modules/performance"
import { AdminHrPage, EmployeeHrPage, ManagerHrPage } from "@/modules/hr"
import {
  ClientPaymentsPage,
  ExpenseApprovalsPage,
  ExpensesPage,
  FinanceDashboardPage,
  FinanceReportsPage,
  FinanceSettingsPage,
  IncomePage,
  InvoicesPage,
  PaymentAccountsPage,
  PayrollRunsPage,
  PayslipsPage,
  QuotationsPage,
  SalaryStructuresPage,
} from "@/modules/finance"
import {
  CeoDashboardPage,
  CrmAnalyticsPage,
  ExportCenterPage,
  FinancialAnalyticsPage,
  HrAnalyticsPage,
  PerformanceAnalyticsPage,
  ProjectServiceAnalyticsPage,
  SuperAdminDashboardPage,
} from "@/modules/reports"
import {
  AutomationHistoryPage,
  AutomationSettingsPage,
  NotificationCentrePage,
  NotificationPreferencesPage,
} from "@/modules/notifications"
import {
  ClientDocumentsPage,
  CompanyDriveSettingsPage,
  DocumentCentrePage,
  EmployeeDocumentsPage,
  FinanceDocumentsPage,
  ProjectDocumentsPage,
  TaskAttachmentsPage,
} from "@/modules/documents"
import {
  BackupDashboardPage,
  BackupHistoryPage,
  BackupSettingsPage,
  ExportCentrePage,
  ExportHistoryPage,
  ImportCentrePage,
  ImportErrorReportPage,
  ImportHistoryPage,
  RestoreManagementPage,
} from "@/modules/data-ops"
import {
  CompanySecurityDashboardPage,
  SuperAdminSecurityDashboardPage,
} from "@/modules/security"
import {
  CompanyWorkspaceDashboardPage,
  SuperAdminActivityLogsPage,
  SuperAdminAddCompanyPage,
  SuperAdminAdminsPage,
  SuperAdminCompaniesPage,
  SuperAdminLayout,
  SuperAdminModuleCatalogPage,
  SuperAdminPlansPage,
  SuperAdminRealDashboardPage,
  SuperAdminRequestsPage,
  SuperAdminSystemSettingsPage,
  SuperAdminUsersPage,
} from "@/modules/super-admin"
import { PlaceholderPage } from "@/pages/PlaceholderPage"
import { NotFoundPage } from "@/pages/NotFoundPage"
import {
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  UnauthorizedPage,
} from "@/pages/auth"

const HomeDashboardEntry: React.FC = () => {
  const { user } = useAuth()
  if (user?.isPlatformAdmin) {
    return <Navigate to="/super-admin/dashboard" replace />
  }
  return <CeoDashboardPage isRootHome />
}

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route element={<PublicRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
      </Route>

      {/* Password Recovery Completion Route */}
      <Route element={<AuthLayout />}>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      {/* Unauthorized Access Route */}
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* Dedicated Platform-Level Super Admin Console (Verified platform_admins Only) */}
      <Route
        path="/super-admin"
        element={
          <ProtectedRoute requirePlatformAdmin>
            <SuperAdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/super-admin/dashboard" replace />} />
        <Route path="dashboard" element={<SuperAdminRealDashboardPage />} />
        <Route path="companies" element={<SuperAdminCompaniesPage />} />
        <Route path="companies/new" element={<SuperAdminAddCompanyPage />} />
        <Route path="users" element={<SuperAdminUsersPage />} />
        <Route path="admins" element={<SuperAdminAdminsPage />} />
        <Route path="modules" element={<SuperAdminModuleCatalogPage />} />
        <Route path="requests" element={<SuperAdminRequestsPage />} />
        <Route path="plans" element={<SuperAdminPlansPage />} />
        <Route path="activity" element={<SuperAdminActivityLogsPage />} />
        <Route path="settings" element={<SuperAdminSystemSettingsPage />} />
      </Route>

      {/* Protected ERP Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          {/* 1. Main Dashboard (Platform Admins land on /super-admin/dashboard; tenants land on company CEO overview) */}
          <Route path="/" element={<HomeDashboardEntry />} />
          <Route
            path="/company/:companyId/dashboard"
            element={<CompanyWorkspaceDashboardPage />}
          />

        {/* 2. CRM */}
        <Route
          path="/crm"
          element={
            <ModuleGuard moduleKey="crm">
              <CrmDashboardPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/crm/leads"
          element={
            <ModuleGuard moduleKey="crm">
              <LeadsListPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/crm/pipeline"
          element={
            <ModuleGuard moduleKey="crm">
              <KanbanPipelinePage />
            </ModuleGuard>
          }
        />
        <Route
          path="/crm/followups"
          element={
            <ModuleGuard moduleKey="crm">
              <FollowupsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/crm/assignments"
          element={
            <ModuleGuard moduleKey="crm">
              <LeadAssignmentPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/crm/settings/pipelines"
          element={
            <ModuleGuard moduleKey="crm">
              <PipelineSettingsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/crm/settings/sources"
          element={
            <ModuleGuard moduleKey="crm">
              <LeadSourcesSettingsPage />
            </ModuleGuard>
          }
        />

        {/* 3. Clients */}
        <Route
          path="/clients"
          element={
            <ModuleGuard moduleKey="clients">
              <ClientsListPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/clients/:clientId"
          element={
            <ModuleGuard moduleKey="clients">
              <ClientDetailsPage />
            </ModuleGuard>
          }
        />

        {/* 4. Projects */}
        <Route
          path="/projects"
          element={
            <ModuleGuard moduleKey="projects">
              <ProjectsListPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/projects/:projectId"
          element={
            <ModuleGuard moduleKey="projects">
              <ProjectDetailsPage />
            </ModuleGuard>
          }
        />

        {/* 5. Services */}
        <Route
          path="/services"
          element={
            <ModuleGuard moduleKey="services">
              <ServiceLibraryPage />
            </ModuleGuard>
          }
        />

        {/* 6. Tasks & Workflow Engine */}
        <Route
          path="/tasks"
          element={
            <ModuleGuard moduleKey="tasks">
              <TasksWorkspacePage />
            </ModuleGuard>
          }
        />
        <Route
          path="/tasks/manager"
          element={
            <ModuleGuard moduleKey="tasks">
              <ManagerDashboardPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/tasks/my-work"
          element={
            <ModuleGuard moduleKey="tasks">
              <EmployeeDashboardPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/tasks/workflows"
          element={
            <ModuleGuard moduleKey="tasks">
              <WorkflowEnginePage />
            </ModuleGuard>
          }
        />

        {/* 7. Employees */}
        <Route
          path="/employees"
          element={
            <ModuleGuard moduleKey="employees">
              <EmployeesPage />
            </ModuleGuard>
          }
        />

        {/* 8. HR, Attendance & Leave */}
        <Route
          path="/hr"
          element={
            <ModuleGuard moduleKey="hr">
              <EmployeeHrPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/hr/manager"
          element={
            <ModuleGuard moduleKey="hr">
              <ManagerHrPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/hr/admin"
          element={
            <ModuleGuard moduleKey="hr">
              <AdminHrPage />
            </ModuleGuard>
          }
        />

        {/* 9. Performance, Points, Commission & Bonus */}
        <Route
          path="/performance"
          element={
            <ModuleGuard moduleKey="performance">
              <EmployeePerformancePage />
            </ModuleGuard>
          }
        />
        <Route
          path="/performance/manager"
          element={
            <ModuleGuard moduleKey="performance">
              <ManagerPerformancePage />
            </ModuleGuard>
          }
        />
        <Route
          path="/performance/ceo"
          element={
            <ModuleGuard moduleKey="performance">
              <CeoPerformancePage />
            </ModuleGuard>
          }
        />
        <Route
          path="/performance/leaderboard"
          element={
            <ModuleGuard moduleKey="performance">
              <LeaderboardPage />
            </ModuleGuard>
          }
        />

        {/* 10. Finance */}
        <Route
          path="/finance"
          element={
            <ModuleGuard moduleKey="finance">
              <FinanceDashboardPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/finance/income"
          element={
            <ModuleGuard moduleKey="finance">
              <IncomePage />
            </ModuleGuard>
          }
        />
        <Route
          path="/finance/expenses"
          element={
            <ModuleGuard moduleKey="finance">
              <ExpensesPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/finance/expense-approvals"
          element={
            <ModuleGuard moduleKey="finance">
              <ExpenseApprovalsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/finance/invoices"
          element={
            <ModuleGuard moduleKey="finance">
              <InvoicesPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/finance/quotations"
          element={
            <ModuleGuard moduleKey="finance">
              <QuotationsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/finance/payments"
          element={
            <ModuleGuard moduleKey="finance">
              <ClientPaymentsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/finance/accounts"
          element={
            <ModuleGuard moduleKey="finance">
              <PaymentAccountsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/finance/reports"
          element={
            <ModuleGuard moduleKey="finance">
              <FinanceReportsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/finance/settings"
          element={
            <ModuleGuard moduleKey="finance">
              <FinanceSettingsPage />
            </ModuleGuard>
          }
        />

        {/* 11. Payroll */}
        <Route
          path="/payroll"
          element={
            <ModuleGuard moduleKey="payroll">
              <PayrollRunsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/payroll/structures"
          element={
            <ModuleGuard moduleKey="payroll">
              <SalaryStructuresPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/payroll/payslips"
          element={
            <ModuleGuard moduleKey="payroll">
              <PayslipsPage />
            </ModuleGuard>
          }
        />

        {/* 12. Reports, Business Analytics & CEO Dashboard */}
        <Route
          path="/reports"
          element={
            <ModuleGuard moduleKey="reports">
              <FinancialAnalyticsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/reports/ceo"
          element={
            <ModuleGuard moduleKey="reports">
              <CeoDashboardPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/reports/crm"
          element={
            <ModuleGuard moduleKey="reports">
              <CrmAnalyticsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/reports/projects"
          element={
            <ModuleGuard moduleKey="reports">
              <ProjectServiceAnalyticsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/reports/performance"
          element={
            <ModuleGuard moduleKey="reports">
              <PerformanceAnalyticsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/reports/hr"
          element={
            <ModuleGuard moduleKey="reports">
              <HrAnalyticsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/reports/exports"
          element={
            <ModuleGuard moduleKey="reports">
              <ExportCenterPage />
            </ModuleGuard>
          }
        />

        {/* 13. Documents & Google Drive Integration */}
        <Route
          path="/documents"
          element={
            <ModuleGuard moduleKey="documents">
              <DocumentCentrePage />
            </ModuleGuard>
          }
        />
        <Route
          path="/documents/drive-settings"
          element={
            <ModuleGuard moduleKey="documents">
              <CompanyDriveSettingsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/documents/clients"
          element={
            <ModuleGuard moduleKey="documents">
              <ClientDocumentsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/documents/projects"
          element={
            <ModuleGuard moduleKey="documents">
              <ProjectDocumentsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/documents/tasks"
          element={
            <ModuleGuard moduleKey="documents">
              <TaskAttachmentsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/documents/employees"
          element={
            <ModuleGuard moduleKey="documents">
              <EmployeeDocumentsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/documents/finance"
          element={
            <ModuleGuard moduleKey="documents">
              <FinanceDocumentsPage />
            </ModuleGuard>
          }
        />

        {/* Super Admin Platform Overview & Module Management */}
        <Route
          path="/admin/overview"
          element={
            <ProtectedRoute allowedRoles={["Super Admin"]}>
              <SuperAdminDashboardPage />
            </ProtectedRoute>
          }
        />

        {/* Notifications, Reminders & Automation Engine */}
        <Route
          path="/notifications"
          element={
            <ModuleGuard moduleKey="notifications">
              <NotificationCentrePage />
            </ModuleGuard>
          }
        />
        <Route
          path="/notifications/preferences"
          element={
            <ModuleGuard moduleKey="notifications">
              <NotificationPreferencesPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/notifications/automation"
          element={
            <ModuleGuard moduleKey="notifications">
              <AutomationSettingsPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/notifications/history"
          element={
            <ModuleGuard moduleKey="notifications">
              <AutomationHistoryPage />
            </ModuleGuard>
          }
        />
        <Route
          path="/admin/modules"
          element={
            <ProtectedRoute allowedRoles={["Super Admin"]}>
              <ModuleManagementPage />
            </ProtectedRoute>
          }
        />

        {/* Company Admin Feature Requests */}
        <Route
          path="/feature-requests"
          element={
            <ProtectedRoute requiredPermission="settings:manage">
              <FeatureRequestsPage />
            </ProtectedRoute>
          }
        />

        {/* Step 15.20: Import, Export, Backup & Restore Management */}
        <Route
          path="/data/import"
          element={
            <ProtectedRoute requiredPermission="settings:manage">
              <ImportCentrePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/data/import-history"
          element={
            <ProtectedRoute requiredPermission="settings:manage">
              <ImportHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/data/import-errors"
          element={
            <ProtectedRoute requiredPermission="settings:manage">
              <ImportErrorReportPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/data/export"
          element={
            <ProtectedRoute>
              <ExportCentrePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/data/export-history"
          element={
            <ProtectedRoute>
              <ExportHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/data/backups"
          element={
            <ProtectedRoute requiredPermission="settings:manage">
              <BackupDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/data/backups/history"
          element={
            <ProtectedRoute requiredPermission="settings:manage">
              <BackupHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/data/backups/restore"
          element={
            <ProtectedRoute requiredPermission="settings:manage">
              <RestoreManagementPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/data/backups/settings"
          element={
            <ProtectedRoute requiredPermission="settings:manage">
              <BackupSettingsPage />
            </ProtectedRoute>
          }
        />

        {/* Step 15.21: Audit Logs, Security Monitoring & Activity Centre */}
        <Route
          path="/security"
          element={
            <ProtectedRoute requiredPermission="settings:manage">
              <CompanySecurityDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/security/platform"
          element={
            <ProtectedRoute allowedRoles={["Super Admin"]}>
              <SuperAdminSecurityDashboardPage />
            </ProtectedRoute>
          }
        />

        {/* 14. Settings (Permission Protected) */}
        <Route
          path="/settings"
          element={
            <ProtectedRoute requiredPermission="settings:manage">
              <PlaceholderPage
                title="System & Tenant Configuration"
                subtitle="Manage enterprise entities, currencies, fiscal years, tax codes, and user roles."
                icon={Settings}
                metrics={[]}
                columns={["Config Key", "Setting Description", "Current Parameter", "Scope"]}
                sampleRecords={[]}
              />
            </ProtectedRoute>
          }
        />

        {/* UI Foundation Test Lab (Preserves Step 15.2 component showcase) */}
        <Route path="/ui-foundation" element={<DashboardDemoPage />} />

        {/* 404 Fallback */}
        <Route path="/404" element={<NotFoundPage />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
        </Route>
      </Route>
    </Routes>
  )
}
