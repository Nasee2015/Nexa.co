import * as React from "react"
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  DatabaseBackup,
  Eye,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react"
import { EmptyState, PageHeading, SearchBar } from "@/components/common"
import { DatePickerInput, SelectInput, TextareaInput } from "@/components/forms"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useCompanies } from "@/hooks/use-companies"
import { useDataOps } from "@/hooks/use-data-ops"
import { useSecurity } from "@/hooks/use-security"
import { useToast } from "@/hooks/use-toast"
import { filterAuditLogs } from "@/services/security"
import type {
  AuditLogRecord,
  SecurityEventRecord,
  SecurityEventStatus,
} from "@/types/security"
import { SecuritySubNav } from "../components/SecuritySubNav"

type PlatformAuditTab =
  | "security_events"
  | "platform_activity"
  | "company_activity"
  | "backup_events"
  | "audit_logs"

export const SuperAdminSecurityDashboardPage: React.FC = () => {
  const { auditLogs, securityEvents, triageSecurityEvent, raiseSecurityEvent } =
    useSecurity()
  const { companies } = useCompanies()
  const { backupRecords } = useDataOps()
  const { success } = useToast()

  const [activeTab, setActiveTab] =
    React.useState<PlatformAuditTab>("security_events")
  const [companyFilter, setCompanyFilter] = React.useState("all")
  const [moduleFilter, setModuleFilter] = React.useState("all")
  const [actionFilter, setActionFilter] = React.useState("all")
  const [userFilter, setUserFilter] = React.useState("all")
  const [search, setSearch] = React.useState("")
  const [dateStart, setDateStart] = React.useState("")
  const [dateEnd, setDateEnd] = React.useState("")
  const [triageTarget, setTriageTarget] =
    React.useState<SecurityEventRecord | null>(null)
  const [triageStatus, setTriageStatus] =
    React.useState<SecurityEventStatus>("Resolved")
  const [triageNotes, setTriageNotes] = React.useState("")
  const [inspectedLog, setInspectedLog] =
    React.useState<AuditLogRecord | null>(null)

  const companyOptions = React.useMemo(
    () => [
      { value: "all", label: "All Tenants & Platform" },
      { value: "platform", label: "Platform Events Only" },
      ...companies.map((c) => ({ value: c.id, label: c.name })),
    ],
    [companies]
  )

  const userOptions = React.useMemo(() => {
    const names = Array.from(new Set(auditLogs.map((l) => l.userName)))
    return [
      { value: "all", label: "All Actors" },
      ...names.map((name) => ({ value: name, label: name })),
    ]
  }, [auditLogs])

  const actionOptions = React.useMemo(() => {
    const actions = Array.from(new Set(auditLogs.map((l) => l.action)))
    return [
      { value: "all", label: "All Actions" },
      ...actions.map((action) => ({ value: action, label: action })),
    ]
  }, [auditLogs])

  const filteredLogs = React.useMemo(() => {
    const effectiveCompany =
      activeTab === "platform_activity" ? "platform" : companyFilter
    const base = filterAuditLogs(auditLogs, {
      companyId: effectiveCompany,
      search,
      module: moduleFilter,
      action: actionFilter,
      userName: userFilter,
      dateStart,
      dateEnd,
    })

    if (activeTab === "company_activity") {
      return base.filter((entry) => entry.companyId !== null)
    }
    if (activeTab === "backup_events") {
      return base.filter(
        (entry) =>
          entry.recordType === "backup_records" ||
          entry.recordType === "restore_records" ||
          entry.recordType === "backup_restore"
      )
    }
    return base
  }, [
    actionFilter,
    activeTab,
    auditLogs,
    companyFilter,
    dateEnd,
    dateStart,
    moduleFilter,
    search,
    userFilter,
  ])

  const filteredSecurityEvents = React.useMemo(() => {
    return securityEvents.filter((evt) => {
      if (companyFilter === "platform" && evt.companyId !== null) return false
      if (
        companyFilter !== "all" &&
        companyFilter !== "platform" &&
        evt.companyId !== companyFilter
      ) {
        return false
      }
      if (dateStart && evt.createdAt.slice(0, 10) < dateStart) return false
      if (dateEnd && evt.createdAt.slice(0, 10) > dateEnd) return false
      if (search.trim()) {
        const q = search.trim().toLowerCase()
        const hay = `${evt.eventType} ${evt.targetResource} ${evt.userName} ${evt.sourceModule}`
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [companyFilter, dateEnd, dateStart, search, securityEvents])

  const openCount = securityEvents.filter(
    (evt) => evt.status === "Open" || evt.status === "Investigating"
  ).length
  const criticalCount = securityEvents.filter(
    (evt) => evt.severity === "Critical" && evt.status !== "Resolved"
  ).length
  const failedBackupEventsCount =
    backupRecords.filter((b) => b.backupStatus === "Failed").length +
    securityEvents.filter((s) => s.eventType === "Failed Backup Operation").length

  const openTriageModal = (evt: SecurityEventRecord) => {
    setTriageTarget(evt)
    setTriageStatus(evt.status === "Open" ? "Investigating" : "Resolved")
    setTriageNotes(evt.resolutionNotes || "")
  }

  const handleConfirmTriage = () => {
    if (!triageTarget) return
    triageSecurityEvent(
      triageTarget.id,
      triageStatus,
      triageNotes.trim() || `Marked ${triageStatus} by Super Admin.`
    )
    success(
      "Security Event Updated",
      `${triageTarget.eventType} moved to ${triageStatus}.`
    )
    setTriageTarget(null)
  }

  const handleSimulateCrossCompanyProbe = () => {
    const sampleCompany = companies[0]
    raiseSecurityEvent({
      companyId: sampleCompany?.id ?? null,
      companyName: sampleCompany?.name ?? "Platform",
      eventType: "Cross-Company Access Attempt",
      severity: "Critical",
      sourceModule: "security",
      targetResource: sampleCompany ? `invoices/${sampleCompany.id}` : "invoices/tenant",
      attemptCount: 1,
      details: {
        blockedBy: "PostgreSQL RLS + ProtectedRoute",
        attemptedSecretSample: {
          access_token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.fake.payload",
        },
      },
    })
    success(
      "Security Probe Telemetry Recorded",
      "Triggered Cross-Company Access Attempt alert; embedded token automatically redacted."
    )
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Platform Security & Audit Operations"
        description="Super Admin oversight across platform activity, company audit trails, security alerts, and backup verification events."
        badge="Super Admin"
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleSimulateCrossCompanyProbe}
          >
            <ShieldAlert className="mr-1.5 h-3.5 w-3.5 text-rose-600" />
            Test Security Alert Redaction
          </Button>
        }
      />

      <SecuritySubNav />

      {/* Top Overview KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Open Security Events
            </CardTitle>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{openCount}</div>
            <p className="text-xs text-muted-foreground">
              {criticalCount} critical unresolved alert(s)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Platform + Tenant Audit Events
            </CardTitle>
            <Activity className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{auditLogs.length}</div>
            <p className="text-xs text-muted-foreground">
              Append-only DB trigger protection
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Monitored Companies
            </CardTitle>
            <Building2 className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companies.length}</div>
            <p className="text-xs text-muted-foreground">
              Authorized real database tenants
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Backup Failure Alerts
            </CardTitle>
            <DatabaseBackup className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{failedBackupEventsCount}</div>
            <p className="text-xs text-muted-foreground">
              Includes verification & archive failures
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Honest Security Posture Summary Card */}
      <Card className="border-sky-200 bg-sky-50/40">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-sky-600" />
            Security Review Status & Remaining Operational Risks
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-xs sm:grid-cols-2">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <div>
              <span className="font-semibold">Hardened Controls:</span> Auth defaults fail closed to{" "}
              <code>Viewer</code>, `audit_logs` & 11 domain audit tables block `UPDATE`/`DELETE`, secret keys are scrubbed via{" "}
              <code>sanitize_audit_payload</code>, and Explicit Deny overrides Allow in `evaluate_permission`.
            </div>
          </div>
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-semibold">Known Gaps Pending Live Deployment:</span> SQL migrations{" "}
              <code>20261213013000–20261213015700</code> await push to a live Supabase project; deactivating a member requires Edge Function{" "}
              <code>auth.admin.signOut</code> for instant JWT invalidation before natural token expiry.
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Workspace */}
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "security_events", label: "Security Events", icon: ShieldAlert },
              { id: "platform_activity", label: "Platform Activity", icon: Lock },
              { id: "company_activity", label: "Company Activity", icon: Building2 },
              { id: "backup_events", label: "Backup Events", icon: DatabaseBackup },
              { id: "audit_logs", label: "All Audit Logs", icon: Activity },
            ].map((tab) => {
              const Icon = tab.icon
              return (
                <Button
                  key={tab.id}
                  type="button"
                  size="sm"
                  variant={activeTab === tab.id ? "default" : "outline"}
                  onClick={() => setActiveTab(tab.id as PlatformAuditTab)}
                  className="h-8 text-xs"
                >
                  <Icon className="mr-1.5 h-3.5 w-3.5" />
                  {tab.label}
                </Button>
              )
            })}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <SearchBar
              value={search}
              onValueChange={setSearch}
              placeholder="Search actor, resource, event..."
              containerClassName="lg:col-span-2"
            />
            <SelectInput
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              options={companyOptions}
              aria-label="Filter by tenant"
            />
            <SelectInput
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              options={userOptions}
              aria-label="Filter by actor"
            />
            <SelectInput
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              options={[
                { value: "all", label: "All Modules" },
                { value: "platform", label: "Platform & Modules" },
                { value: "user_management", label: "Users & RBAC" },
                { value: "finance", label: "Finance" },
                { value: "payroll", label: "Payroll" },
                { value: "hr", label: "HR" },
                { value: "crm", label: "CRM" },
              ]}
              aria-label="Filter by module"
            />
            <SelectInput
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              options={actionOptions}
              aria-label="Filter by action"
            />
          </div>

          <div className="grid max-w-md grid-cols-2 gap-2">
            <DatePickerInput
              value={dateStart}
              onChange={(e) => setDateStart(e.target.value)}
              aria-label="Start date"
            />
            <DatePickerInput
              value={dateEnd}
              onChange={(e) => setDateEnd(e.target.value)}
              aria-label="End date"
            />
          </div>
        </CardHeader>

        <CardContent>
          {activeTab === "security_events" ? (
            filteredSecurityEvents.length === 0 ? (
              <EmptyState
                title="No matching security alerts"
                description="No anomalous security events match your active filters."
              />
            ) : (
              <div className="space-y-2.5">
                {filteredSecurityEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{evt.eventType}</span>
                        <Badge
                          variant={
                            evt.severity === "Critical" || evt.severity === "High"
                              ? "destructive"
                              : evt.severity === "Medium"
                                ? "warning"
                                : "secondary"
                          }
                        >
                          {evt.severity}
                        </Badge>
                        <Badge
                          variant={
                            evt.status === "Resolved"
                              ? "success"
                              : evt.status === "Open"
                                ? "destructive"
                                : "outline"
                          }
                        >
                          {evt.status}
                        </Badge>
                        <span className="text-muted-foreground">
                          • {evt.companyName ?? "Platform"}
                        </span>
                      </div>
                      <p className="text-muted-foreground">
                        Resource: <span className="font-mono">{evt.targetResource}</span> • Actor:{" "}
                        {evt.userName} • Attempts: {evt.attemptCount} • Module: {evt.sourceModule}
                      </p>
                      <pre className="rounded bg-muted/50 px-2 py-1 font-mono text-[11px]">
                        {JSON.stringify(evt.details)}
                      </pre>
                      {evt.resolutionNotes && (
                        <p className="text-emerald-700">
                          Resolution ({evt.resolvedBy ?? "Admin"}): {evt.resolutionNotes}
                        </p>
                      )}
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => openTriageModal(evt)}
                    >
                      Triage Status
                    </Button>
                  </div>
                ))}
              </div>
            )
          ) : filteredLogs.length === 0 ? (
            <EmptyState
              title="No matching audit records"
              description="Try clearing filters or selecting another activity scope."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-2.5 pr-4 font-medium">Timestamp (UTC)</th>
                    <th className="py-2.5 pr-4 font-medium">Scope / Tenant</th>
                    <th className="py-2.5 pr-4 font-medium">Actor</th>
                    <th className="py-2.5 pr-4 font-medium">Module</th>
                    <th className="py-2.5 pr-4 font-medium">Action</th>
                    <th className="py-2.5 text-right font-medium">Payload</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-muted/30">
                      <td className="py-2.5 pr-4 font-mono text-[11px] text-muted-foreground">
                        {log.createdAt.replace("T", " ").slice(0, 19)}
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant={log.companyId ? "outline" : "info"}>
                          {log.companyName ?? "Platform"}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium">{log.userName}</div>
                        <div className="text-[11px] text-muted-foreground">{log.userRole}</div>
                      </td>
                      <td className="py-2.5 pr-4">{log.module}</td>
                      <td className="py-2.5 pr-4 font-medium">{log.action}</td>
                      <td className="py-2.5 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setInspectedLog(log)}
                          className="h-7 px-2 text-xs"
                        >
                          <Eye className="mr-1 h-3.5 w-3.5" />
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Triage Security Event Dialog */}
      <Dialog
        open={triageTarget !== null}
        onOpenChange={(open) => {
          if (!open) setTriageTarget(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-base">
              Triage Security Alert — {triageTarget?.eventType}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Core alert metadata (event type, severity, timestamp, details) is immutable at the database trigger layer; only triage state changes.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-medium">Triage Status</label>
              <SelectInput
                value={triageStatus}
                onChange={(e) =>
                  setTriageStatus(e.target.value as SecurityEventStatus)
                }
                options={[
                  { value: "Open", label: "Open" },
                  { value: "Investigating", label: "Investigating" },
                  { value: "Resolved", label: "Resolved" },
                  { value: "Dismissed", label: "Dismissed" },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Resolution Notes</label>
              <TextareaInput
                rows={3}
                value={triageNotes}
                onChange={(e) => setTriageNotes(e.target.value)}
                placeholder="Document investigation outcome or remediation taken..."
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setTriageTarget(null)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleConfirmTriage}>
              Save Triage Update
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Payload Modal */}
      <Dialog
        open={inspectedLog !== null}
        onOpenChange={(open) => {
          if (!open) setInspectedLog(null)
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-base">
              Audit Payload — {inspectedLog?.action}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {inspectedLog?.companyName ?? "Platform"} • {inspectedLog?.recordType}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <pre className="max-h-56 overflow-auto rounded border bg-muted/30 p-3 font-mono text-[11px]">
              {inspectedLog?.oldValues
                ? JSON.stringify(inspectedLog.oldValues, null, 2)
                : "null"}
            </pre>
            <pre className="max-h-56 overflow-auto rounded border bg-muted/30 p-3 font-mono text-[11px]">
              {inspectedLog?.newValues
                ? JSON.stringify(inspectedLog.newValues, null, 2)
                : "null"}
            </pre>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setInspectedLog(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
