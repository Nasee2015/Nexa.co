import * as React from "react"
import { useNavigate, useOutletContext } from "react-router-dom"
import {
  Activity,
  Blocks,
  CheckCircle2,
  CreditCard,
  FilePlus2,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react"
import {
  EmptyState,
  ErrorState,
  TableSkeleton,
} from "@/components/common"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { initialModuleLibrary } from "@/config/modules"
import { useAuth } from "@/hooks/use-auth"
import { useCompanies } from "@/hooks/use-companies"
import { useToast } from "@/hooks/use-toast"
import {
  fetchPlatformAdmins,
  fetchPlatformFeatureRequests,
  fetchPlatformUsers,
  fetchRecentPlatformActivities,
  fetchSuperAdminDashboardData,
  mapRealCompanyToLayoutCompany,
  toggleRealCompanyStatus,
} from "@/services/super-admin"
import type {
  PlatformActivityRecord,
  PlatformAdminRecord,
  PlatformFeatureRequestRecord,
  PlatformUserRecord,
  RealCompanyRecord,
} from "@/types/super-admin"
import { AddCompanyDialog } from "../components/AddCompanyDialog"
import { CompaniesDirectorySection } from "../components/CompaniesDirectorySection"
import type { SuperAdminOutletContext } from "../components/SuperAdminLayout"
import { ViewCompanyDialog } from "../components/ViewCompanyDialog"

export const SuperAdminCompaniesPage: React.FC = () => {
  const outletCtx = useOutletContext<SuperAdminOutletContext | undefined>()
  const { setActiveCompany, refreshCompanies } = useCompanies()
  const { success, error: toastError } = useToast()
  const navigate = useNavigate()

  const [companies, setCompanies] = React.useState<RealCompanyRecord[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [formOpen, setFormOpen] = React.useState(false)
  const [editingCompany, setEditingCompany] =
    React.useState<RealCompanyRecord | null>(null)
  const [viewingCompany, setViewingCompany] =
    React.useState<RealCompanyRecord | null>(null)
  const [togglingId, setTogglingId] = React.useState<string | null>(null)

  const loadCompanies = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const payload = await fetchSuperAdminDashboardData()
      setCompanies(payload.companies)
      await refreshCompanies()
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load companies."
      )
    } finally {
      setIsLoading(false)
    }
  }, [refreshCompanies])

  React.useEffect(() => {
    let active = true
    fetchSuperAdminDashboardData()
      .then((payload) => {
        if (active) {
          setCompanies(payload.companies)
          setErrorMessage(null)
        }
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load companies."
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleToggle = async (company: RealCompanyRecord) => {
    if (togglingId) return
    const nextStatus = company.status === "active" ? "inactive" : "active"
    setTogglingId(company.id)
    try {
      await toggleRealCompanyStatus(company.id, nextStatus)
      success(
        nextStatus === "active" ? "Company Activated" : "Company Deactivated",
        `${company.name} is now ${nextStatus}.`
      )
      await loadCompanies()
    } catch (err) {
      toastError(
        "Update Failed",
        err instanceof Error ? err.message : "Unable to change company status."
      )
    } finally {
      setTogglingId(null)
    }
  }

  const handleOpenDashboard = (company: RealCompanyRecord) => {
    setActiveCompany(mapRealCompanyToLayoutCompany(company, true))
    navigate(`/company/${company.id}/dashboard`)
  }

  return (
    <div className="space-y-6">
      {errorMessage ? (
        <ErrorState
          title="Unable to fetch companies"
          message={errorMessage}
          onRetry={() => void loadCompanies()}
        />
      ) : null}

      <CompaniesDirectorySection
        companies={companies}
        isLoading={isLoading}
        globalSearch={outletCtx?.globalSearch}
        togglingId={togglingId}
        onAddCompany={() => {
          setEditingCompany(null)
          setFormOpen(true)
        }}
        onViewCompany={setViewingCompany}
        onEditCompany={(c) => {
          setEditingCompany(c)
          setFormOpen(true)
        }}
        onToggleStatus={(c) => void handleToggle(c)}
        onOpenDashboard={handleOpenDashboard}
      />

      <AddCompanyDialog
        key={editingCompany ? editingCompany.id : formOpen ? "create-open" : "closed"}
        open={formOpen}
        editingCompany={editingCompany}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) setEditingCompany(null)
        }}
        onCompanySaved={async () => {
          await loadCompanies()
        }}
      />

      <ViewCompanyDialog
        company={viewingCompany}
        onOpenChange={(open) => {
          if (!open) setViewingCompany(null)
        }}
        onOpenDashboard={handleOpenDashboard}
      />
    </div>
  )
}

