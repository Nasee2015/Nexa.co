import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { RotateCcw, ShieldAlert } from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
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
import { useAuth } from "@/hooks/use-auth"
import { useDataOps } from "@/hooks/use-data-ops"
import { useToast } from "@/hooks/use-toast"
import { formatFileSize } from "@/services/documents"
import { DataOpsSubNav } from "../components/DataOpsSubNav"

export const RestoreManagementPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { hasRole } = useAuth()
  const { backupRecords, restoreRecords, executeSafeRestore } = useDataOps()
  const { success, error: toastError } = useToast()

  const isSuperAdmin = hasRole(["Super Admin"])
  const eligibleBackups = React.useMemo(
    () =>
      backupRecords.filter(
        (b) =>
          b.backupStatus !== "Failed" &&
          (b.companyId === activeCompany.id ||
            (b.backupScope === "Platform" && isSuperAdmin))
      ),
    [backupRecords, activeCompany.id, isSuperAdmin]
  )

  const [selectedBackupId, setSelectedBackupId] = React.useState("")
  const selectedBackup =
    eligibleBackups.find((b) => b.id === selectedBackupId) ??
    eligibleBackups[0] ??
    null

  const [authConfirmed, setAuthConfirmed] = React.useState(false)
  const [notes, setNotes] = React.useState("")
  const [isRestoring, setIsRestoring] = React.useState(false)

  const visibleRestores = React.useMemo(
    () =>
      restoreRecords.filter(
        (r) =>
          r.companyId === activeCompany.id ||
          (r.restoreScope === "Platform" && isSuperAdmin)
      ),
    [restoreRecords, activeCompany.id, isSuperAdmin]
  )

  const handleRestore = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedBackup) return
    setIsRestoring(true)
    try {
      const res = await executeSafeRestore({
        backupId: selectedBackup.id,
        targetCompanyId:
          selectedBackup.backupScope === "Platform" ? null : activeCompany.id,
        authorizationConfirmed: authConfirmed,
        notes,
      })
      success(
        `Controlled restore ${res.restoreStatus}`,
        `Pre-restore safety backup ${res.preRestoreSnapshotId} captured; data integrity check passed.`
      )
      setAuthConfirmed(false)
      setNotes("")
    } catch (err) {
      toastError(
        "Restore blocked",
        err instanceof Error ? err.message : "Safety check failed"
      )
    } finally {
      setIsRestoring(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Controlled Restore Management"
        description={`Execute verified, tenant-isolated restores for ${activeCompany.name}. Cross-company overwrites and unverified snapshots are strictly blocked.`}
        breadcrumbs={[
          { label: "Backup Dashboard", href: "/data/backups" },
          { label: "Restore" },
        ]}
      />

      <DataOpsSubNav />

      <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <span>
          <strong>Critical Isolation Safeguard:</strong> Company restores can
          only target the exact `company_id` recorded on a{" "}
          <strong>Verified</strong> backup, require explicit authorization, and
          automatically capture a pre-restore safety snapshot before completion.
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Initiate Verified Restore
            </CardTitle>
            <CardDescription>
              Inspect backup checksum & record counts prior to confirmation
            </CardDescription>
          </CardHeader>
          <CardContent>
            {eligibleBackups.length === 0 ? (
              <EmptyState
                title="No backups available to restore"
                description="Create and verify a backup snapshot under Backup Dashboard first."
              />
            ) : (
              <form onSubmit={handleRestore} className="space-y-4">
                <SelectInput
                  label="Select Backup Snapshot"
                  value={selectedBackup?.id ?? ""}
                  onChange={(e) => setSelectedBackupId(e.target.value)}
                  options={eligibleBackups.map((b) => ({
                    value: b.id,
                    label: `${b.backupScope} · ${b.backupType} (${b.backupStatus}) — ${b.startedAt.slice(0, 16)}`,
                  }))}
                />

                {selectedBackup && (
                  <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        Storage: {selectedBackup.storageReference}
                      </span>
                      <StatusBadge
                        status={selectedBackup.backupStatus}
                        variant={
                          selectedBackup.backupStatus === "Verified"
                            ? "success"
                            : "warning"
                        }
                        label={selectedBackup.backupStatus}
                      />
                    </div>
                    <div>
                      Size: {formatFileSize(selectedBackup.fileSizeBytes)} ·
                      Checksum:{" "}
                      <code>{selectedBackup.checksumSha256.slice(0, 16)}…</code>
                    </div>
                    <div className="text-muted-foreground">
                      Counts: {JSON.stringify(selectedBackup.recordCounts)}
                    </div>
                  </div>
                )}

                <TextInput
                  label="Audit / Recovery Ticket Note"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Reason for controlled company restore..."
                  required
                />

                <CheckboxInput
                  label="I explicitly authorize this restore and confirm the target scope is isolated to this tenant"
                  checked={authConfirmed}
                  onChange={(e) => setAuthConfirmed(e.target.checked)}
                />

                <Button type="submit" size="sm" disabled={isRestoring}>
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  {isRestoring ? "Restoring Safely..." : "Execute Controlled Restore"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Restore Audit History ({visibleRestores.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {visibleRestores.length === 0 ? (
              <p className="text-muted-foreground">
                No restore operations recorded yet.
              </p>
            ) : (
              visibleRestores.map((r) => (
                <div
                  key={r.id}
                  className="space-y-1 rounded-lg border border-border p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {r.restoreScope} Restore by {r.initiatedByName}
                    </span>
                    <StatusBadge
                      status={r.restoreStatus}
                      variant="success"
                      label={r.restoreStatus}
                    />
                  </div>
                  <p className="text-muted-foreground">{r.notes}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Backup: <code>{r.backupId}</code> · Pre-Restore Safety:{" "}
                    <code>{r.preRestoreSnapshotId}</code> · Integrity Passed:{" "}
                    {String(r.integrityCheckPassed)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
