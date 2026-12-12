export type NotificationCategory =
  | "CRM"
  | "Projects & Tasks"
  | "Performance"
  | "HR"
  | "Finance"
  | "Platform"

export type NotificationEventType =
  | "lead_assigned"
  | "lead_reassigned"
  | "followup_reminder"
  | "missed_followup"
  | "lead_converted"
  | "task_assigned"
  | "task_reassigned"
  | "deadline_reminder"
  | "task_overdue"
  | "task_submitted"
  | "revision_required"
  | "task_approved"
  | "client_approval_recorded"
  | "delivery_completed"
  | "points_credited"
  | "points_rejected"
  | "commission_updated"
  | "bonus_updated"
  | "leave_submitted"
  | "leave_approved"
  | "leave_rejected"
  | "attendance_correction_requested"
  | "attendance_correction_approved"
  | "attendance_correction_rejected"
  | "expense_submitted"
  | "expense_approval_required"
  | "expense_decided"
  | "payment_received"
  | "invoice_due_reminder"
  | "invoice_overdue"
  | "payroll_approved"
  | "salary_payment_recorded"
  | "feature_request_status_changed"
  | "module_toggled"
  | "membership_updated"

export type AutomationTriggerKey =
  | "crm.lead_assigned"
  | "crm.lead_reassigned"
  | "crm.followup_due"
  | "crm.followup_missed"
  | "crm.lead_converted"
  | "tasks.task_assigned"
  | "tasks.task_reassigned"
  | "tasks.deadline_approaching"
  | "tasks.task_overdue"
  | "tasks.task_submitted"
  | "tasks.revision_requested"
  | "tasks.task_approved"
  | "tasks.client_approved"
  | "tasks.delivery_completed"
  | "performance.points_credited"
  | "performance.points_rejected"
  | "performance.commission_updated"
  | "performance.bonus_updated"
  | "hr.leave_submitted"
  | "hr.leave_decided"
  | "hr.attendance_correction_submitted"
  | "hr.attendance_correction_decided"
  | "finance.expense_submitted"
  | "finance.expense_decided"
  | "finance.invoice_due_approaching"
  | "finance.invoice_overdue"
  | "finance.payment_received"
  | "finance.payroll_approved"
  | "finance.salary_paid"
  | "platform.feature_request_updated"
  | "platform.module_toggled"
  | "platform.membership_updated"

export type AutomationActionType =
  | "notify_assignee"
  | "notify_manager"
  | "notify_approver"
  | "notify_finance_staff"
  | "notify_project_manager"
  | "notify_actor"

export type ReminderKey =
  | "crm_followup_upcoming"
  | "crm_followup_missed"
  | "task_deadline_upcoming"
  | "task_overdue"
  | "invoice_due_upcoming"
  | "pending_approvals"
  | "leave_requests_pending"

export interface NotificationCatalogItem {
  type: NotificationEventType
  label: string
  category: NotificationCategory
  description: string
  defaultTrigger: AutomationTriggerKey
  actionRoute: string
  isMandatoryPolicy: boolean
}

export interface NotificationRecord {
  id: string
  companyId: string | null
  userId: string
  membershipId: string | null
  title: string
  message: string
  notificationType: NotificationEventType
  category: NotificationCategory
  referenceType: string | null
  referenceId: string | null
  actionRoute: string
  channel: "in_app"
  isMandatory: boolean
  idempotencyKey: string | null
  isRead: boolean
  readAt: string | null
  createdAt: string
}

export interface NotificationPreferenceRecord {
  id: string
  companyId: string
  membershipId: string
  notificationType: NotificationEventType
  isEnabled: boolean
  isLockedByPolicy: boolean
  updatedAt: string
}

export interface ReminderConfigRecord {
  id: string
  companyId: string
  reminderKey: ReminderKey
  label: string
  leadHoursBefore: number
  repeatIntervalHours: number
  notifyManager: boolean
  isActive: boolean
  updatedAt: string
}

export interface AutomationRuleActionRecord {
  id: string
  companyId: string
  ruleId: string
  actionType: AutomationActionType
  notificationType: NotificationEventType
  category: NotificationCategory
  titleTemplate: string
  messageTemplate: string
  actionRoute: string
  isMandatory: boolean
  sortOrder: number
}

export interface AutomationRuleRecord {
  id: string
  companyId: string
  name: string
  description: string
  eventTrigger: AutomationTriggerKey
  conditionSummary: string
  isMandatory: boolean
  isActive: boolean
  createdByName: string
  actions: AutomationRuleActionRecord[]
  createdAt: string
  updatedAt: string
}

export interface AutomationExecutionLogRecord {
  id: string
  companyId: string
  ruleId: string | null
  ruleName: string
  eventTrigger: AutomationTriggerKey
  idempotencyKey: string
  referenceType: string | null
  referenceId: string | null
  status: "Pending" | "Succeeded" | "Retrying" | "Failed" | "Skipped"
  attemptCount: number
  maxAttempts: number
  nextRetryAt: string | null
  recipientsNotified: number
  errorMessage: string | null
  executedAt: string
}

export interface AutomationAuditRecord {
  id: string
  companyId: string
  actorName: string
  ruleId: string | null
  action:
    | "RULE_CREATED"
    | "RULE_UPDATED"
    | "RULE_TOGGLED"
    | "REMINDER_CONFIG_UPDATED"
  summary: string
  createdAt: string
}
