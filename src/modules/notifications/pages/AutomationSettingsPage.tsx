import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { Clock, Plus, Play, ShieldCheck, Zap } from "lucide-react"
import { PageHeading, StatusBadge } from "@/components/common"
import { FormDialog } from "@/components/dialogs"
import {
  CheckboxInput,
  NumberInput,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { NOTIFICATION_EVENT_CATALOG } from "@/config/notifications-demo"
import { useAuth } from "@/hooks/use-auth"
import { useNotifications } from "@/hooks/use-notifications"
import { useToast } from "@/hooks/use-toast"
import type {
  AutomationActionType,
  AutomationTriggerKey,
  NotificationCategory,
  NotificationEventType,
} from "@/types/notifications"
import { NotificationSubNav } from "../components/NotificationSubNav"

const ACTION_TYPES: Array<{ value: AutomationActionType; label: string }> = [
  { value: "notify_assignee", label: "Notify Assigned Employee" },
  { value: "notify_manager", label: "Notify Department / Team Manager" },
  { value: "notify_approver", label: "Notify Authorized Approver" },
  { value: "notify_finance_staff", label: "Notify Finance Staff" },
  { value: "notify_project_manager", label: "Notify Project Manager" },
  { value: "notify_actor", label: "Notify Requesting Actor" },
]

export const AutomationSettingsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user, hasRole, hasPermission } = useAuth()
  const {
    automationRules,
    reminderConfigs,
    toggleAutomationRule,
    createAutomationRule,
    updateReminderConfig,
    runReminderScanNow,
  } = useNotifications()
  const { success, error: toastError } = useToast()

  const canManage =
    hasRole(["Super Admin", "Administrator"]) || hasPermission("settings:manage")

  const companyRules = React.useMemo(
    () => automationRules.filter((r) => r.companyId === activeCompany.id),
    [automationRules, activeCompany.id]
  )
  const companyReminders = React.useMemo(
    () => reminderConfigs.filter((c) => c.companyId === activeCompany.id),
    [reminderConfigs, activeCompany.id]
  )

  const [isAddOpen, setIsAddOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [trigger, setTrigger] =
    React.useState<AutomationTriggerKey>("crm.lead_assigned")
  const [actionType, setActionType] =
    React.useState<AutomationActionType>("notify_assignee")
  const [titleTemplate, setTitleTemplate] = React.useState("")
  const [messageTemplate, setMessageTemplate] = React.useState("")
  const [isMandatory, setIsMandatory] = React.useState(false)

  const handleToggleRule = (ruleId: string, nextActive: boolean) => {
    try {
      toggleAutomationRule(
        activeCompany.id,
        ruleId,
        nextActive,
        user?.name ?? "Company Admin"
      )
      success("Automation rule updated")
    } catch (err) {
      toastError(
        "Rule update blocked",
        err instanceof Error ? err.message : "Permission error"
      )
    }
  }

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault()
    const matchedCatalog =
      NOTIFICATION_EVENT_CATALOG.find((c) => c.defaultTrigger === trigger) ??
      NOTIFICATION_EVENT_CATALOG[0]

    try {
      const created = createAutomationRule({
        companyId: activeCompany.id,
        name,
        description,
        eventTrigger: trigger,
        actionType,
        notificationType: matchedCatalog.type as NotificationEventType,
        category: matchedCatalog.category as NotificationCategory,
        titleTemplate: titleTemplate || matchedCatalog.label,
        messageTemplate: messageTemplate || matchedCatalog.description,
        actionRoute: matchedCatalog.actionRoute,
        isMandatory,
        actorName: user?.name ?? "Company Admin",
      })
      success("Automation rule created", `Activated "${created.name}".`)
      setIsAddOpen(false)
      setName("")
      setDescription("")
      setTitleTemplate("")
      setMessageTemplate("")
    } catch (err) {
      toastError(
        "Unable to create rule",
        err instanceof Error ? err.message : "Permission denied"
      )
    }
  }

  const handleRunReminderPreview = () => {
    const res = runReminderScanNow(activeCompany.id)
    success(
      "Reminder scan completed",
      `Dispatched ${res.dispatched} new reminder(s); skipped ${res.skippedDuplicates} duplicate(s).`
    )
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Automation Rules & Reminder Schedules"
        description={`Predefined, validated event-action workflows and reminder lead times for ${activeCompany.name}. Arbitrary SQL or code execution is strictly disallowed.`}
        breadcrumbs={[
          { label: "Notifications", href: "/notifications" },
          { label: "Automation & Reminders" },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleRunReminderPreview}
            >
              <Play className="mr-1.5 h-3.5 w-3.5" />
              Run Reminder Scan Preview
            </Button>
            <Button
              size="sm"
              disabled={!canManage}
              onClick={() => setIsAddOpen(true)}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              New Automation Rule
            </Button>
          </div>
        }
      />

      <NotificationSubNav />

      <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <span>
          <strong>Background Scheduling Architecture:</strong> Server-side
          scheduled jobs use Supabase Edge Function{" "}
          <code>process-reminders</code> invoking{" "}
          <code>run_scheduled_reminders_batch()</code> and{" "}
          <code>retry_failed_automation_jobs()</code> (not reliant on open
          browser tabs). Manual scan above runs against current workspace data
          only for interactive verification.
        </span>
      </div>

      {/* Configurable Reminder Schedules */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-primary" />
            Configurable Reminder Timings
          </CardTitle>
          <CardDescription>
            Idempotent lead-time windows preventing duplicate reminders per day
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {companyReminders.map((cfg) => (
            <div
              key={cfg.id}
              className="flex flex-col justify-between gap-3 rounded-lg border border-border p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{cfg.label}</div>
                  <div className="text-xs text-muted-foreground">
                    Key: <code>{cfg.reminderKey}</code> · Escalate Manager:{" "}
                    {cfg.notifyManager ? "Yes" : "No"}
                  </div>
                </div>
                <CheckboxInput
                  label={cfg.isActive ? "Active" : "Paused"}
                  checked={cfg.isActive}
                  disabled={!canManage}
                  onChange={(e) =>
                    updateReminderConfig(
                      activeCompany.id,
                      cfg.id,
                      { isActive: e.target.checked },
                      user?.name ?? "Company Admin"
                    )
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <NumberInput
                  label="Lead Hours Before"
                  value={cfg.leadHoursBefore}
                  min={0}
                  max={720}
                  disabled={!canManage}
                  onChange={(e) =>
                    updateReminderConfig(
                      activeCompany.id,
                      cfg.id,
                      { leadHoursBefore: Math.max(0, Number(e.target.value) || 0) },
                      user?.name ?? "Company Admin"
                    )
                  }
                />
                <NumberInput
                  label="Repeat Window (h)"
                  value={cfg.repeatIntervalHours}
                  min={1}
                  max={168}
                  disabled={!canManage}
                  onChange={(e) =>
                    updateReminderConfig(
                      activeCompany.id,
                      cfg.id,
                      {
                        repeatIntervalHours: Math.max(
                          1,
                          Number(e.target.value) || 24
                        ),
                      },
                      user?.name ?? "Company Admin"
                    )
                  }
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Automation Rules List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Zap className="h-4 w-4 text-primary" />
            Configured Event-Driven Rules ({companyRules.length})
          </CardTitle>
          <CardDescription>
            Predefined triggers and validated recipient actions only
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {companyRules.map((rule) => (
            <div
              key={rule.id}
              className="flex flex-col justify-between gap-3 rounded-lg border border-border p-3.5 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{rule.name}</span>
                  <StatusBadge
                    status={rule.isActive ? "active" : "inactive"}
                    variant={rule.isActive ? "success" : "outline"}
                    label={rule.isActive ? "Active" : "Paused"}
                  />
                  {rule.isMandatory && (
                    <StatusBadge
                      status="Mandatory"
                      variant="warning"
                      label="Policy Locked"
                      showDot={false}
                    />
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {rule.description}
                </p>
                <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                  <span>
                    Trigger: <code>{rule.eventTrigger}</code>
                  </span>
                  <span>·</span>
                  <span>
                    Actions:{" "}
                    {rule.actions.map((a) => a.actionType).join(", ")}
                  </span>
                </div>
              </div>
              <CheckboxInput
                label={rule.isActive ? "Enabled" : "Disabled"}
                checked={rule.isActive}
                disabled={!canManage || rule.isMandatory}
                onChange={(e) => handleToggleRule(rule.id, e.target.checked)}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <FormDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        title="Create Predefined Automation Rule"
        description="Uses validated system triggers and predefined notification actions only."
        submitLabel="Create Rule"
        onSubmit={handleCreateRule}
      >
        <TextInput
          label="Rule Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Escalate high-value invoice overdue alerts"
          required
        />
        <TextareaInput
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Condition and business rationale..."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectInput
            label="Predefined Event Trigger"
            value={trigger}
            onChange={(e) => setTrigger(e.target.value as AutomationTriggerKey)}
            options={NOTIFICATION_EVENT_CATALOG.map((c) => ({
              value: c.defaultTrigger,
              label: `[${c.category}] ${c.defaultTrigger}`,
            }))}
          />
          <SelectInput
            label="Predefined Recipient Action"
            value={actionType}
            onChange={(e) =>
              setActionType(e.target.value as AutomationActionType)
            }
            options={ACTION_TYPES}
          />
        </div>
        <TextInput
          label="Notification Title Template"
          value={titleTemplate}
          onChange={(e) => setTitleTemplate(e.target.value)}
          placeholder="Action Required"
        />
        <TextInput
          label="Default Message Template"
          value={messageTemplate}
          onChange={(e) => setMessageTemplate(e.target.value)}
          placeholder="Automatically triggered notification message"
        />
        <CheckboxInput
          label="Lock as mandatory compliance rule (cannot be muted by users)"
          checked={isMandatory}
          onChange={(e) => setIsMandatory(e.target.checked)}
        />
      </FormDialog>
    </div>
  )
}
