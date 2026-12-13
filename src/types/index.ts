import type { LucideIcon } from "lucide-react"

export interface Company {
  id: string
  name: string
  code: string
  taxId?: string
  currency: string
  timezone?: string
  status: "active" | "inactive" | "suspended" | "pending"
  role: "Owner" | "Administrator" | "Finance Manager" | "Viewer"
  businessType?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  website?: string | null
  logoUrl?: string | null
}

export interface UserProfile {
  id: string
  name: string
  email: string
  role: string
  avatarUrl?: string
}

export interface NavItem {
  title: string
  href: string
  icon: LucideIcon
  moduleKey?: string
  badge?: string
  disabled?: boolean
  description?: string
}

export interface NavSection {
  title: string
  items: NavItem[]
}

export interface MetricCardData {
  title: string
  value: string
  change: string
  isPositive: boolean
  description: string
  badgeVariant?: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info"
}

export interface ActivityItem {
  id: string
  user: string
  userInitials: string
  action: string
  target: string
  module: string
  timeAgo: string
  badgeVariant: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info"
}

export interface UpcomingTaskItem {
  id: string
  title: string
  project: string
  dueDate: string
  priority: "Low" | "Medium" | "High" | "Critical"
  completed: boolean
  assignedTo: string
}

export type EmployeeStatus = "Active" | "On Leave" | "Onboarding" | "Inactive"

export type EmploymentType = "Full-Time" | "Part-Time" | "Contractor"

export interface EmployeeRecord {
  id: string
  employeeCode: string
  fullName: string
  email: string
  phone: string
  department: string
  jobTitle: string
  location: string
  status: EmployeeStatus
  employmentType: EmploymentType
  joinDate: string
  annualSalary: number
  remoteEligible: boolean
  notes?: string
}

export type {
  AuthActionResult,
  AuthPermission,
  AuthRole,
  AuthUserProfile,
  LoginCredentials,
  ResetPasswordPayload,
  UserSession,
} from "./auth"

export type {
  PermissionAction,
  PermissionDeniedReason,
  PermissionDefinition,
  PermissionEffect,
  PermissionEvaluationInput,
  PermissionEvaluationResult,
  PermissionScope,
  RecordAuthorizationContext,
  RoleDefinition,
  ScopedRolePermission,
  UserPermissionOverride,
} from "./rbac"

export type {
  CompanyFeatureState,
  CompanyModuleState,
  FeatureRequestRecord,
  FeatureRequestStatus,
  FeatureRequestType,
  ModuleAuditEntry,
  ModuleDefinition,
  ModuleFeatureDefinition,
  ModuleReleaseRecord,
  ModuleReleaseStatus,
  SubModuleDefinition,
} from "./modules"

export type {
  AssignmentStrategy,
  AssignmentType,
  ContactRecord,
  ContactType,
  ConversionTargetType,
  CrmStaffMember,
  DuplicateMatchResult,
  FollowupStatus,
  FollowupType,
  InteractionType,
  LeadAssignmentRecord,
  LeadAssignmentRuleRecord,
  LeadConversionRecord,
  LeadFollowupRecord,
  LeadInteractionRecord,
  LeadPriority,
  LeadRecord,
  LeadSourceRecord,
  LeadStageHistoryRecord,
  LeadStatus,
  PipelineRecord,
  PipelineStageRecord,
} from "./crm"

export type {
  ClientRecord,
  ClientStatus,
  PricingType,
  ProjectHistoryEventType,
  ProjectHistoryRecord,
  ProjectPriority,
  ProjectRecord,
  ProjectServiceRecord,
  ProjectServiceStatus,
  ProjectStatus,
  ServiceRecord,
} from "./delivery"

export type {
  ApprovalStatus,
  DependencyType,
  ResponsibilityType,
  RevisionStatus,
  SubmissionStatus,
  TaskApprovalRecord,
  TaskAssignmentHistoryRecord,
  TaskAssignmentRecord,
  TaskAssignmentStatus,
  TaskCommentRecord,
  TaskDependencyRecord,
  TaskPriority,
  TaskRecord,
  TaskRevisionRecord,
  TaskStatus,
  TaskSubmissionFileRecord,
  TaskSubmissionRecord,
  TaskType,
  TaskWorkflowHistoryRecord,
  TaskWorkflowInstanceRecord,
  WorkflowInstanceStatus,
  WorkflowTemplateRecord,
  WorkflowTemplateStepRecord,
} from "./tasks"

