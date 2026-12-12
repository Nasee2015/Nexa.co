import * as React from "react"
import type {
  AutomationActionType,
  AutomationAuditRecord,
  AutomationExecutionLogRecord,
  AutomationRuleRecord,
  AutomationTriggerKey,
  NotificationCategory,
  NotificationEventType,
  NotificationPreferenceRecord,
  NotificationRecord,
  ReminderConfigRecord,
} from "@/types/notifications"

export interface TriggerAutomationEventInput {
  companyId: string
  eventTrigger: AutomationTriggerKey
  referenceType?: string | null
  referenceId?: string | null
  idempotencyKey?: string | null
  summary?: string
  targetUserId?: string
  simulateTransientFailure?: boolean
}

export interface CreateAutomationRuleInput {
  companyId: string
  name: string
  description: string
  eventTrigger: AutomationTriggerKey
  actionType: AutomationActionType
  notificationType: NotificationEventType
  category: NotificationCategory
  titleTemplate: string
  messageTemplate: string
  actionRoute: string
  isMandatory: boolean
  actorName: string
}

export interface NotificationContextValue {
  notifications: NotificationRecord[]
  preferences: NotificationPreferenceRecord[]
  reminderConfigs: ReminderConfigRecord[]
  automationRules: AutomationRuleRecord[]
  executionLogs: AutomationExecutionLogRecord[]
  auditLogs: AutomationAuditRecord[]
  getCompanyNotifications: (companyId: string) => NotificationRecord[]
  getUnreadCount: (companyId: string) => number
  markAsRead: (notificationId: string) => void
  markAllAsRead: (companyId: string) => number
  triggerAutomationEvent: (
    input: TriggerAutomationEventInput
  ) => AutomationExecutionLogRecord | null
  runReminderScanNow: (companyId: string) => {
    dispatched: number
    skippedDuplicates: number
  }
  retryFailedLog: (
    companyId: string,
    logId: string,
    succeedNow?: boolean
  ) => void
  togglePreference: (
    companyId: string,
    notificationType: NotificationEventType,
    isEnabled: boolean
  ) => void
  toggleAutomationRule: (
    companyId: string,
    ruleId: string,
    isActive: boolean,
    actorName: string
  ) => void
  createAutomationRule: (
    input: CreateAutomationRuleInput
  ) => AutomationRuleRecord
  updateReminderConfig: (
    companyId: string,
    configId: string,
    patch: Partial<
      Pick<
        ReminderConfigRecord,
        "leadHoursBefore" | "repeatIntervalHours" | "notifyManager" | "isActive"
      >
    >,
    actorName: string
  ) => void
}

export const NotificationContext = React.createContext<
  NotificationContextValue | undefined
>(undefined)
NotificationContext.displayName = "NotificationContext"
