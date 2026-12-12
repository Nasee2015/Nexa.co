import type { CrmStaffMember, LeadFollowupRecord } from "@/types/crm"
import type { ExpenseRecord, InvoiceRecord } from "@/types/finance"
import type { LeaveRequestRecord } from "@/types/hr"
import type {
  AutomationExecutionLogRecord,
  AutomationRuleRecord,
  AutomationTriggerKey,
  NotificationCategory,
  NotificationEventType,
  NotificationPreferenceRecord,
  NotificationRecord,
  ReminderConfigRecord,
} from "@/types/notifications"
import type { TaskRecord } from "@/types/tasks"

export function isPreferenceAllowed(
  preferences: NotificationPreferenceRecord[],
  companyId: string,
  notificationType: NotificationEventType,
  isMandatory: boolean
): boolean {
  if (isMandatory) return true
  const pref = preferences.find(
    (p) => p.companyId === companyId && p.notificationType === notificationType
  )
  if (!pref) return true
  if (pref.isLockedByPolicy) return true
  return pref.isEnabled
}

export function createIdempotentNotification(params: {
  existingNotifications: NotificationRecord[]
  preferences: NotificationPreferenceRecord[]
  companyId: string | null
  userId: string
  membershipId?: string | null
  title: string
  message: string
  notificationType: NotificationEventType
  category: NotificationCategory
  referenceType?: string | null
  referenceId?: string | null
  actionRoute: string
  isMandatory?: boolean
  idempotencyKey: string | null
}): { created: NotificationRecord | null; skippedReason?: string } {
  const {
    existingNotifications,
    preferences,
    companyId,
    userId,
    membershipId = null,
    title,
    message,
    notificationType,
    category,
    referenceType = null,
    referenceId = null,
    actionRoute,
    isMandatory = false,
    idempotencyKey,
  } = params

  if (idempotencyKey) {
    const duplicate = existingNotifications.find(
      (n) => n.userId === userId && n.idempotencyKey === idempotencyKey
    )
    if (duplicate) {
      return { created: null, skippedReason: "Duplicate idempotencyKey" }
    }
  }

  if (
    companyId &&
    !isPreferenceAllowed(preferences, companyId, notificationType, isMandatory)
  ) {
    return { created: null, skippedReason: "Disabled by user preference" }
  }

  const created: NotificationRecord = {
    id: `notif-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    companyId,
    userId,
    membershipId,
    title,
    message,
    notificationType,
    category,
    referenceType,
    referenceId,
    actionRoute,
    channel: "in_app",
    isMandatory,
    idempotencyKey,
    isRead: false,
    readAt: null,
    createdAt: new Date().toISOString(),
  }

  return { created }
}

export function resolveReminderCandidates(params: {
  companyId: string
  todayIso: string // YYYY-MM-DD
  nowIso: string // full ISO timestamp
  reminderConfigs: ReminderConfigRecord[]
  followups: LeadFollowupRecord[]
  tasks: TaskRecord[]
  invoices: InvoiceRecord[]
  expenses: ExpenseRecord[]
  leaveRequests: LeaveRequestRecord[]
  staff: CrmStaffMember[]
}): Array<{
  trigger: AutomationTriggerKey
  referenceType: string
  referenceId: string
  idempotencyKey: string
  summary: string
}> {
  const {
    companyId,
    todayIso,
    nowIso,
    reminderConfigs,
    followups,
    tasks,
    invoices,
    expenses,
    leaveRequests,
  } = params

  const activeConfigs = reminderConfigs.filter(
    (c) => c.companyId === companyId && c.isActive
  )
  const candidates: Array<{
    trigger: AutomationTriggerKey
    referenceType: string
    referenceId: string
    idempotencyKey: string
    summary: string
  }> = []

  const nowMs = Date.parse(nowIso)

  for (const cfg of activeConfigs) {
    if (cfg.reminderKey === "crm_followup_upcoming") {
      const horizonMs = nowMs + cfg.leadHoursBefore * 3600 * 1000
      for (const f of followups) {
        if (f.companyId !== companyId) continue
        if (f.status !== "Scheduled" && f.status !== "Rescheduled") continue
        const fMs = Date.parse(f.followupDate)
        if (!Number.isNaN(fMs) && fMs >= nowMs && fMs <= horizonMs) {
          candidates.push({
            trigger: "crm.followup_due",
            referenceType: "lead_followup",
            referenceId: f.id,
            idempotencyKey: `rem:crm_followup_upcoming:${f.id}:${todayIso}`,
            summary: `Upcoming ${f.followupType} follow-up scheduled (${f.followupDate.slice(0, 16).replace("T", " ")}).`,
          })
        }
      }
    } else if (cfg.reminderKey === "crm_followup_missed") {
      for (const f of followups) {
        if (f.companyId !== companyId) continue
        if (f.status !== "Scheduled" && f.status !== "Missed") continue
        const fMs = Date.parse(f.followupDate)
        if (!Number.isNaN(fMs) && fMs < nowMs) {
          candidates.push({
            trigger: "crm.followup_missed",
            referenceType: "lead_followup",
            referenceId: f.id,
            idempotencyKey: `rem:crm_followup_missed:${f.id}:${todayIso}`,
            summary: `Missed ${f.followupType} follow-up escalated to assignee & manager.`,
          })
        }
      }
    } else if (cfg.reminderKey === "task_deadline_upcoming") {
      const horizonDate = new Date(
        Date.parse(`${todayIso}T00:00:00Z`) + cfg.leadHoursBefore * 3600 * 1000
      )
        .toISOString()
        .slice(0, 10)
      for (const t of tasks) {
        if (t.companyId !== companyId) continue
        if (t.status === "Completed" || t.status === "Cancelled") continue
        if (t.deadline && t.deadline >= todayIso && t.deadline <= horizonDate) {
          candidates.push({
            trigger: "tasks.deadline_approaching",
            referenceType: "task",
            referenceId: t.id,
            idempotencyKey: `rem:task_deadline_upcoming:${t.id}:${todayIso}`,
            summary: `Task "${t.title}" deadline approaching on ${t.deadline}.`,
          })
        }
      }
    } else if (cfg.reminderKey === "task_overdue") {
      for (const t of tasks) {
        if (t.companyId !== companyId) continue
        if (t.status === "Completed" || t.status === "Cancelled") continue
        if (t.deadline && t.deadline < todayIso) {
          candidates.push({
            trigger: "tasks.task_overdue",
            referenceType: "task",
            referenceId: t.id,
            idempotencyKey: `rem:task_overdue:${t.id}:${todayIso}`,
            summary: `Overdue task "${t.title}" (due ${t.deadline}) escalated.`,
          })
        }
      }
    } else if (cfg.reminderKey === "invoice_due_upcoming") {
      const horizonDate = new Date(
        Date.parse(`${todayIso}T00:00:00Z`) + cfg.leadHoursBefore * 3600 * 1000
      )
        .toISOString()
        .slice(0, 10)
      for (const inv of invoices) {
        if (inv.companyId !== companyId) continue
        if (inv.status !== "Unpaid" && inv.status !== "Partially Paid") continue
        if (inv.dueDate >= todayIso && inv.dueDate <= horizonDate) {
          candidates.push({
            trigger: "finance.invoice_due_approaching",
            referenceType: "invoice",
            referenceId: inv.id,
            idempotencyKey: `rem:invoice_due_upcoming:${inv.id}:${todayIso}`,
            summary: `Invoice ${inv.invoiceNumber} balance due on ${inv.dueDate}.`,
          })
        }
      }
    } else if (cfg.reminderKey === "pending_approvals") {
      for (const exp of expenses) {
        if (exp.companyId !== companyId || exp.status !== "Pending Approval") {
          continue
        }
        candidates.push({
          trigger: "finance.expense_submitted",
          referenceType: "expense",
          referenceId: exp.id,
          idempotencyKey: `rem:pending_expense:${exp.id}:${todayIso}`,
          summary: `Pending expense "${exp.title}" awaits authorized approval.`,
        })
      }
    } else if (cfg.reminderKey === "leave_requests_pending") {
      for (const lr of leaveRequests) {
        if (lr.companyId !== companyId || lr.status !== "Pending") continue
        candidates.push({
          trigger: "hr.leave_submitted",
          referenceType: "leave_request",
          referenceId: lr.id,
          idempotencyKey: `rem:pending_leave:${lr.id}:${todayIso}`,
          summary: `Pending leave request (${lr.startDate} to ${lr.endDate}) awaits review.`,
        })
      }
    }
  }

  return candidates
}

export function advanceRetryExecutionLog(
  log: AutomationExecutionLogRecord,
  shouldSucceedNow: boolean = true
): AutomationExecutionLogRecord {
  const now = new Date().toISOString()
  if (shouldSucceedNow) {
    return {
      ...log,
      attemptCount: log.attemptCount + 1,
      status: "Succeeded",
      nextRetryAt: null,
      errorMessage: null,
      executedAt: now,
    }
  }

  const nextAttempts = log.attemptCount + 1
  if (nextAttempts >= log.maxAttempts) {
    return {
      ...log,
      attemptCount: nextAttempts,
      status: "Failed",
      nextRetryAt: null,
      errorMessage:
        log.errorMessage || "Exhausted max retry attempts in automation queue.",
      executedAt: now,
    }
  }

  return {
    ...log,
    attemptCount: nextAttempts,
    status: "Retrying",
    nextRetryAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    executedAt: now,
  }
}

export function filterActiveRulesForTrigger(
  rules: AutomationRuleRecord[],
  companyId: string,
  eventTrigger: AutomationTriggerKey
): AutomationRuleRecord[] {
  return rules.filter(
    (r) =>
      r.companyId === companyId &&
      r.eventTrigger === eventTrigger &&
      r.isActive
  )
}
