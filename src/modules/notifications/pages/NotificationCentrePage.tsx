import * as React from "react"
import { useNavigate, useOutletContext } from "react-router-dom"
import {
  Bell,
  CheckCheck,
  ExternalLink,
  Play,
  ShieldAlert,
} from "lucide-react"
import {
  EmptyState,
  PageHeading,
  SearchBar,
  StatusBadge,
} from "@/components/common"
import { CheckboxInput, SelectInput, TextInput } from "@/components/forms"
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
import { useNotifications } from "@/hooks/use-notifications"
import { useToast } from "@/hooks/use-toast"
import type {
  AutomationTriggerKey,
  NotificationCategory,
  NotificationRecord,
} from "@/types/notifications"
import { NotificationSubNav } from "../components/NotificationSubNav"

const CATEGORIES: Array<"All" | NotificationCategory> = [
  "All",
  "CRM",
  "Projects & Tasks",
  "Performance",
  "HR",
  "Finance",
  "Platform",
]

export const NotificationCentrePage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const navigate = useNavigate()
  const {
    getCompanyNotifications,
    getUnreadCount,
    markAsRead,
    markAllAsRead,
    triggerAutomationEvent,
  } = useNotifications()
  const { success, info, error: toastError } = useToast()

  const companyNotifications = getCompanyNotifications(activeCompany.id)
  const unreadCount = getUnreadCount(activeCompany.id)

  const [category, setCategory] = React.useState<"All" | NotificationCategory>(
    "All"
  )
  const [unreadOnly, setUnreadOnly] = React.useState(false)
  const [search, setSearch] = React.useState("")

  const [selectedTrigger, setSelectedTrigger] =
    React.useState<AutomationTriggerKey>("crm.lead_assigned")
  const [eventSummary, setEventSummary] = React.useState("")
  const [customIdempKey, setCustomIdempKey] = React.useState("")
  const [simulateFailure, setSimulateFailure] = React.useState(false)

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return companyNotifications.filter((n) => {
      if (category !== "All" && n.category !== category) return false
      if (unreadOnly && n.isRead) return false
      if (
        q &&
        !n.title.toLowerCase().includes(q) &&
        !n.message.toLowerCase().includes(q) &&
        !n.notificationType.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [companyNotifications, category, unreadOnly, search])

  const handleOpenNotification = (notif: NotificationRecord) => {
    markAsRead(notif.id)
    if (notif.actionRoute) {
      navigate(notif.actionRoute)
    }
  }

  const handleMarkAll = () => {
    const count = markAllAsRead(activeCompany.id)
    if (count > 0) {
      success("All caught up", `Marked ${count} notification(s) as read.`)
    } else {
      info("No unread alerts", "All notifications are already read.")
    }
  }

  const handleDispatchEvent = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const log = triggerAutomationEvent({
        companyId: activeCompany.id,
        eventTrigger: selectedTrigger,
        referenceType: "manual_trigger",
        referenceId: "demo-ref",
        idempotencyKey: customIdempKey.trim() || undefined,
        summary: eventSummary.trim() || undefined,
        simulateTransientFailure: simulateFailure,
      })
      if (log?.status === "Skipped") {
        info(
          "Duplicate event skipped",
          "Idempotency key already succeeded; prevented duplicate notification."
        )
      } else if (log?.status === "Retrying") {
        toastError(
          "Transient delivery failure queued for retry",
          "View and retry in Automation Execution History."
        )
      } else {
        success(
          "Event dispatched",
          `Rule "${log?.ruleName}" notified ${log?.recipientsNotified ?? 0} recipient(s).`
        )
      }
    } catch (err) {
      toastError(
        "Dispatch blocked",
        err instanceof Error ? err.message : "Error"
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Notification Centre"
        description={`User-isolated, company-scoped in-app inbox for ${activeCompany.name}. Click any notification to mark read and open the linked ERP record.`}
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Notifications" },
        ]}
        badge={
          <StatusBadge
            status={unreadCount > 0 ? "pending" : "active"}
            variant={unreadCount > 0 ? "info" : "success"}
            label={`${unreadCount} Unread`}
          />
        }
        actions={
          <Button size="sm" variant="outline" onClick={handleMarkAll}>
            <CheckCheck className="mr-1.5 h-4 w-4" />
            Mark All Read
          </Button>
        }
      />

      <NotificationSubNav />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  category === cat
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <SearchBar
              value={search}
              onValueChange={setSearch}
              placeholder="Search notifications by title, event, or message..."
              containerClassName="flex-1"
            />
            <CheckboxInput
              label="Unread only"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
            />
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="No matching notifications"
              description="You have no notifications matching the selected category or filter."
            />
          ) : (
            <div className="space-y-2.5">
              {filtered.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleOpenNotification(notif)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      handleOpenNotification(notif)
                    }
                  }}
                  className={`flex cursor-pointer flex-col justify-between gap-2 rounded-lg border p-3.5 transition-colors sm:flex-row sm:items-center ${
                    notif.isRead
                      ? "border-border bg-card/60"
                      : "border-primary/40 bg-primary/5"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!notif.isRead && (
                        <span className="h-2 w-2 rounded-full bg-primary" />
                      )}
                      <span className="text-sm font-semibold">
                        {notif.title}
                      </span>
                      <StatusBadge
                        status={notif.category}
                        variant="outline"
                        label={notif.category}
                        showDot={false}
                      />
                      {notif.isMandatory && (
                        <StatusBadge
                          status="Mandatory"
                          variant="warning"
                          label="Mandatory Policy"
                          showDot={false}
                        />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {notif.message}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {notif.createdAt.slice(0, 19).replace("T", " ")} · Target:{" "}
                      <code>{notif.actionRoute}</code>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {!notif.isRead && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation()
                          markAsRead(notif.id)
                        }}
                      >
                        Mark read
                      </Button>
                    )}
                    <ExternalLink className="h-4 w-4 text-muted-foreground" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4 text-primary" />
              Event Trigger & Deduplication Tester
            </CardTitle>
            <CardDescription>
              Dispatch any ERP business event through active automation rules
              (supports idempotency key & retry simulation).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleDispatchEvent} className="space-y-3">
              <SelectInput
                label="Business Event Trigger"
                value={selectedTrigger}
                onChange={(e) =>
                  setSelectedTrigger(e.target.value as AutomationTriggerKey)
                }
                options={NOTIFICATION_EVENT_CATALOG.map((item) => ({
                  value: item.defaultTrigger,
                  label: `[${item.category}] ${item.label}`,
                }))}
              />
              <TextInput
                label="Custom Event Summary (Optional)"
                value={eventSummary}
                onChange={(e) => setEventSummary(e.target.value)}
                placeholder="e.g. Lead Vanguard assigned to Maya"
              />
              <TextInput
                label="Idempotency Key (Optional)"
                value={customIdempKey}
                onChange={(e) => setCustomIdempKey(e.target.value)}
                placeholder="Reuse same key to test duplicate block"
              />
              <CheckboxInput
                label="Simulate transient worker failure (queues retry)"
                checked={simulateFailure}
                onChange={(e) => setSimulateFailure(e.target.checked)}
              />
              <Button type="submit" size="sm" className="w-full">
                <Play className="mr-1.5 h-3.5 w-3.5" />
                Dispatch Automation Event
              </Button>
              <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Reusing the same idempotency key logs a Skipped entry and avoids
                sending duplicate alerts.
              </p>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
