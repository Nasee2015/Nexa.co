import * as React from "react"
import {
  DEMO_CURRENT_USER_SLOT,
  initialAutomationRules,
  initialNotificationPreferences,
  initialNotifications,
  initialReminderConfigs,
  NOTIFICATION_EVENT_CATALOG,
} from "@/config/notifications-demo"
import {
  type CreateAutomationRuleInput,
  NotificationContext,
  type NotificationContextValue,
  type TriggerAutomationEventInput,
} from "@/context/notification-context"
import { useAuth } from "@/hooks/use-auth"
import { useCrm } from "@/hooks/use-crm"
import { useFinance } from "@/hooks/use-finance"
import { useHr } from "@/hooks/use-hr"
import { useTasks } from "@/hooks/use-tasks"
import {
  advanceRetryExecutionLog,
  createIdempotentNotification,
  filterActiveRulesForTrigger,
  resolveReminderCandidates,
} from "@/services/notifications"
import type {
  AutomationAuditRecord,
  AutomationExecutionLogRecord,
  AutomationRuleRecord,
  NotificationEventType,
  NotificationPreferenceRecord,
  NotificationRecord,
  ReminderConfigRecord,
} from "@/types/notifications"

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, hasRole, hasPermission } = useAuth()
  const { followups, staff } = useCrm()
  const { tasks } = useTasks()
  const { invoices, expenses } = useFinance()
  const { leaveRequests } = useHr()

  const currentUserId = user?.id ?? "usr-001"
  const canManageAutomation =
    hasRole(["Super Admin", "Administrator"]) || hasPermission("settings:manage")

  const [rawNotifications, setRawNotifications] =
    React.useState<NotificationRecord[]>(initialNotifications)
  const [preferences, setPreferences] = React.useState<
    NotificationPreferenceRecord[]
  >(initialNotificationPreferences)
  const [reminderConfigs, setReminderConfigs] = React.useState<
    ReminderConfigRecord[]
  >(initialReminderConfigs)
  const [automationRules, setAutomationRules] = React.useState<
    AutomationRuleRecord[]
  >(initialAutomationRules)
  const [executionLogs, setExecutionLogs] = React.useState<
    AutomationExecutionLogRecord[]
  >([])
  const [auditLogs, setAuditLogs] = React.useState<AutomationAuditRecord[]>([])

  // Bind current session user slot cleanly while preserving strict isolation for other users
  const notifications = React.useMemo(
    () =>
      rawNotifications.map((n) =>
        n.userId === DEMO_CURRENT_USER_SLOT
          ? { ...n, userId: currentUserId }
          : n
      ),
    [rawNotifications, currentUserId]
  )

  const getCompanyNotifications = React.useCallback(
    (companyId: string) =>
      notifications
        .filter(
          (n) =>
            n.userId === currentUserId &&
            (n.companyId === companyId || n.companyId === null)
        )
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [notifications, currentUserId]
  )

  const getUnreadCount = React.useCallback(
    (companyId: string) =>
      getCompanyNotifications(companyId).filter((n) => !n.isRead).length,
    [getCompanyNotifications]
  )

  const markAsRead = React.useCallback(
    (notificationId: string) => {
      const now = new Date().toISOString()
      setRawNotifications((prev) =>
        prev.map((n) => {
          const effectiveUid =
            n.userId === DEMO_CURRENT_USER_SLOT ? currentUserId : n.userId
          if (n.id !== notificationId || effectiveUid !== currentUserId) {
            return n
          }
          return { ...n, isRead: true, readAt: n.readAt ?? now }
        })
      )
    },
    [currentUserId]
  )

  const markAllAsRead = React.useCallback(
    (companyId: string): number => {
      const now = new Date().toISOString()
      let updated = 0
      setRawNotifications((prev) =>
        prev.map((n) => {
          const effectiveUid =
            n.userId === DEMO_CURRENT_USER_SLOT ? currentUserId : n.userId
          if (
            effectiveUid === currentUserId &&
            (n.companyId === companyId || n.companyId === null) &&
            !n.isRead
          ) {
            updated += 1
            return { ...n, isRead: true, readAt: now }
          }
          return n
        })
      )
      return updated
    },
    [currentUserId]
  )

  const triggerAutomationEvent = React.useCallback(
    (
      input: TriggerAutomationEventInput
    ): AutomationExecutionLogRecord | null => {
      const idempKey =
        input.idempotencyKey ??
        `evt:${input.eventTrigger}:${input.referenceId ?? createId("ref")}:${new Date().toISOString().slice(0, 16)}`

      const alreadySucceeded = executionLogs.find(
        (l) =>
          l.companyId === input.companyId &&
          l.idempotencyKey === idempKey &&
          l.status === "Succeeded"
      )
      if (alreadySucceeded) {
        const skipped: AutomationExecutionLogRecord = {
          id: createId("alog"),
          companyId: input.companyId,
          ruleId: alreadySucceeded.ruleId,
          ruleName: alreadySucceeded.ruleName,
          eventTrigger: input.eventTrigger,
          idempotencyKey: idempKey,
          referenceType: input.referenceType ?? null,
          referenceId: input.referenceId ?? null,
          status: "Skipped",
          attemptCount: 1,
          maxAttempts: 3,
          nextRetryAt: null,
          recipientsNotified: 0,
          errorMessage: "Duplicate event prevented by idempotency key.",
          executedAt: new Date().toISOString(),
        }
        setExecutionLogs((prev) => [skipped, ...prev])
        return skipped
      }

      const activeRules = filterActiveRulesForTrigger(
        automationRules,
        input.companyId,
        input.eventTrigger
      )

      if (input.simulateTransientFailure) {
        const retrying: AutomationExecutionLogRecord = {
          id: createId("alog"),
          companyId: input.companyId,
          ruleId: activeRules[0]?.id ?? null,
          ruleName: activeRules[0]?.name ?? input.eventTrigger,
          eventTrigger: input.eventTrigger,
          idempotencyKey: idempKey,
          referenceType: input.referenceType ?? null,
          referenceId: input.referenceId ?? null,
          status: "Retrying",
          attemptCount: 1,
          maxAttempts: 3,
          nextRetryAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          recipientsNotified: 0,
          errorMessage:
            "Transient delivery worker timeout — scheduled for automatic retry.",
          executedAt: new Date().toISOString(),
        }
        setExecutionLogs((prev) => [retrying, ...prev])
        return retrying
      }

      const targetUserId = input.targetUserId ?? currentUserId
      const createdBatch: NotificationRecord[] = []
      const workingNotifications = [...notifications]
      const logsCreated: AutomationExecutionLogRecord[] = []

      if (activeRules.length > 0) {
        for (const rule of activeRules) {
          let notifiedCount = 0
          for (const action of rule.actions) {
            const { created } = createIdempotentNotification({
              existingNotifications: [
                ...workingNotifications,
                ...createdBatch,
              ],
              preferences,
              companyId: input.companyId,
              userId: targetUserId,
              title: action.titleTemplate,
              message: input.summary?.trim() || action.messageTemplate,
              notificationType: action.notificationType,
              category: action.category,
              referenceType: input.referenceType ?? null,
              referenceId: input.referenceId ?? null,
              actionRoute: action.actionRoute,
              isMandatory: action.isMandatory || rule.isMandatory,
              idempotencyKey: `${idempKey}:${action.id}`,
            })
            if (created) {
              createdBatch.push(created)
              notifiedCount += 1
            }
          }

          logsCreated.push({
            id: createId("alog"),
            companyId: input.companyId,
            ruleId: rule.id,
            ruleName: rule.name,
            eventTrigger: input.eventTrigger,
            idempotencyKey: idempKey,
            referenceType: input.referenceType ?? null,
            referenceId: input.referenceId ?? null,
            status: "Succeeded",
            attemptCount: 1,
            maxAttempts: 3,
            nextRetryAt: null,
            recipientsNotified: notifiedCount,
            errorMessage: null,
            executedAt: new Date().toISOString(),
          })
        }
      } else {
        // Fallback direct catalog event dispatch if no custom rule matches
        const catalog = NOTIFICATION_EVENT_CATALOG.find(
          (c) => c.defaultTrigger === input.eventTrigger
        )
        if (catalog) {
          const { created } = createIdempotentNotification({
            existingNotifications: workingNotifications,
            preferences,
            companyId: input.companyId,
            userId: targetUserId,
            title: catalog.label,
            message: input.summary?.trim() || catalog.description,
            notificationType: catalog.type,
            category: catalog.category,
            referenceType: input.referenceType ?? null,
            referenceId: input.referenceId ?? null,
            actionRoute: catalog.actionRoute,
            isMandatory: catalog.isMandatoryPolicy,
            idempotencyKey: idempKey,
          })
          if (created) createdBatch.push(created)
          logsCreated.push({
            id: createId("alog"),
            companyId: input.companyId,
            ruleId: null,
            ruleName: `Direct Event: ${catalog.label}`,
            eventTrigger: input.eventTrigger,
            idempotencyKey: idempKey,
            referenceType: input.referenceType ?? null,
            referenceId: input.referenceId ?? null,
            status: "Succeeded",
            attemptCount: 1,
            maxAttempts: 3,
            nextRetryAt: null,
            recipientsNotified: created ? 1 : 0,
            errorMessage: null,
            executedAt: new Date().toISOString(),
          })
        }
      }

      if (createdBatch.length > 0) {
        setRawNotifications((prev) => [...createdBatch, ...prev])
      }
      if (logsCreated.length > 0) {
        setExecutionLogs((prev) => [...logsCreated, ...prev])
      }

      return logsCreated[0] ?? null
    },
    [
      automationRules,
      executionLogs,
      notifications,
      preferences,
      currentUserId,
    ]
  )

  const runReminderScanNow = React.useCallback(
    (companyId: string): { dispatched: number; skippedDuplicates: number } => {
      const nowIso = new Date().toISOString()
      const todayIso = nowIso.slice(0, 10)
      const candidates = resolveReminderCandidates({
        companyId,
        todayIso,
        nowIso,
        reminderConfigs,
        followups,
        tasks,
        invoices,
        expenses,
        leaveRequests,
        staff,
      })

      let dispatched = 0
      let skippedDuplicates = 0

      for (const cand of candidates) {
        const res = triggerAutomationEvent({
          companyId,
          eventTrigger: cand.trigger,
          referenceType: cand.referenceType,
          referenceId: cand.referenceId,
          idempotencyKey: cand.idempotencyKey,
          summary: cand.summary,
        })
        if (res?.status === "Skipped") skippedDuplicates += 1
        else if (res?.status === "Succeeded") dispatched += 1
      }

      return { dispatched, skippedDuplicates }
    },
    [
      reminderConfigs,
      followups,
      tasks,
      invoices,
      expenses,
      leaveRequests,
      staff,
      triggerAutomationEvent,
    ]
  )

  const retryFailedLog = React.useCallback(
    (companyId: string, logId: string, succeedNow: boolean = true) => {
      const target = executionLogs.find(
        (l) => l.id === logId && l.companyId === companyId
      )
      if (!target) {
        throw new Error("Execution log entry not found.")
      }
      if (succeedNow) {
        triggerAutomationEvent({
          companyId,
          eventTrigger: target.eventTrigger,
          referenceType: target.referenceType,
          referenceId: target.referenceId,
          idempotencyKey: `${target.idempotencyKey}:retry:${target.attemptCount + 1}`,
          summary: `Recovered retry #${target.attemptCount + 1} for ${target.ruleName}`,
        })
      }
      setExecutionLogs((prev) =>
        prev.map((l) =>
          l.id === logId && l.companyId === companyId
            ? advanceRetryExecutionLog(l, succeedNow)
            : l
        )
      )
    },
    [executionLogs, triggerAutomationEvent]
  )

  const togglePreference = React.useCallback(
    (
      companyId: string,
      notificationType: NotificationEventType,
      isEnabled: boolean
    ) => {
      const existing = preferences.find(
        (p) =>
          p.companyId === companyId && p.notificationType === notificationType
      )
      if (existing?.isLockedByPolicy && !isEnabled) {
        throw new Error(
          "Company security and approval notifications cannot be disabled by user preferences."
        )
      }
      const now = new Date().toISOString()
      setPreferences((prev) =>
        prev.map((p) =>
          p.companyId === companyId && p.notificationType === notificationType
            ? { ...p, isEnabled, updatedAt: now }
            : p
        )
      )
    },
    [preferences]
  )

  const toggleAutomationRule = React.useCallback(
    (
      companyId: string,
      ruleId: string,
      isActive: boolean,
      actorName: string
    ) => {
      if (!canManageAutomation) {
        throw new Error(
          "Automation rule management requires Company Admin or Super Admin permission."
        )
      }
      const target = automationRules.find(
        (r) => r.id === ruleId && r.companyId === companyId
      )
      if (!target) {
        throw new Error("Automation rule not found in this company.")
      }
      if (target.isMandatory && !isActive) {
        throw new Error(
          "Mandatory compliance/escalation rules cannot be deactivated."
        )
      }

      const now = new Date().toISOString()
      setAutomationRules((prev) =>
        prev.map((r) =>
          r.id === ruleId && r.companyId === companyId
            ? { ...r, isActive, updatedAt: now }
            : r
        )
      )
      setAuditLogs((prev) => [
        {
          id: createId("aaud"),
          companyId,
          actorName,
          ruleId,
          action: "RULE_TOGGLED",
          summary: `${isActive ? "Activated" : "Paused"} rule "${target.name}"`,
          createdAt: now,
        },
        ...prev,
      ])
    },
    [canManageAutomation, automationRules]
  )

  const createAutomationRule = React.useCallback(
    (input: CreateAutomationRuleInput): AutomationRuleRecord => {
      if (!canManageAutomation) {
        throw new Error(
          "Automation rule creation requires Company Admin or Super Admin permission."
        )
      }
      if (!input.name.trim()) {
        throw new Error("Rule name is required.")
      }

      const now = new Date().toISOString()
      const ruleId = createId("aut")
      const created: AutomationRuleRecord = {
        id: ruleId,
        companyId: input.companyId,
        name: input.name.trim(),
        description: input.description.trim(),
        eventTrigger: input.eventTrigger,
        conditionSummary: "Active company membership & validated event payload",
        isMandatory: input.isMandatory,
        isActive: true,
        createdByName: input.actorName,
        createdAt: now,
        updatedAt: now,
        actions: [
          {
            id: createId("act"),
            companyId: input.companyId,
            ruleId,
            actionType: input.actionType,
            notificationType: input.notificationType,
            category: input.category,
            titleTemplate: input.titleTemplate.trim() || input.name.trim(),
            messageTemplate:
              input.messageTemplate.trim() || input.description.trim(),
            actionRoute: input.actionRoute || "/notifications",
            isMandatory: input.isMandatory,
            sortOrder: 1,
          },
        ],
      }

      setAutomationRules((prev) => [created, ...prev])
      setAuditLogs((prev) => [
        {
          id: createId("aaud"),
          companyId: input.companyId,
          actorName: input.actorName,
          ruleId,
          action: "RULE_CREATED",
          summary: `Created structured rule "${created.name}" (${created.eventTrigger})`,
          createdAt: now,
        },
        ...prev,
      ])
      return created
    },
    [canManageAutomation]
  )

  const updateReminderConfig = React.useCallback(
    (
      companyId: string,
      configId: string,
      patch: Partial<
        Pick<
          ReminderConfigRecord,
          "leadHoursBefore" | "repeatIntervalHours" | "notifyManager" | "isActive"
        >
      >,
      actorName: string
    ) => {
      if (!canManageAutomation) {
        throw new Error(
          "Reminder configuration requires Company Admin or Super Admin permission."
        )
      }
      const target = reminderConfigs.find(
        (c) => c.id === configId && c.companyId === companyId
      )
      if (!target) {
        throw new Error("Reminder configuration not found.")
      }
      const now = new Date().toISOString()
      setReminderConfigs((prev) =>
        prev.map((c) =>
          c.id === configId && c.companyId === companyId
            ? { ...c, ...patch, updatedAt: now }
            : c
        )
      )
      setAuditLogs((prev) => [
        {
          id: createId("aaud"),
          companyId,
          actorName,
          ruleId: null,
          action: "REMINDER_CONFIG_UPDATED",
          summary: `Updated "${target.label}" lead window / activation`,
          createdAt: now,
        },
        ...prev,
      ])
    },
    [canManageAutomation, reminderConfigs]
  )

  const value = React.useMemo<NotificationContextValue>(
    () => ({
      notifications,
      preferences,
      reminderConfigs,
      automationRules,
      executionLogs,
      auditLogs,
      getCompanyNotifications,
      getUnreadCount,
      markAsRead,
      markAllAsRead,
      triggerAutomationEvent,
      runReminderScanNow,
      retryFailedLog,
      togglePreference,
      toggleAutomationRule,
      createAutomationRule,
      updateReminderConfig,
    }),
    [
      notifications,
      preferences,
      reminderConfigs,
      automationRules,
      executionLogs,
      auditLogs,
      getCompanyNotifications,
      getUnreadCount,
      markAsRead,
      markAllAsRead,
      triggerAutomationEvent,
      runReminderScanNow,
      retryFailedLog,
      togglePreference,
      toggleAutomationRule,
      createAutomationRule,
      updateReminderConfig,
    ]
  )

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  )
}
