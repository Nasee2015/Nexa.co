import { initialCompanies } from "@/config/site"
import type {
  CompanyFeatureState,
  CompanyModuleState,
  FeatureRequestRecord,
  FeatureRequestStatus,
  FeatureRequestType,
  ModuleAuditEntry,
  ModuleDefinition,
  ModuleReleaseStatus,
} from "@/types/modules"

export const FEATURE_REQUEST_TYPES: FeatureRequestType[] = [
  "New Module",
  "New Feature",
  "Modification",
]

export const FEATURE_REQUEST_STATUSES: FeatureRequestStatus[] = [
  "Submitted",
  "Under Review",
  "More Information Required",
  "Approved",
  "In Development",
  "Testing",
  "Released",
  "Rejected",
]

interface SeedModuleInput {
  key: string
  name: string
  description: string
  icon: string
  sortOrder: number
  releaseStatus: ModuleReleaseStatus
  releaseNotes: string
  subModuleKey: string
  subModuleName: string
  features: Array<{ key: string; name: string; description: string }>
}

const RAW_MODULE_LIBRARY: SeedModuleInput[] = [
  {
    key: "dashboard",
    name: "Dashboard",
    description: "Executive metrics, activity feeds, and multi-company overview.",
    icon: "LayoutDashboard",
    sortOrder: 1,
    releaseStatus: "Beta",
    releaseNotes: "UI foundation active with demo metrics; live DB widgets scheduled next.",
    subModuleKey: "executive_summary",
    subModuleName: "Executive Summary",
    features: [
      { key: "overview", name: "Executive Overview", description: "Company KPI cards and task summaries" },
    ],
  },
  {
    key: "crm",
    name: "CRM",
    description: "Lead capture, prospect pipeline stages, and sales tracking.",
    icon: "Target",
    sortOrder: 2,
    releaseStatus: "Planned",
    releaseNotes: "Catalog placeholder registered; CRM operations pending future phase.",
    subModuleKey: "pipeline_management",
    subModuleName: "Pipeline Management",
    features: [
      { key: "leads", name: "Lead Pipeline", description: "Lead intake, qualification, and assignment" },
    ],
  },
  {
    key: "clients",
    name: "Clients",
    description: "Corporate client registry, contacts, and SLA retainers.",
    icon: "Users",
    sortOrder: 3,
    releaseStatus: "Planned",
    releaseNotes: "Catalog placeholder registered; client registry operations pending.",
    subModuleKey: "account_directory",
    subModuleName: "Account Directory",
    features: [
      { key: "accounts", name: "Client Accounts", description: "Customer directory and billing profiles" },
    ],
  },
  {
    key: "projects",
    name: "Projects",
    description: "Project portfolio, budgets, milestones, and resource allocation.",
    icon: "FolderKanban",
    sortOrder: 4,
    releaseStatus: "Planned",
    releaseNotes: "Catalog placeholder registered; project operations pending.",
    subModuleKey: "portfolio_tracking",
    subModuleName: "Portfolio Tracking",
    features: [
      { key: "records", name: "Project Records", description: "Milestones, schedules, and team assignment" },
    ],
  },
  {
    key: "services",
    name: "Services",
    description: "Standardized service catalog, hourly rates, and retainers.",
    icon: "Wrench",
    sortOrder: 5,
    releaseStatus: "Planned",
    releaseNotes: "Catalog placeholder registered; service catalog operations pending.",
    subModuleKey: "service_catalog",
    subModuleName: "Service Catalog",
    features: [
      { key: "catalog", name: "Service Offerings", description: "Hourly rate cards and SLA packages" },
    ],
  },
  {
    key: "tasks",
    name: "Tasks",
    description: "Operational task tracking, assignments, and work submissions.",
    icon: "CheckSquare",
    sortOrder: 6,
    releaseStatus: "Planned",
    releaseNotes: "Catalog placeholder registered; task workflow persistence pending.",
    subModuleKey: "task_operations",
    subModuleName: "Task Operations",
    features: [
      { key: "records", name: "Task Board", description: "Create, edit, and assign tasks" },
      { key: "submissions", name: "Work Submissions", description: "Submit deliverables and review approvals" },
    ],
  },
  {
    key: "employees",
    name: "Employees",
    description: "Employee directory, staff profiles, and onboarding records.",
    icon: "UserCheck",
    sortOrder: 7,
    releaseStatus: "Beta",
    releaseNotes: "Reusable UI demo active; database persistence pending future phase.",
    subModuleKey: "staff_management",
    subModuleName: "Staff Management",
    features: [
      { key: "self_profile", name: "Self-Service Profile", description: "View and update own employee profile" },
      { key: "directory", name: "Employee Directory", description: "Searchable roster and lifecycle management" },
    ],
  },
  {
    key: "hr",
    name: "HR & Attendance",
    description: "Shift schedules, attendance logs, and leave approvals.",
    icon: "CalendarCheck",
    sortOrder: 8,
    releaseStatus: "Planned",
    releaseNotes: "Catalog placeholder registered; attendance backend pending.",
    subModuleKey: "time_and_leave",
    subModuleName: "Time & Leave",
    features: [
      { key: "attendance", name: "Attendance & Leave", description: "Daily attendance logs and leave approval" },
    ],
  },
  {
    key: "performance",
    name: "Performance",
    description: "Appraisal cycles, OKR scorecards, and competency reviews.",
    icon: "TrendingUp",
    sortOrder: 9,
    releaseStatus: "Planned",
    releaseNotes: "Catalog placeholder registered; appraisal backend pending.",
    subModuleKey: "appraisal_cycles",
    subModuleName: "Appraisal Cycles",
    features: [
      { key: "reviews", name: "Performance Reviews", description: "Quarterly OKRs and evaluations" },
    ],
  },
  {
    key: "finance",
    name: "Finance",
    description: "General ledger, multi-currency vouchers, AP/AR, and journals.",
    icon: "DollarSign",
    sortOrder: 10,
    releaseStatus: "Planned",
    releaseNotes: "Catalog placeholder registered; general ledger backend pending.",
    subModuleKey: "ledger_operations",
    subModuleName: "Ledger Operations",
    features: [
      { key: "transactions", name: "Financial Transactions", description: "Journal vouchers and restricted approvals" },
    ],
  },
  {
    key: "payroll",
    name: "Payroll",
    description: "Monthly payroll batches, deductions, and disbursement schedules.",
    icon: "Receipt",
    sortOrder: 11,
    releaseStatus: "Planned",
    releaseNotes: "Catalog placeholder registered; payroll engine pending.",
    subModuleKey: "payroll_processing",
    subModuleName: "Payroll Processing",
    features: [
      { key: "runs", name: "Payroll Runs", description: "Compensation batches and statutory exports" },
    ],
  },
  {
    key: "reports",
    name: "Reports",
    description: "Consolidated financial statements and operational BI analytics.",
    icon: "BarChart3",
    sortOrder: 12,
    releaseStatus: "Planned",
    releaseNotes: "Catalog placeholder registered; BI reporting backend pending.",
    subModuleKey: "analytics_and_filings",
    subModuleName: "Analytics & Filings",
    features: [
      { key: "financial", name: "Financial Reports", description: "P&L, balance sheet, and tax schedules" },
    ],
  },
  {
    key: "documents",
    name: "Documents",
    description: "Enterprise document vault, contracts, and compliance files.",
    icon: "Files",
    sortOrder: 13,
    releaseStatus: "Planned",
    releaseNotes: "Catalog placeholder registered; storage vault pending.",
    subModuleKey: "document_vault",
    subModuleName: "Document Vault",
    features: [
      { key: "vault", name: "Document Repository", description: "Upload and organize corporate records" },
    ],
  },
  {
    key: "notifications",
    name: "Notifications",
    description: "In-app alerts, audit notices, and workflow reminders.",
    icon: "Bell",
    sortOrder: 14,
    releaseStatus: "Beta",
    releaseNotes: "Header notification UI shell active; real event streams pending.",
    subModuleKey: "alert_center",
    subModuleName: "Alert Center",
    features: [
      { key: "alerts", name: "In-App Alerts", description: "Header notification dropdown and unread markers" },
    ],
  },
  {
    key: "settings",
    name: "Settings",
    description: "Company preferences, custom roles, permissions, and module requests.",
    icon: "Settings",
    sortOrder: 15,
    releaseStatus: "Beta",
    releaseNotes: "RBAC schema & feature request workflow prepared.",
    subModuleKey: "company_administration",
    subModuleName: "Company Administration",
    features: [
      { key: "general", name: "General Settings", description: "Company profile and fiscal configuration" },
      { key: "modules", name: "Module Visibility", description: "View enabled modules and request new features" },
      { key: "roles", name: "Company Roles", description: "Custom company-scoped roles" },
      { key: "permissions", name: "Permission Overrides", description: "User Allow/Deny overrides" },
    ],
  },
]

