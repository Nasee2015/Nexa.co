import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  Activity,
  DollarSign,
  Eye,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react"
import { EmptyState, PageHeading, SearchBar } from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { DatePickerInput, SelectInput } from "@/components/forms"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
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
import { useAuth } from "@/hooks/use-auth"
import { useSecurity } from "@/hooks/use-security"
import {
  filterAuditLogs,
  isAuditRecordVisibleToUser,
  isSecurityEventVisibleToUser,
} from "@/services/security"
import type { AuditLogRecord } from "@/types/security"
import { SecuritySubNav } from "../components/SecuritySubNav"

type CompanyAuditViewTab =
  | "company_activity"
  | "employee_activity"
  | "financial_history"
  | "permission_history"
  | "login_history"

const MODULE_OPTIONS = [
  { value: "all", label: "All Modules" },
  { value: "user_management", label: "User Management & RBAC" },
  { value: "crm", label: "CRM" },
  { value: "projects", label: "Projects" },
  { value: "tasks", label: "Tasks" },
  { value: "hr", label: "HR & Attendance" },
  { value: "finance", label: "Finance" },
  { value: "payroll", label: "Payroll" },
  { value: "reports", label: "Reports & Exports" },
  { value: "platform", label: "Company Modules & Backups" },
]

export const CompanySecurityDashboardPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { session } = useAuth()
  const { auditLogs, loginEvents, securityEvents } = useSecurity()

  const [activeTab, setActiveTab] =
    React.useState<CompanyAuditViewTab>("company_activity")
  const [search, setSearch] = React.useState("")
  const [moduleFilter, setModuleFilter] = React.useState("all")
  const [actionFilter, setActionFilter] = React.useState("all")
  const [userFilter, setUserFilter] = React.useState("all")
  const [dateStart, setDateStart] = React.useState("")
  const [dateEnd, setDateEnd] = React.useState("")
  const [inspectedRecord, setInspectedRecord] =
    React.useState<AuditLogRecord | null>(null)

  const companyScopedLogs = React.useMemo(() => {
    const visible = auditLogs.filter((entry) =>
      isAuditRecordVisibleToUser(session?.user, activeCompany.id, entry)
    )
    // Strictly isolate Company view to the active company (no platform-null rows leaked here)
    return visible.filter((entry) => entry.companyId === activeCompany.id)
  }, [activeCompany.id, auditLogs, session?.user])

  const companyLoginEvents = React.useMemo(
    () =>
      loginEvents.filter(
        (evt) => evt.companyId === activeCompany.id || evt.userId === session?.user.id
      ),
    [activeCompany.id, loginEvents, session?.user.id]
  )

  const companySecurityAlerts = React.useMemo(
    () =>
      securityEvents.filter(
        (evt) =>
          isSecurityEventVisibleToUser(session?.user, activeCompany.id, evt) &&
          evt.companyId === activeCompany.id
      ),
    [activeCompany.id, securityEvents, session?.user]
  )

  const userOptions = React.useMemo(() => {
    const names = Array.from(new Set(companyScopedLogs.map((l) => l.userName)))
    return [
      { value: "all", label: "All Users" },
      ...names.map((name) => ({ value: name, label: name })),
    ]
  }, [companyScopedLogs])

  const actionOptions = React.useMemo(() => {
    const actions = Array.from(new Set(companyScopedLogs.map((l) => l.action)))
    return [
      { value: "all", label: "All Actions" },
      ...actions.map((action) => ({ value: action, label: action })),
    ]
  }, [companyScopedLogs])

  const tabFilteredLogs = React.useMemo(() => {
    const base = filterAuditLogs(companyScopedLogs, {
      companyId: activeCompany.id,
      search,
      module: moduleFilter,
      action: actionFilter,
      userName: userFilter,
      dateStart,
      dateEnd,
    })

    if (activeTab === "financial_history") {
      return base.filter(
        (entry) => entry.module === "finance" || entry.module === "payroll"
      )
    }
    if (activeTab === "permission_history") {
      return base.filter((entry) => entry.module === "user_management")
    }
    if (activeTab === "employee_activity") {
      return base.filter(
        (entry) =>
          entry.module === "hr" ||
          entry.module === "tasks" ||
          entry.module === "crm" ||
          entry.module === "projects"
      )
    }
    return base
  }, [
    actionFilter,
    activeCompany.id,
    activeTab,
    companyScopedLogs,
    dateEnd,
    dateStart,
    moduleFilter,
    search,
    userFilter,
  ])

  const financialCount = companyScopedLogs.filter(
    (entry) => entry.module === "finance" || entry.module === "payroll"
  ).length
  const permissionCount = companyScopedLogs.filter(
    (entry) => entry.module === "user_management"
  ).length
  const failedLoginsCount = companyLoginEvents.filter(
    (evt) => evt.eventStatus === "Failed Login" || evt.eventStatus === "Session Revoked"
  ).length
  const openAlertsCount = companySecurityAlerts.filter(
    (evt) => evt.status === "Open" || evt.status === "Investigating"
  ).length

  return (
    <div className="space-y-6">
      <PageHeading
        title={`Security & Audit Centre — ${activeCompany.name}`}
        description="Company-isolated activity monitoring, immutable financial and permission change history, login audit logs, and security alerts."
        badge="Append-Only"
      />

      <SecuritySubNav />

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Company Audit Logs
            </CardTitle>
            <Activity className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyScopedLogs.length}</div>
            <p className="text-xs text-muted-foreground">
              Strict company isolation enforced
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Financial & Payroll Changes
            </CardTitle>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{financialCount}</div>
            <p className="text-xs text-muted-foreground">
              Ledger, invoices, expenses & payroll
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Role & Permission Changes
            </CardTitle>
            <KeyRound className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{permissionCount}</div>
            <p className="text-xs text-muted-foreground">
              Membership status, roles & Deny rules
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Auth Warnings & Alerts
            </CardTitle>
            <ShieldAlert className="h-4 w-4 text-rose-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {openAlertsCount} / {failedLoginsCount}
            </div>
            <p className="text-xs text-muted-foreground">
              Open alerts / failed or revoked logins
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Authorized Company Security Alerts Banner */}
      {companySecurityAlerts.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <ShieldAlert className="h-4 w-4 text-amber-600" />
              Company Security Anomalies ({companySecurityAlerts.length})
            </CardTitle>
            <CardDescription className="text-xs">
              Showing anomalies scoped strictly to {activeCompany.name}. Platform-wide and sibling tenant alerts remain hidden.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {companySecurityAlerts.map((alert) => (
              <div
                key={alert.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-background p-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 font-medium">
                    <span>{alert.eventType}</span>
                    <Badge
                      variant={
                        alert.severity === "Critical" || alert.severity === "High"
                          ? "destructive"
                          : "warning"
                      }
                    >
                      {alert.severity}
                    </Badge>
                    <Badge variant="outline">{alert.status}</Badge>
                  </div>
                  <p className="text-muted-foreground">
                    Resource: <span className="font-mono">{alert.targetResource}</span> • Attempts:{" "}
                    {alert.attemptCount} • Actor: {alert.userName}
                  </p>
                </div>
                <span className="text-muted-foreground">
                  {alert.createdAt.replace("T", " ").slice(0, 19)} UTC
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* View Switcher & Multi-Faceted Filters */}
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">
                Authorized Activity & Audit Streams
              </CardTitle>
              <CardDescription className="text-xs">
                PostgreSQL `BEFORE UPDATE OR DELETE` triggers enforce append-only immutability and strip sensitive secret keys.
              </CardDescription>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-medium text-emerald-700">
              <Lock className="h-3 w-3" />
              <span>Secrets Automatically Redacted</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "company_activity", label: "Company Activity", icon: ShieldCheck },
              { id: "employee_activity", label: "Employee Activity", icon: UserCheck },
              { id: "financial_history", label: "Financial Change History", icon: DollarSign },
              { id: "permission_history", label: "Permission Change History", icon: KeyRound },
              { id: "login_history", label: "Login & Session History", icon: Activity },
            ].map((tab) => {
              const Icon = tab.icon
              const isSelected = activeTab === tab.id
              return (
                <Button
                  key={tab.id}
                  type="button"
                  size="sm"
                  variant={isSelected ? "default" : "outline"}
                  onClick={() => setActiveTab(tab.id as CompanyAuditViewTab)}
                  className="h-8 text-xs"
                >
                  <Icon className="mr-1.5 h-3.5 w-3.5" />
                  {tab.label}
                </Button>
              )
            })}
          </div>

          {activeTab !== "login_history" && (
            <div className="grid gap-3 pt-1 sm:grid-cols-2 lg:grid-cols-6">
              <div className="lg:col-span-2">
                <SearchBar
                  value={search}
                  onValueChange={setSearch}
                  placeholder="Search action, record type, user..."
                  containerClassName="w-full"
                />
              </div>
              <SelectInput
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
                options={userOptions}
                aria-label="Filter by user"
              />
              <SelectInput
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                options={MODULE_OPTIONS}
                aria-label="Filter by module"
              />
              <SelectInput
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                options={actionOptions}
                aria-label="Filter by action"
              />
              <div className="grid grid-cols-2 gap-2">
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
            </div>
          )}
        </CardHeader>

        <CardContent>
          {activeTab === "login_history" ? (
            companyLoginEvents.length === 0 ? (
              <EmptyState
                title="No login events recorded"
                description="Sign-in, failed login, logout, and session revocation telemetry for this company will appear here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b text-muted-foreground">
                      <th className="py-2.5 pr-4 font-medium">Timestamp</th>
                      <th className="py-2.5 pr-4 font-medium">User / Email</th>
                      <th className="py-2.5 pr-4 font-medium">Event Status</th>
                      <th className="py-2.5 pr-4 font-medium">Details / Reason</th>
                      <th className="py-2.5 pr-4 font-medium">Source IP / Agent</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {companyLoginEvents.map((evt) => (
                      <tr key={evt.id} className="hover:bg-muted/30">
                        <td className="py-2.5 pr-4 font-mono text-[11px] text-muted-foreground">
                          {evt.createdAt.replace("T", " ").slice(0, 19)}
                        </td>
                        <td className="py-2.5 pr-4">
                          <div className="font-medium">{evt.userName}</div>
                          <div className="text-[11px] text-muted-foreground">{evt.email}</div>
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge
                            variant={
                              evt.eventStatus === "Login Success" ||
                              evt.eventStatus === "Password Updated"
                                ? "success"
                                : evt.eventStatus === "Failed Login" ||
                                    evt.eventStatus === "Session Revoked"
                                  ? "destructive"
                                  : "secondary"
                            }
                          >
                            {evt.eventStatus}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4 text-muted-foreground">
                          {evt.failureReason || "Completed cleanly"}
                        </td>
                        <td className="py-2.5 pr-4 text-[11px] text-muted-foreground">
                          {evt.ipAddress ?? "N/A"} • {evt.userAgent ?? "Browser"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : tabFilteredLogs.length === 0 ? (
            <EmptyState
              title="No matching authorized audit records"
              description="Adjust your date, user, module, or action filters, or record activity in Finance, HR, CRM, or Settings."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-2.5 pr-4 font-medium">Timestamp (UTC)</th>
                    <th className="py-2.5 pr-4 font-medium">Actor</th>
                    <th className="py-2.5 pr-4 font-medium">Module</th>
                    <th className="py-2.5 pr-4 font-medium">Action</th>
                    <th className="py-2.5 pr-4 font-medium">Target Record</th>
                    <th className="py-2.5 text-right font-medium">Diff</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {tabFilteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-muted/30">
                      <td className="py-2.5 pr-4 font-mono text-[11px] text-muted-foreground">
                        {log.createdAt.replace("T", " ").slice(0, 19)}
                      </td>
                      <td className="py-2.5 pr-4">
                        <div className="font-medium">{log.userName}</div>
                        <div className="text-[11px] text-muted-foreground">{log.userRole}</div>
                      </td>
                      <td className="py-2.5 pr-4">
                        <Badge variant="outline">{log.module}</Badge>
                      </td>
                      <td className="py-2.5 pr-4 font-medium">{log.action}</td>
                      <td className="py-2.5 pr-4 font-mono text-[11px] text-muted-foreground">
                        {log.recordType}
                        {log.recordId ? ` (${log.recordId})` : ""}
                      </td>
                      <td className="py-2.5 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setInspectedRecord(log)}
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

      {/* Immutable Audit Diff Modal */}
      <Dialog
        open={inspectedRecord !== null}
        onOpenChange={(open) => {
          if (!open) setInspectedRecord(null)
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-emerald-600" />
              Immutable Audit Record — {inspectedRecord?.action}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Module: {inspectedRecord?.module} • Table: {inspectedRecord?.recordType} •{" "}
              {inspectedRecord?.createdAt}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-md border bg-muted/30 p-3">
              <div className="mb-1.5 font-semibold text-muted-foreground">
                Previous Values (old_values)
              </div>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap font-mono text-[11px]">
                {inspectedRecord?.oldValues
                  ? JSON.stringify(inspectedRecord.oldValues, null, 2)
                  : "null (New Record)"}
              </pre>
            </div>
            <div className="rounded-md border bg-muted/30 p-3">
              <div className="mb-1.5 font-semibold text-muted-foreground">
                Updated Values (new_values)
              </div>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap font-mono text-[11px]">
                {inspectedRecord?.newValues
                  ? JSON.stringify(inspectedRecord.newValues, null, 2)
                  : "null"}
              </pre>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setInspectedRecord(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
