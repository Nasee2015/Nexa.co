import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { CheckCircle2 } from "lucide-react"
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useAuth } from "@/hooks/use-auth"
import { useDataOps } from "@/hooks/use-data-ops"
import { useToast } from "@/hooks/use-toast"
import { formatFileSize } from "@/services/documents"
import type { BackupRecord } from "@/types/data-ops"
import { DataOpsSubNav } from "../components/DataOpsSubNav"

export const BackupHistoryPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { hasRole } = useAuth()
  const { backupRecords, verifyBackup } = useDataOps()
  const { success, error: toastError } = useToast()

  const isSuperAdmin = hasRole(["Super Admin"])
  const visibleBackups = React.useMemo(
    () =>
      backupRecords.filter(
        (b) =>
          b.companyId === activeCompany.id ||
          (b.backupScope === "Platform" && isSuperAdmin)
      ),
    [backupRecords, activeCompany.id, isSuperAdmin]
  )

  const columns: DataTableColumn<BackupRecord>[] = [
    {
      id: "scope",
      header: "Scope / Type",
      cell: (r) => (
        <div>
          <div className="font-semibold">
            {r.backupScope} · {r.backupType}
          </div>
          <div className="text-xs text-muted-foreground">
            <code>{r.storageReference}</code>
          </div>
        </div>
      ),
    },
    {
      id: "size",
      header: "Size",
      align: "right",
      cell: (r) => formatFileSize(r.fileSizeBytes),
    },
    {
      id: "checksum",
      header: "SHA-256",
      cell: (r) =>
        r.checksumSha256 ? (
          <code className="text-[11px]">{r.checksumSha256.slice(0, 14)}…</code>
        ) : (
          "—"
        ),
    },
    { id: "creator", header: "Created By", accessorKey: "createdByName" },
    {
      id: "status",
      header: "Status",
      cell: (r) => (
        <StatusBadge
          status={r.backupStatus}
          variant={
            r.backupStatus === "Verified"
              ? "success"
              : r.backupStatus === "Failed"
                ? "destructive"
                : "info"
          }
          label={r.backupStatus}
        />
      ),
    },
    {
      id: "completed",
      header: "Completed At",
      cell: (r) =>
        r.completedAt ? r.completedAt.slice(0, 19).replace("T", " ") : "—",
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Backup History & Checksums"
        description={`Private storage backup history and SHA-256 verification status for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Backup Dashboard", href: "/data/backups" },
          { label: "History" },
        ]}
      />

      <DataOpsSubNav />

      {visibleBackups.length === 0 ? (
        <EmptyState
          title="No backups recorded yet"
          description="Trigger a Manual, Daily, or Weekly snapshot from Backup Dashboard."
        />
      ) : (
        <DataTable
          data={visibleBackups}
          columns={columns}
          getRowId={(r) => r.id}
          searchPlaceholder="Search backup storage path or creator..."
          paginated
          pageSize={10}
          actions={[
            {
              label: "Verify Backup Integrity",
              icon: CheckCircle2,
              disabled: (row) => row.backupStatus !== "Completed",
              onClick: async (row) => {
                try {
                  const ver = await verifyBackup(row.id)
                  success("Backup verification complete", ver.notes)
                } catch (err) {
                  toastError(
                    "Verification blocked",
                    err instanceof Error ? err.message : "Error"
                  )
                }
              },
            },
          ]}
        />
      )}
    </div>
  )
}