export const initialModuleLibrary: ModuleDefinition[] = RAW_MODULE_LIBRARY.map(
  (m) => {
    const moduleId = `mod-${m.key}`
    const subModuleId = `sub-${m.key}-${m.subModuleKey}`
    return {
      id: moduleId,
      moduleKey: m.key,
      name: m.name,
      description: m.description,
      icon: m.icon,
      isActive: true,
      sortOrder: m.sortOrder,
      subModules: [
        {
          id: subModuleId,
          moduleId,
          subModuleKey: m.subModuleKey,
          name: m.subModuleName,
          description: m.description,
          sortOrder: 1,
          isActive: true,
          features: m.features.map((f) => ({
            id: `feat-${m.key}-${f.key}`,
            subModuleId,
            featureKey: f.key,
            name: f.name,
            description: f.description,
            isActive: true,
          })),
        },
      ],
      latestRelease: {
        id: `rel-${m.key}-010`,
        moduleId,
        version: "0.1.0-foundation",
        releaseNotes: m.releaseNotes,
        releaseStatus: m.releaseStatus,
        releaseDate: "2026-12-13",
      },
    }
  }
)

export const initialCompanyModuleStates: CompanyModuleState[] =
  initialCompanies.flatMap((company) =>
    initialModuleLibrary.map((mod) => {
      // Demo isolation example: Payroll disabled for cmp-02, Performance disabled for cmp-03
      const disabledInDemo =
        (company.id === "cmp-02" && mod.moduleKey === "payroll") ||
        (company.id === "cmp-03" && mod.moduleKey === "performance")

      return {
        companyId: company.id,
        moduleId: mod.id,
        moduleKey: mod.moduleKey,
        isEnabled: !disabledInDemo,
        enabledBy: "Platform Admin",
        enabledAt: !disabledInDemo ? "2026-12-13T00:00:00.000Z" : null,
      }
    })
  )