export type {
  BonusRecord,
  BonusRuleRecord,
  BonusType,
  CommissionRecord,
  CommissionRuleRecord,
  CommissionRuleType,
  IncentiveApprovalDecision,
  IncentiveApprovalRecord,
  IncentiveEntityType,
  IncentiveStatus,
  LeaderboardConfigRecord,
  LeaderboardPeriod,
  PerformancePeriodType,
  PerformanceSnapshotRecord,
  PointRuleRecord,
  PointTransactionRecord,
  PointTransactionStatus,
  PointTransactionType,
} from "./performance"

export type {
  AttendanceEditRecord,
  AttendanceEntryMethod,
  AttendanceRecord,
  AttendanceRegularizationRecord,
  AttendanceSessionRecord,
  AttendanceStatus,
  CompanyHolidayRecord,
  CompanyWorkingDayRecord,
  EmployeeWorkScheduleRecord,
  HalfDayPeriod,
  LeaveBalanceRecord,
  LeaveBalanceTransactionRecord,
  LeaveBalanceTxType,
  LeavePolicyAssignmentRecord,
  LeavePolicyRecord,
  LeaveRequestRecord,
  LeaveRequestStatus,
  LeaveTypeRecord,
  RegularizationStatus,
} from "./hr"

export type {
  ClientPaymentRecord,
  DocumentLineItem,
  ExpenseApprovalRecord,
  ExpenseApprovalRuleRecord,
  ExpensePaymentRecord,
  ExpenseRecord,
  ExpenseStatus,
  FinanceCategoryRecord,
  FinancialAdjustmentRecord,
  FinancialDirection,
  FinancialPaymentMethod,
  FinancialSourceType,
  FinancialTransactionRecord,
  FinancialTxType,
  IncomeRecord,
  InvoiceRecord,
  InvoiceStatus,
  PaymentAccountRecord,
  PaymentAccountType,
  PaymentAllocationRecord,
  PayrollComponentRecord,
  PayrollItemRecord,
  PayrollRunRecord,
  PayrollRunStatus,
  QuotationRecord,
  QuotationStatus,
  SalaryPaymentRecord,
  SalaryStructureRecord,
  SalaryType,
} from "./finance"

export type {
  AnalyticsFilterState,
  CeoDashboardMetrics,
  CrmAnalyticsReport,
  DateRangePreset,
  EmployeePerformanceAnalyticsRow,
  ExportFormat,
  ExportJobRecord,
  FinancialAnalyticsReport,
  HrAnalyticsReport,
  ProjectServiceAnalyticsReport,
  ProjectServiceAnalyticsRow,
  ReportActivityLogRecord,
  SuperAdminCompanyRow,
  SuperAdminPlatformOverview,
} from "./reports"

export type {
  AutomationActionType,
  AutomationAuditRecord,
  AutomationExecutionLogRecord,
  AutomationRuleActionRecord,
  AutomationRuleRecord,
  AutomationTriggerKey,
  NotificationCatalogItem,
  NotificationCategory,
  NotificationEventType,
  NotificationPreferenceRecord,
  NotificationRecord,
  ReminderConfigRecord,
  ReminderKey,
} from "./notifications"

export type {
  CompanyStorageSummary,
  DriveConnectionStatus,
  DriveFolderCategory,
  DriveFolderRecord,
  FileAccessLevel,
  FileAccessPermissionRecord,
  FileActivityLogRecord,
  FileCategory,
  FileRecord,
  GoogleDriveConnectionRecord,
  SupportedDocumentExt,
  SupportedDocumentMimeType,
} from "./documents"

export type {
  BackupAuditRecord,
  BackupRecord,
  BackupScheduleRecord,
  BackupScope,
  BackupStatus,
  BackupType,
  BackupVerificationRecord,
  ExportEntityType,
  ImportEntityType,
  ImportErrorRecord,
  ImportFieldDef,
  ImportFileFormat,
  ImportJobRecord,
  RestoreRecord,
  ValidatedImportRow,
} from "./data-ops"

export type {
  AnomalyDetectionInput,
  AuditLogFilterOptions,
  AuditLogRecord,
  AuditModuleKey,
  DetectedSecurityAnomaly,
  LoginEventRecord,
  LoginEventStatus,
  SecurityEventRecord,
  SecurityEventSeverity,
  SecurityEventStatus,
  SecurityEventType,
} from "./security"

export type {
  CompanyWorkspaceSummary,
  CreateRealCompanyInput,
  RealCompanyBusinessType,
  RealCompanyRecord,
  RealCompanyStatus,
  SuperAdminDashboardPayload,
  SuperAdminLiveStats,
} from "./super-admin"
