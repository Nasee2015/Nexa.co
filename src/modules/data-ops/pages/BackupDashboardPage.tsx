import * as React from "react"
import { Link, useOutletContext } from "react-router-dom"
import {
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Play,
  ShieldCheck,
} from "lucide-react"
import { PageHeading, StatusBadge } from "@/components/common"
import { CheckboxInput, SelectInput } from "@/components/forms"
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
import type { BackupScope, BackupType } from "@/types/data-ops"
import { DataOpsSubNav } from "../components/DataOpsSubNav"

export const BackupDashboardPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { hasRole } = useAuth()
  const {
    backupRecords,
    backupSchedules,
    createBackup,
    verifyBackup,
  } = useDataOps()
  const { success, error: toastError } = useToast()

  const isSuperAdmin = hasRole(["Super Admin"])
  const [backupType, setBackupType] = React.useState<BackupType>("Manual")
  const [backupScope, setBackupScope] = React.useState<BackupScope>("Company")
  const [simulateFail, setSimulateFail] = React.useState(false)
  const [isRunning, setIsRunning] = React.useState(false)

  const visibleBackups = React.useMemo(
    () =>
      backupRecords.filter(
        (b) =>
          b.companyId === activeCompany.id ||
          (b.backupScope === "Platform" && isSuperAdmin)
      ),
    [backupRecords, activeCompany.id, isSuperAdmin]
  )

  const verifiedCount = visibleBackups.filter(
    (b) => b.backupStatus === "Verified"
  ).length
  const failedCount = visibleBackups.filter(
    (b) => b.backupStatus === "Failed"
  ).length

  const handleTriggerBackup = async () => {
    setIsRunning(true)
    try {
      const bkp = await createBackup({
        companyId: backupScope === "Platform" ? null : activeCompany.id,
        companyName: backupScope === "Platform" ? null : activeCompany.name,
        backupType,
        backupScope,
        simulateFailure: simulateFail,
      })
      if (bkp.backupStatus === "Failed") {
        toastError(
          "Backup failed & alert dispatched",
          bkp.errorMessage ?? "Backup job failed"
        )
      } else {
        success(
          `${bkp.backupScope} ${bkp.backupType} backup completed`,
          `Checksum ${bkp.checksumSha256.slice(0, 12)}… stored in private storage.`
        )
      }
    } catch (err) {
      toastError(
        "Backup blocked",
        err instanceof Error ? err.message : "Insufficient permissions"
      )
    } finally {
      setIsRunning(false)
    }
  }

  const handleVerify = async (backupId: string) => {
    try {
      const ver = await verifyBackup(backupId)
      if (ver.verificationStatus === "Passed") {
        success("Backup verified", ver.notes)
      } else {
        toastError("Verification failed", ver.notes)
      }
    } catch (err) {
      toastError(
        "Verification blocked",
        err instanceof Error ? err.message : "Error"
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Backup Dashboard & Verification"
        description={`Manage isolated company logical snapshots and platform backups for ${activeCompany.name}. Stored separately from Google Drive business documents.`}
        breadcrumbs={[
          { label: "Data Operations", href: "/data/import" },
          { label: "Backup Dashboard" },
        ]}
        actions={
          <Button size="sm" variant="outline" asChild>
            <Link to="/data/backups/restore">Open Restore Console</Link>
          </Button>
        }
      />

      <DataOpsSubNav />

      <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div>
          <strong>Provider Backup Architecture Transparency:</strong> Supabase
          Free tier does not include automated platform daily backups or
          Point-in-Time Recovery (PITR), and Supabase does not offer native
          single-company SQL restores. This console prepares private-bucket (`erp-backups`)
          company logical snapshots (`backup-orchestrator` Edge Function) alongside
          Super Admin platform tracking; live verification requires linked Supabase
          Pro/Storage deployment.
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Available Backups
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {visibleBackups.length}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Checksum Verified
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-600">
            {verifiedCount}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Failed Jobs
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-rose-600">
            {failedCount}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs text-muted-foreground">
              Active Schedules
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {backupSchedules.filter((s) => s.isActive).length}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <DatabaseBackup className="h-4 w-4 text-primary" />
              Create & Verify Backup Snapshot
            </CardTitle>
            <CardDescription>
              Private storage reference (`erp-backups/...`), isolated from
              Google Drive document folders
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectInput
                label="Backup Type"
                value={backupType}
                onChange={(e) => setBackupType(e.target.value as BackupType)}
                options={[
                  { value: "Manual", label: "Manual On-Demand" },
                  { value: "Daily", label: "Daily Snapshot" },
                  { value: "Weekly", label: "Weekly Full Archive" },
                ]}
              />
              <SelectInput
                label="Backup Scope"
                value={backupScope}
                onChange={(e) => setBackupScope(e.target.value as BackupScope)}
                options={[
                  {
                    value: "Company",
                    label: `Company (${activeCompany.code})`,
                  },
                  {
                    value: "Platform",
                    label: "Platform Wide (Super Admin Only)",
                  },
                ]}
              />
            </div>

            <CheckboxInput
              label="Simulate backup storage failure (triggers failure notification & log)"
              checked={simulateFail}
              onChange={(e) => setSimulateFail(e.target.checked)}
            />

            <Button
              size="sm"
              disabled={isRunning}
              onClick={handleTriggerBackup}
            >
              <Play className="mr-1.5 h-3.5 w-3.5" />
              {isRunning ? "Capturing Backup..." : "Run Backup Snapshot"}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Recent Snapshots & Integrity Check
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {visibleBackups.length === 0 ? (
              <p className="text-muted-foreground">
                No snapshots created in this session yet. Run a Manual backup on
                the left to test SHA-256 verification and safe restore.
              </p>
            ) : (
              visibleBackups.slice(0, 5).map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">
                        {b.backupScope} · {b.backupType}
                      </span>
                      <StatusBadge
                        status={b.backupStatus}
                        variant={
                          b.backupStatus === "Verified"
                            ? "success"
                            : b.backupStatus === "Failed"
                              ? "destructive"
                              : "info"
                        }
                        label={b.backupStatus}
                      />
                    </div>
                    <p className="mt-0.5 text-muted-foreground">
                      <code>{b.storageReference}</code> ·{" "}
                      {formatFileSize(b.fileSizeBytes)}
                    </p>
                  </div>
                  {b.backupStatus === "Completed" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleVerify(b.id)}
                    >
                      <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                      Verify SHA-256
                    </Button>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