export const SuperAdminUsersPage: React.FC = () => {
  const [users, setUsers] = React.useState<PlatformUserRecord[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  const reload = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      setUsers(await fetchPlatformUsers())
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load platform users."
      )
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    let active = true
    fetchPlatformUsers()
      .then((rows) => {
        if (active) setUsers(rows)
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load users."
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-blue-600" />
            Platform Users ({users.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Live records from <code>public.user_profiles</code> and active memberships.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void reload()}
        >
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          Refresh
        </Button>
      </CardHeader>
      <CardContent className="pt-5">
        {isLoading ? (
          <TableSkeleton rows={4} />
        ) : errorMessage ? (
          <ErrorState
            title="Unable to load users"
            message={errorMessage}
            onRetry={() => void reload()}
          />
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No user profiles recorded yet"
            description="Verified user profiles appear automatically as users are provisioned in Supabase."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">User Name</th>
                  <th className="py-2.5 pr-4 font-medium">Profile ID</th>
                  <th className="py-2.5 pr-4 font-medium">Active Companies</th>
                  <th className="py-2.5 text-right font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {u.full_name || "Unnamed Profile"}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-slate-500">
                      {u.id}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant="outline">{u.membershipCount}</Badge>
                    </td>
                    <td className="py-3 text-right font-mono text-[11px] text-slate-500">
                      {u.created_at.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export const SuperAdminAdminsPage: React.FC = () => {
  const [admins, setAdmins] = React.useState<PlatformAdminRecord[]>([])
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  React.useEffect(() => {
    let active = true
    fetchPlatformAdmins()
      .then((rows) => {
        if (active) setAdmins(rows)
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load platform admins."
          )
        }
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
      <CardHeader className="border-b border-slate-100">
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-blue-600" />
          Platform Super Administrators ({admins.length})
        </CardTitle>
        <CardDescription className="text-xs">
          Protected registry in <code>public.platform_admins</code>. Only active platform admins can manage entries via RLS.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-5">
        {isLoading ? (
          <TableSkeleton rows={3} />
        ) : errorMessage ? (
          <ErrorState title="Unable to load Super Admins" message={errorMessage} />
        ) : admins.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No active Super Admins found"
            description="Grant platform admin access via database migration or an existing active Super Admin."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Administrator</th>
                  <th className="py-2.5 pr-4 font-medium">Auth User ID</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 text-right font-medium">Granted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {admins.map((admin) => (
                  <tr key={admin.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {admin.full_name || "Super Administrator"}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-slate-500">
                      {admin.user_id}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        variant={
                          admin.status === "active" ? "success" : "destructive"
                        }
                      >
                        {admin.status}
                      </Badge>
                    </td>
                    <td className="py-3 text-right font-mono text-[11px] text-slate-500">
                      {admin.created_at.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export const SuperAdminModuleCatalogPage: React.FC = () => {
  return (
    <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
      <CardHeader className="border-b border-slate-100">
        <CardTitle className="flex items-center gap-2 text-base">
          <Blocks className="h-4 w-4 text-blue-600" />
          Platform Module Library ({initialModuleLibrary.length})
        </CardTitle>
        <CardDescription className="text-xs">
          System-wide ERP module catalog definitions available for tenant assignment.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {initialModuleLibrary.map((mod) => (
            <div
              key={mod.id}
              className="rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">{mod.name}</span>
                <Badge variant={mod.isActive ? "success" : "secondary"}>
                  {mod.isActive ? "Active" : "Disabled"}
                </Badge>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {mod.description}
              </p>
              <p className="mt-2 font-mono text-[10px] text-slate-400">
                key: {mod.moduleKey} • {mod.subModules.length} sub-modules
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export const SuperAdminRequestsPage: React.FC = () => {
  const [requests, setRequests] = React.useState<
    PlatformFeatureRequestRecord[]
  >([])
  const [isLoading, setIsLoading] = React.useState(true)

  React.useEffect(() => {
    let active = true
    fetchPlatformFeatureRequests()
      .then((rows) => {
        if (active) setRequests(rows)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
      <CardHeader className="border-b border-slate-100">
        <CardTitle className="flex items-center gap-2 text-base">
          <FilePlus2 className="h-4 w-4 text-blue-600" />
          Module & Feature Requests
        </CardTitle>
        <CardDescription className="text-xs">
          Incoming company module/feature requests stored in <code>public.feature_requests</code>.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-5">
        {isLoading ? (
          <TableSkeleton rows={3} />
        ) : requests.length === 0 ? (
          <EmptyState
            icon={FilePlus2}
            title="No module requests submitted"
            description="When company admins request new modules or feature modifications, they appear here for review."
          />
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {requests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div>
                  <div className="font-semibold text-slate-900">{req.title}</div>
                  <div className="text-[11px] text-slate-500">
                    {req.request_type} • {req.description}
                  </div>
                </div>
                <Badge variant="outline">{req.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export const SuperAdminPlansPage: React.FC = () => (
  <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
    <CardHeader className="border-b border-slate-100">
      <CardTitle className="flex items-center gap-2 text-base">
        <CreditCard className="h-4 w-4 text-blue-600" />
        Subscription Plans
      </CardTitle>
      <CardDescription className="text-xs">
        Platform billing tiers and tenant quota configuration.
      </CardDescription>
    </CardHeader>
    <CardContent className="pt-6">
      <EmptyState
        icon={CreditCard}
        title="No subscription plans configured yet"
        description="Subscription billing plans will populate here once billing tables and plan definitions are added."
      />
    </CardContent>
  </Card>
)

export const SuperAdminActivityLogsPage: React.FC = () => {
  const [logs, setLogs] = React.useState<PlatformActivityRecord[]>([])
  const [isLoading, setIsLoading] = React.useState(true)

  const reload = React.useCallback(async () => {
    setIsLoading(true)
    try {
      setLogs(await fetchRecentPlatformActivities(50))
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    let active = true
    fetchRecentPlatformActivities(50)
      .then((rows) => {
        if (active) setLogs(rows)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
      <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Activity className="h-4 w-4 text-blue-600" />
            Platform Activity Logs
          </CardTitle>
          <CardDescription className="text-xs">
            Immutable audit trail from <code>public.audit_logs</code>.
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void reload()}
        >
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          Refresh
        </Button>
      </CardHeader>
      <CardContent className="pt-5">
        {isLoading ? (
          <TableSkeleton rows={5} />
        ) : logs.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No audit activity recorded yet"
            description="Platform events generated by PostgreSQL triggers appear here automatically."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Timestamp</th>
                  <th className="py-2.5 pr-4 font-medium">Action</th>
                  <th className="py-2.5 pr-4 font-medium">Module</th>
                  <th className="py-2.5 pr-4 font-medium">Record</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 pr-4 font-mono text-[11px] text-slate-500">
                      {log.created_at.replace("T", " ").slice(0, 19)} UTC
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {log.action}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant="outline">{log.module}</Badge>
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] text-slate-500">
                      {log.record_type}
                      {log.record_id ? ` (${log.record_id})` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export const SuperAdminSystemSettingsPage: React.FC = () => {
  const { user } = useAuth()

  return (
    <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
      <CardHeader className="border-b border-slate-100">
        <CardTitle className="flex items-center gap-2 text-base">
          <Settings className="h-4 w-4 text-blue-600" />
          Platform System Settings
        </CardTitle>
        <CardDescription className="text-xs">
          Verified Super Administrator session and security configuration.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 pt-5 text-xs sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
          <div className="font-semibold text-slate-900">
            Active Administrator
          </div>
          <p className="mt-1 text-slate-600">
            Email: <span className="font-medium">{user?.email ?? "—"}</span>
          </p>
          <p className="text-slate-600">
            Auth User ID:{" "}
            <span className="font-mono text-[11px]">{user?.id ?? "—"}</span>
          </p>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Platform Authorization Enforced
          </div>
          <p className="mt-1 text-emerald-800">
            Access is verified against active records in{" "}
            <code>public.platform_admins</code> and PostgreSQL RLS.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
