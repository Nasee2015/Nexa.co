import * as React from "react"
import { Routes, Route, Navigate } from "react-router-dom"
import {
  BarChart3,
  CalendarCheck,
  CheckSquare,
  DollarSign,
  Files,
  FolderKanban,
  Receipt,
  Settings,
  Target,
  TrendingUp,
  Users,
  Wrench,
} from "lucide-react"

import { AppLayout } from "@/components/layout/AppLayout"
import { AuthLayout, ProtectedRoute, PublicRoute } from "@/components/auth"
import { DashboardPage } from "@/pages/DashboardPage"
import { DashboardDemoPage } from "@/pages/DashboardDemoPage"
import { EmployeesPage } from "@/pages/EmployeesPage"
import { PlaceholderPage } from "@/pages/PlaceholderPage"
import { NotFoundPage } from "@/pages/NotFoundPage"
import {
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  UnauthorizedPage,
} from "@/pages/auth"

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route element={<PublicRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Route>
      </Route>

      {/* Unauthorized Access Route */}
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      {/* Protected ERP Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          {/* 1. Main Dashboard */}
          <Route path="/" element={<DashboardPage />} />

        {/* 2. CRM */}
        <Route
          path="/crm"
          element={
            <PlaceholderPage
              title="CRM & Pipeline Management"
              subtitle="Manage prospects, conversion funnels, deals, and sales pipelines."
              icon={Target}
              metrics={[
                { label: "Active Deals", value: "84", badge: "$1.4M Value", badgeVariant: "success" },
                { label: "Avg Deal Size", value: "$16,800", badge: "Multi-Currency", badgeVariant: "info" },
                { label: "Win Ratio", value: "34.2%", badge: "+4.1% MoM", badgeVariant: "default" },
                { label: "Pending Proposals", value: "19", badge: "Action Required", badgeVariant: "warning" },
              ]}
              columns={["Lead ID", "Company / Contact", "Deal Value & Stage", "Status"]}
              sampleRecords={[
                { id: "1", primary: "LEAD-2026-001", secondary: "Nordic Logistics Corp", tertiary: "$120,000 • Discovery Call", status: "Qualified", statusVariant: "info" },
                { id: "2", primary: "LEAD-2026-002", secondary: "AeroTech Aerospace Inc", tertiary: "$340,000 • Proposal Sent", status: "In Review", statusVariant: "warning" },
                { id: "3", primary: "LEAD-2026-003", secondary: "Horizon Green Energy", tertiary: "$85,000 • Contract Draft", status: "Negotiation", statusVariant: "default" },
                { id: "4", primary: "LEAD-2026-004", secondary: "KPMG Advisory Partner", tertiary: "$210,000 • Closed Won", status: "Won", statusVariant: "success" },
              ]}
            />
          }
        />

        {/* 3. Clients */}
        <Route
          path="/clients"
          element={
            <PlaceholderPage
              title="Client & Customer Registry"
              subtitle="Directory of corporate customers, billing profiles, and contract history."
              icon={Users}
              metrics={[
                { label: "Total Accounts", value: "312", badge: "Verified", badgeVariant: "success" },
                { label: "Enterprise Retainers", value: "48", badge: "Active SLA", badgeVariant: "info" },
                { label: "Overdue Balance", value: "$4,200", badge: "Low Risk", badgeVariant: "warning" },
                { label: "Net Satisfaction", value: "98.4%", badge: "NPS Tier 1", badgeVariant: "success" },
              ]}
              columns={["Client Code", "Organization Name", "Primary Industry", "Account Status"]}
              sampleRecords={[
                { id: "1", primary: "CLI-901", secondary: "BioHealth Global Ltd", tertiary: "Healthcare & Pharmaceuticals", status: "Tier 1 Enterprise", statusVariant: "success" },
                { id: "2", primary: "CLI-902", secondary: "Apex EU Transport B.V.", tertiary: "Freight & Customs Brokerage", status: "Inter-Company", statusVariant: "default" },
                { id: "3", primary: "CLI-903", secondary: "Vanguard Media Networks", tertiary: "Broadcasting & Telecom", status: "Active Retainer", statusVariant: "info" },
                { id: "4", primary: "CLI-904", secondary: "Starlight Financial GmbH", tertiary: "Banking & Asset Management", status: "KYC Verified", statusVariant: "success" },
              ]}
            />
          }
        />

        {/* 4. Projects */}
        <Route
          path="/projects"
          element={
            <PlaceholderPage
              title="Project Portfolio Management"
              subtitle="Track milestones, team allocation, deliverables, and commercial engagements."
              icon={FolderKanban}
              metrics={[
                { label: "Active Engagements", value: "38", badge: "In Progress", badgeVariant: "info" },
                { label: "On Track Ratio", value: "91%", badge: "Green Status", badgeVariant: "success" },
                { label: "Billable Utilization", value: "84.5%", badge: "+3.2% vs target", badgeVariant: "default" },
                { label: "Milestones Due", value: "7", badge: "This Week", badgeVariant: "warning" },
              ]}
              columns={["Project Code", "Engagement Title", "Budget / Dept", "Health Status"]}
              sampleRecords={[
                { id: "1", primary: "PRJ-2026-101", secondary: "Cloud Migration & SAP Sync", tertiary: "$140,000 • IT Systems", status: "On Track", statusVariant: "success" },
                { id: "2", primary: "PRJ-2026-102", secondary: "Global Supply Chain Modernization", tertiary: "$320,000 • Logistics", status: "Milestone Due", statusVariant: "warning" },
                { id: "3", primary: "PRJ-2026-103", secondary: "Consolidated Financial Portal", tertiary: "$95,000 • Finance", status: "In Testing", statusVariant: "info" },
                { id: "4", primary: "PRJ-2026-104", secondary: "Multi-Jurisdiction Tax Engine", tertiary: "$210,000 • Legal & Tax", status: "Deployment", statusVariant: "default" },
              ]}
            />
          }
        />

        {/* 5. Services */}
        <Route
          path="/services"
          element={
            <PlaceholderPage
              title="Service Catalog & Rates"
              subtitle="Commercial service definitions, hourly rate cards, and billing structures."
              icon={Wrench}
              metrics={[
                { label: "Catalog Offerings", value: "24", badge: "Standardized", badgeVariant: "default" },
                { label: "Avg Hourly Rate", value: "$185/hr", badge: "Blended", badgeVariant: "info" },
                { label: "Fixed Fee Packages", value: "12", badge: "Packaged", badgeVariant: "secondary" },
                { label: "Active SLAs", value: "42", badge: "99.9% Uptime", badgeVariant: "success" },
              ]}
              columns={["Service SKU", "Service Description", "Rate Structure", "Availability"]}
              sampleRecords={[
                { id: "1", primary: "SRV-IT-01", secondary: "Enterprise Architecture Consulting", tertiary: "$250 / hr • Senior Partner", status: "Available", statusVariant: "success" },
                { id: "2", primary: "SRV-IT-02", secondary: "Cloud DevOps & Kubernetes Support", tertiary: "$180 / hr • Dedicated Team", status: "Available", statusVariant: "success" },
                { id: "3", primary: "SRV-FIN-01", secondary: "Inter-Company Tax Harmonization", tertiary: "$300 / hr • Specialist Advisory", status: "High Demand", statusVariant: "warning" },
                { id: "4", primary: "SRV-OPS-01", secondary: "24/7 Infrastructure Monitoring", tertiary: "$4,500 / mo • Fixed Retainer", status: "Active SLA", statusVariant: "info" },
              ]}
            />
          }
        />

        {/* 6. Tasks */}
        <Route
          path="/tasks"
          element={
            <PlaceholderPage
              title="Task Management & Workflows"
              subtitle="Operational task tracking, cross-department workflows, and sprint boards."
              icon={CheckSquare}
              metrics={[
                { label: "Pending Tasks", value: "127", badge: "14 High Priority", badgeVariant: "warning" },
                { label: "Completed Today", value: "31", badge: "+12 vs avg", badgeVariant: "success" },
                { label: "Assigned Users", value: "64", badge: "Active Sprints", badgeVariant: "info" },
                { label: "Overdue Items", value: "2", badge: "Escalated", badgeVariant: "destructive" },
              ]}
              columns={["Task Ref", "Task Title", "Project / Assignee", "Priority"]}
              sampleRecords={[
                { id: "1", primary: "TSK-881", secondary: "Complete Year-End Ledger Audit", tertiary: "Finance • Elena Rostova", status: "Critical", statusVariant: "destructive" },
                { id: "2", primary: "TSK-882", secondary: "Review Subsidiary Tax Submissions", tertiary: "Compliance • Tax Advisory", status: "High Priority", statusVariant: "warning" },
                { id: "3", primary: "TSK-883", secondary: "Deploy SSL Certificate Rotations", tertiary: "IT • David Martinez", status: "Medium", statusVariant: "info" },
                { id: "4", primary: "TSK-884", secondary: "Distribute Q1 All-Hands Agenda", tertiary: "Executive • Alexander Vance", status: "Low", statusVariant: "secondary" },
              ]}
            />
          }
        />

        {/* 7. Employees */}
        <Route path="/employees" element={<EmployeesPage />} />

        {/* 8. HR & Attendance */}
        <Route
          path="/hr"
          element={
            <PlaceholderPage
              title="HR & Attendance Tracking"
              subtitle="Attendance records, shift schedules, leave requests, and timesheet approvals."
              icon={CalendarCheck}
              metrics={[
                { label: "Present Today", value: "96.2%", badge: "179 Present", badgeVariant: "success" },
                { label: "On Annual Leave", value: "7", badge: "Approved", badgeVariant: "info" },
                { label: "Pending Leave Requests", value: "4", badge: "Requires Review", badgeVariant: "warning" },
                { label: "Timesheet Compliance", value: "99.1%", badge: "Current Period", badgeVariant: "default" },
              ]}
              columns={["Log ID", "Employee", "Shift / Event", "Attendance Status"]}
              sampleRecords={[
                { id: "1", primary: "ATT-2026-901", secondary: "Michael Chang • Senior DevOps", tertiary: "09:00 - 18:00 • In Office", status: "On Time", statusVariant: "success" },
                { id: "2", primary: "ATT-2026-902", secondary: "Claire DuPont • Legal Counsel", tertiary: "Remote Work • Paris Branch", status: "Logged In", statusVariant: "info" },
                { id: "3", primary: "ATT-2026-903", secondary: "Robert Sterling • Senior Controller", tertiary: "Medical Leave • 2 Days", status: "Approved Leave", statusVariant: "warning" },
                { id: "4", primary: "ATT-2026-904", secondary: "Emily Zhang • Product Strategist", tertiary: "09:15 - 18:00 • Headquarters", status: "Present", statusVariant: "success" },
              ]}
            />
          }
        />

        {/* 9. Performance */}
        <Route
          path="/performance"
          element={
            <PlaceholderPage
              title="Performance & Appraisals"
              subtitle="Quarterly performance evaluations, OKR metrics, and competency scorecards."
              icon={TrendingUp}
              metrics={[
                { label: "Review Cycle", value: "Q4-2026", badge: "In Progress", badgeVariant: "info" },
                { label: "Reviews Completed", value: "78%", badge: "145 of 186", badgeVariant: "success" },
                { label: "High Performers", value: "32", badge: "Top Tier", badgeVariant: "default" },
                { label: "Pending Peer Reviews", value: "21", badge: "Due this Friday", badgeVariant: "warning" },
              ]}
              columns={["Cycle Code", "Employee Evaluated", "Department Scope", "Appraisal Phase"]}
              sampleRecords={[
                { id: "1", primary: "REV-Q4-01", secondary: "David Martinez (IT Lead)", tertiary: "IT Infrastructure & Cloud", status: "Manager Review", statusVariant: "info" },
                { id: "2", primary: "REV-Q4-02", secondary: "Elena Rostova (CFO)", tertiary: "Executive & Finance", status: "Completed", statusVariant: "success" },
                { id: "3", primary: "REV-Q4-03", secondary: "Marcus Brody (Logistics)", tertiary: "Supply Operations", status: "Peer Feedback", statusVariant: "warning" },
                { id: "4", primary: "REV-Q4-04", secondary: "Sarah Jenkins (VP Sales)", tertiary: "Commercial Growth", status: "Self-Review", statusVariant: "secondary" },
              ]}
            />
          }
        />

        {/* 10. Finance */}
        <Route
          path="/finance"
          element={
            <PlaceholderPage
              title="Financial Accounting & Ledger"
              subtitle="General ledger, multi-currency charts of accounts, payables, and receivables."
              icon={DollarSign}
              metrics={[
                { label: "Operating Cash", value: "$4.82M", badge: "Consolidated", badgeVariant: "success" },
                { label: "Accounts Receivable", value: "$612,400", badge: "DSO: 28 Days", badgeVariant: "info" },
                { label: "Accounts Payable", value: "$284,100", badge: "Scheduled", badgeVariant: "warning" },
                { label: "Fiscal Variance", value: "+3.4%", badge: "Under Budget", badgeVariant: "default" },
              ]}
              columns={["Voucher Ref", "Transaction Narration", "Amount & Currency", "Ledger Status"]}
              sampleRecords={[
                { id: "1", primary: "GL-2026-4401", secondary: "Enterprise Cloud Hosting Q4", tertiary: "$38,400.00 • Apex Holdings", status: "Posted", statusVariant: "success" },
                { id: "2", primary: "GL-2026-4402", secondary: "Inter-Company Fleet Settlement", tertiary: "€124,500.00 • APEX-EU", status: "Reconciled", statusVariant: "default" },
                { id: "3", primary: "GL-2026-4403", secondary: "Tax Provisioning Reserve Q4", tertiary: "$85,000.00 • APEX-TECH", status: "Accrued", statusVariant: "warning" },
                { id: "4", primary: "GL-2026-4404", secondary: "Client Retainer BioHealth Inv #99", tertiary: "$45,000.00 • APEX-HQ", status: "Received", statusVariant: "success" },
              ]}
            />
          }
        />

        {/* 11. Payroll */}
        <Route
          path="/payroll"
          element={
            <PlaceholderPage
              title="Payroll & Compensation"
              subtitle="Salary batches, statutory deductions, benefits administration, and tax slips."
              icon={Receipt}
              metrics={[
                { label: "Monthly Gross Pay", value: "$1.12M", badge: "November 2026", badgeVariant: "default" },
                { label: "Tax & Benefits Withheld", value: "$342,000", badge: "Compliant", badgeVariant: "info" },
                { label: "Active Payees", value: "186", badge: "100% Verified", badgeVariant: "success" },
                { label: "Batch Status", value: "Approved", badge: "Disbursement Ready", badgeVariant: "success" },
              ]}
              columns={["Batch ID", "Pay Period & Group", "Total Disbursement", "Payroll State"]}
              sampleRecords={[
                { id: "1", primary: "PAY-2026-11A", secondary: "November Executive & Management", tertiary: "$310,000.00 • US Entities", status: "Approved", statusVariant: "success" },
                { id: "2", primary: "PAY-2026-11B", secondary: "November Engineering & Operations", tertiary: "€480,000.00 • EU Entities", status: "Processing", statusVariant: "info" },
                { id: "3", primary: "PAY-2026-11C", secondary: "November Specialist Contractors", tertiary: "$124,000.00 • Global", status: "Scheduled", statusVariant: "warning" },
                { id: "4", primary: "PAY-2026-10Z", secondary: "October Finalized Disbursement", tertiary: "$1,090,000.00 • All Entities", status: "Reconciled", statusVariant: "default" },
              ]}
            />
          }
        />

        {/* 12. Reports */}
        <Route
          path="/reports"
          element={
            <PlaceholderPage
              title="Enterprise Reports & BI"
              subtitle="Executive BI dashboards, balance sheets, cashflow reports, and statutory filings."
              icon={BarChart3}
              metrics={[
                { label: "Generated Reports", value: "148", badge: "Automated", badgeVariant: "success" },
                { label: "Scheduled Deliveries", value: "16", badge: "Weekly / Monthly", badgeVariant: "info" },
                { label: "Audit Readiness", value: "100%", badge: "GAAP / IFRS", badgeVariant: "default" },
                { label: "Consolidation Latency", value: "< 2 mins", badge: "High Velocity", badgeVariant: "success" },
              ]}
              columns={["Report ID", "Document Title", "Frequency / Scope", "Format"]}
              sampleRecords={[
                { id: "1", primary: "RPT-CONSOL-01", secondary: "Consolidated Profit & Loss Statement", tertiary: "Monthly • All Subsidiaries", status: "PDF & XLSX", statusVariant: "success" },
                { id: "2", primary: "RPT-TAX-04", secondary: "Statutory VAT & Indirect Tax Schedule", tertiary: "Quarterly • European Union", status: "Verified", statusVariant: "default" },
                { id: "3", primary: "RPT-OPS-12", secondary: "Departmental Burn Rate & Budget Variance", tertiary: "Weekly • Operations", status: "Interactive BI", statusVariant: "info" },
                { id: "4", primary: "RPT-HR-08", secondary: "Annualized Headcount & Retention Matrix", tertiary: "Annual • HR Leadership", status: "Draft Ready", statusVariant: "warning" },
              ]}
            />
          }
        />

        {/* 13. Documents */}
        <Route
          path="/documents"
          element={
            <PlaceholderPage
              title="Document Management & Vault"
              subtitle="Secure corporate repository for contracts, compliance records, licenses, and NDAs."
              icon={Files}
              metrics={[
                { label: "Stored Documents", value: "2,410", badge: "Encrypted", badgeVariant: "success" },
                { label: "Active Contracts", value: "318", badge: "Enforced", badgeVariant: "info" },
                { label: "Expiring Soon", value: "5", badge: "Within 30 Days", badgeVariant: "warning" },
                { label: "Audit Compliance", value: "SOC 2 Type II", badge: "Certified", badgeVariant: "default" },
              ]}
              columns={["Document Ref", "File Name & Category", "Entity Scope", "Security Tier"]}
              sampleRecords={[
                { id: "1", primary: "DOC-2026-901", secondary: "Master Services Agreement - BioHealth", tertiary: "Legal • APEX-HQ", status: "Signed & Active", statusVariant: "success" },
                { id: "2", primary: "DOC-2026-902", secondary: "Articles of Incorporation Amendment 2026", tertiary: "Corporate • APEX-EU", status: "Confidential", statusVariant: "default" },
                { id: "3", primary: "DOC-2026-903", secondary: "Commercial Lease Agreement London Hub", tertiary: "Real Estate • APEX-TECH", status: "Active Lease", statusVariant: "info" },
                { id: "4", primary: "DOC-2026-904", secondary: "Subsidiary Transfer Pricing Study", tertiary: "Tax Advisory • Group Wide", status: "Restricted", statusVariant: "warning" },
              ]}
            />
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
                metrics={[
                  { label: "Active Entities", value: "3", badge: "Multi-Tenant", badgeVariant: "success" },
                  { label: "Default Currency", value: "USD ($)", badge: "Configurable", badgeVariant: "info" },
                  { label: "Security Policy", value: "2FA Enforced", badge: "Global", badgeVariant: "default" },
                  { label: "API Gateway", value: "v1 Ready", badge: "Operational", badgeVariant: "success" },
                ]}
                columns={["Config Key", "Setting Description", "Current Parameter", "Scope"]}
                sampleRecords={[
                  { id: "1", primary: "CONF_CURRENCY_PRIMARY", secondary: "Base Reporting Currency", tertiary: "USD ($)", status: "Locked", statusVariant: "default" },
                  { id: "2", primary: "CONF_MULTI_ENTITY_MODE", secondary: "Inter-company Consolidation", tertiary: "Strict Ledger Elimination", status: "Enabled", statusVariant: "success" },
                  { id: "3", primary: "CONF_AUTH_SESSION_TTL", secondary: "Security Token Expiration", tertiary: "8 Hours", status: "Enforced", statusVariant: "info" },
                  { id: "4", primary: "CONF_AUDIT_LOG_RETENTION", secondary: "Statutory Audit Trail Retention", tertiary: "7 Years (Immutable)", status: "Compliant", statusVariant: "success" },
                ]}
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
