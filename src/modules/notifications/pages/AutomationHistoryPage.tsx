import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { RotateCw } from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useNotifications } from "@/hooks/use-notifications"
import { useToast } from "@/hooks/use-toast"
import type { AutomationExecutionLogRecord } from "@/types/notifications"
import { NotificationSubNav } from "../components/NotificationSubNav"

export const AutomationHistoryPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { executionLogs, auditLogs, retryFailedLog } = useNotifications()
  const { success, error: toastError } = useToast()

  const companyLogs = React.useMemo(
    () => executionLogs.filter((l) => l.companyId === activeCompany.id),
    [executionLogs, activeCompany.id]
  )
  const companyAudits = React.useMemo(
    () => auditLogs.filter((a) => a.companyId === activeCompany.id),
    [auditLogs, activeCompany.id]
  )

  const handleRetry = (log: AutomationExecutionLogRecord) => {
    try {
      retryFailedLog(activeCompany.id, log.id, true)
      success("Retry succeeded", `Re-executed rule "${log.ruleName}".`)
    } catch (err) {
      toastError(
        "Retry failed",
        err instanceof Error ? err.message : "Error"
      )
    }
  }

  const statusVariant = (status: AutomationExecutionLogRecord["status"]) => {
    switch (status) {
      case "Succeeded":
        return "success" as const
      case "Retrying":
        return "warning" as const
      case "Failed":
        return "destructive" as const
      case "Skipped":
        return "info" as const
      default:
        return "outline" as const
    }
  }

  const columns: DataTableColumn<AutomationExecutionLogRecord>[] = [
    {
      id: "rule",
      header: "Rule / Event",
      accessorKey: "ruleName",
      sortable: true,
      cell: (r) => (
        <div>
          <div className="font-semibold">{r.ruleName}</div>
          <div className="text-xs text-muted-foreground">
            <code>{r.eventTrigger}</code> · Idemp:{" "}
            <code>{r.idempotencyKey}</code>
          </div>
        </div>
      ),
    },
    {
      id: "attempts",
      header: "Attempts",
      align: "right",
      cell: (r) => `${r.attemptCount} / ${r.maxAttempts}`,
    },
    {
      id: "recipients",
      header: "Notified",
      accessorKey: "recipientsNotified",
      align: "right",
    },
    {
      id: "status",
      header: "Status",
      cell: (r) => (
        <div className="space-y-0.5">
          <StatusBadge
            status={r.status}
            variant={statusVariant(r.status)}
            label={r.status}
          />
          {r.errorMessage && (
            <div className="text-[11px] text-muted-foreground">
              {r.errorMessage}
            </div>
          )}
        </div>
      ),
    },
    {
      id: "time",
      header: "Executed At",
      cell: (r) => r.executedAt.slice(0, 19).replace("T", " "),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Automation Execution History & Retry Queue"
        description={`Inspect dispatched events, idempotent skips, failed jobs, retry attempts, and automation configuration audits for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Notifications", href: "/notifications" },
          { label: "Execution History" },
        ]}
      />

      <NotificationSubNav />

      {companyLogs.length === 0 ? (
        <EmptyState
          title="No automation executions logged yet"
          description="Dispatch an event from Notification Centre or run a Reminder Scan Preview under Automation & Reminders."
        />
      ) : (
        <DataTable
          data={companyLogs}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search trigger, rule, or idempotency key..."
          paginated
          pageSize={10}
          actions={[
            {
              label: "Retry Execution Now",
              icon: RotateCw,
              disabled: (row) =>
                row.status !== "Retrying" && row.status !== "Failed",
              onClick: handleRetry,
            },
          ]}
        />
      )}

      {companyAudits.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Automation Rule & Reminder Audit Log
            </CardTitle>
            <CardDescription>
              Tracks authorized admin rule creations, toggles, and schedule updates
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {companyAudits.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-3 py-2"
              >
                <span>
                  <strong>{a.actorName}</strong> · <code>{a.action}</code> —{" "}
                  {a.summary}
                </span>
                <span className="text-muted-foreground">
                  {a.createdAt.slice(0, 19).replace("T", " ")}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