export const initialCompanyFeatureStates: CompanyFeatureState[] =
  initialCompanies.flatMap((company) =>
    initialModuleLibrary.flatMap((mod) =>
      mod.subModules.flatMap((sub) =>
        sub.features.map((feat) => ({
          companyId: company.id,
          featureId: feat.id,
          isEnabled: true,
          updatedBy: "Platform Admin",
          updatedAt: "2026-12-13T00:00:00.000Z",
        }))
      )
    )
  )

export const initialFeatureRequests: FeatureRequestRecord[] = [
  {
    id: "fr-101",
    companyId: "cmp-01",
    requestedBy: "usr-cadmin-01",
    requestedByName: "Elena Rostova",
    title: "Multi-Entity VAT Reconciliation Export",
    requestType: "New Feature",
    description:
      "Add structured CSV and XML export under Finance Reports for EU quarterly VAT consolidation.",
    reason: "Reduces manual statutory filing preparation across subsidiaries.",
    expectedWorkflow:
      "Finance Staff selects fiscal quarter -> validates ledger entries -> exports audit-ready VAT pack.",
    status: "Under Review",
    reviewedBy: "Platform Super Admin",
    reviewNotes: "Evaluating schema requirements for Phase 2 Finance rollout.",
    createdAt: "2026-12-10T10:15:00.000Z",
    updatedAt: "2026-12-12T08:30:00.000Z",
  },
  {
    id: "fr-102",
    companyId: "cmp-02",
    requestedBy: "usr-cadmin-02",
    requestedByName: "Marcus Brody",
    title: "Enable European Payroll Processing Module",
    requestType: "New Module",
    description:
      "Requesting Super Admin authorization to activate Payroll for Apex Logistics Europe B.V.",
    reason: "Onboarding 18 Rotterdam hub staff onto unified payroll cycles.",
    expectedWorkflow:
      "Super Admin enables Payroll module -> Company Admin assigns Finance Staff roles -> monthly runs begin.",
    status: "Approved",
    reviewedBy: "Platform Super Admin",
    reviewNotes: "Approved for upcoming Payroll backend rollout.",
    createdAt: "2026-12-09T14:20:00.000Z",
    updatedAt: "2026-12-11T16:45:00.000Z",
  },
  {
    id: "fr-103",
    companyId: "cmp-01",
    requestedBy: "usr-cadmin-01",
    requestedByName: "Sarah Jenkins",
    title: "Custom Lead Source Attribution Tags in CRM",
    requestType: "Modification",
    description:
      "Allow custom marketing campaign tags on inbound enterprise CRM leads.",
    reason: "Improve conversion ROI reporting by partner channel.",
    expectedWorkflow:
      "Sales rep selects campaign tag during lead intake -> Reports aggregates win rate by channel.",
    status: "Submitted",
    reviewedBy: null,
    reviewNotes: null,
    createdAt: "2026-12-12T11:00:00.000Z",
    updatedAt: "2026-12-12T11:00:00.000Z",
  },
]

export const initialModuleAuditLogs: ModuleAuditEntry[] = [
  {
    id: "aud-01",
    companyId: "cmp-02",
    moduleKey: "payroll",
    action: "module_disabled",
    actorName: "Platform Super Admin",
    summary: "Payroll module set to Disabled for APEX-EU pending statutory localization.",
    createdAt: "2026-12-11T09:15:00.000Z",
  },
  {
    id: "aud-02",
    companyId: "cmp-01",
    moduleKey: "finance",
    action: "feature_request_reviewed",
    actorName: "Platform Super Admin",
    summary: "Moved feature request 'Multi-Entity VAT Reconciliation Export' to Under Review.",
    createdAt: "2026-12-12T08:30:00.000Z",
  },
]
