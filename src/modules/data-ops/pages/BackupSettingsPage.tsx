import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { ShieldCheck } from "lucide-react"
import { PageHeading, StatusBadge } from "@/components/common"
import { CheckboxInput, NumberInput, SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAuth } from "@/hooks/use-auth"
import { useDataOps } from "@/hooks/use-data-ops"
import { useToast } from "@/hooks/use-toast"
import type { BackupType } from "@/types/data-ops"
import { DataOpsSubNav } from "../components/DataOpsSubNav"

export const BackupSettingsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { hasRole } = useAuth()
  const { backupSchedules, auditLogs, updateBackupSchedule } = useDataOps()
  const { success, error: toastError } = useToast()

  const isSuperAdmin = hasRole(["Super Admin"])
  const visibleSchedules = React.useMemo(
    () =>
      backupSchedules.filter(
        (s) =>
          s.companyId === activeCompany.id ||
          (s.scope === "Platform" && isSuperAdmin)
      ),
    [backupSchedules, activeCompany.id, isSuperAdmin]
  )

  const handleUpdate = (
    id: string,
    patch: Parameters<typeof updateBackupSchedule>[1]
  ) => {
    try {
      updateBackupSchedule(id, patch)
      success("Backup schedule updated")
    } catch (err) {
      toastError(
        "Update blocked",
        err instanceof Error ? err.message : "Permission denied"
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Backup Policies & Schedule Settings"
        description={`Configure Daily / Weekly snapshot schedules, retention days, and failure notifications for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Backup Dashboard", href: "/data/backups" },
          { label: "Settings" },
        ]}
      />

      <DataOpsSubNav />

      <div className="grid gap-6 lg:grid-cols-2">
        {visibleSchedules.map((sched) => (
          <Card key={sched.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">
                  {sched.scope} Backup Schedule
                </CardTitle>
                <StatusBadge
                  status={sched.isActive ? "active" : "inactive"}
                  variant={sched.isActive ? "success" : "outline"}
                  label={sched.isActive ? "Active" : "Paused"}
                />
              </div>
              <CardDescription>
                Storage target: Private `erp-backups` bucket (separate from
                Google Drive)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectInput
                  label="Frequency"
                  value={sched.frequency}
                  onChange={(e) =>
                    handleUpdate(sched.id, {
                      frequency: e.target.value as BackupType,
                    })
                  }
                  options={[
                    { value: "Daily", label: "Daily" },
                    { value: "Weekly", label: "Weekly" },
                    { value: "Manual", label: "Manual Only" },
                  ]}
                />
                <NumberInput
                  label="Retention Days"
                  value={sched.retentionDays}
                  min={1}
                  max={3650}
                  onChange={(e) =>
                    handleUpdate(sched.id, {
                      retentionDays: Math.max(1, Number(e.target.value) || 30),
                    })
                  }
                />
              </div>
              <div className="flex flex-wrap gap-4">
                <CheckboxInput
                  label="Schedule enabled"
                  checked={sched.isActive}
                  onChange={(e) =>
                    handleUpdate(sched.id, { isActive: e.target.checked })
                  }
                />
                <CheckboxInput
                  label="Notify administrators on failure"
                  checked={sched.notifyOnFailure}
                  onChange={(e) =>
                    handleUpdate(sched.id, { notifyOnFailure: e.target.checked })
                  }
                />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Import, Backup & Restore Audit Log ({auditLogs.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {auditLogs.length === 0 ? (
            <p className="text-muted-foreground">
              Audit events appear automatically for every import rollback,
              backup creation, checksum verification, and restore operation.
            </p>
          ) : (
            auditLogs.slice(0, 12).map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-3 py-1.5"
              >
                <span>
                  <strong>{a.actorName}</strong> · <code>{a.action}</code> —{" "}
                  {a.summary}
                </span>
                <span className="text-muted-foreground">
                  {a.createdAt.slice(0, 19).replace("T", " ")}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
