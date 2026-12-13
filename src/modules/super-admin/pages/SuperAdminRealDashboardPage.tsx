import * as React from "react"
import { useNavigate, useOutletContext } from "react-router-dom"
import {
  Activity,
  Building2,
  CheckCircle2,
  Plus,
  Users,
  XCircle,
} from "lucide-react"
import { CardGridSkeleton, ErrorState } from "@/components/common"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useCompanies } from "@/hooks/use-companies"
import { useToast } from "@/hooks/use-toast"
import {
  fetchSuperAdminDashboardData,
  mapRealCompanyToLayoutCompany,
  toggleRealCompanyStatus,
} from "@/services/super-admin"
import type {
  PlatformActivityRecord,
  RealCompanyRecord,
  SuperAdminLiveStats,
} from "@/types/super-admin"
import { AddCompanyDialog } from "../components/AddCompanyDialog"
import { CompaniesDirectorySection } from "../components/CompaniesDirectorySection"
import type { SuperAdminOutletContext } from "../components/SuperAdminLayout"
import { ViewCompanyDialog } from "../components/ViewCompanyDialog"

const ZERO_STATS: SuperAdminLiveStats = {
  totalCompanies: 0,
  activeCompanies: 0,
  inactiveCompanies: 0,
  totalPlatformUsers: 0,
}

export const SuperAdminRealDashboardPage: React.FC = () => {
  const outletCtx = useOutletContext<SuperAdminOutletContext | undefined>()
  const { setActiveCompany, refreshCompanies } = useCompanies()
  const { success, error: toastError } = useToast()
  const navigate = useNavigate()

  const [companies, setCompanies] = React.useState<RealCompanyRecord[]>([])
  const [stats, setStats] = React.useState<SuperAdminLiveStats>(ZERO_STATS)
  const [activities, setActivities] = React.useState<PlatformActivityRecord[]>(
    []
  )
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [formOpen, setFormOpen] = React.useState(false)
  const [editingCompany, setEditingCompany] =
    React.useState<RealCompanyRecord | null>(null)
  const [viewingCompany, setViewingCompany] =
    React.useState<RealCompanyRecord | null>(null)
  const [togglingId, setTogglingId] = React.useState<string | null>(null)

  const refreshDashboard = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const payload = await fetchSuperAdminDashboardData()
      setCompanies(payload.companies)
      setStats(payload.stats)
      setActivities(payload.recentActivities)
      await refreshCompanies()
    } catch (err) {
      setCompanies([])
      setStats(ZERO_STATS)
      setActivities([])
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Unable to load live platform statistics from Supabase."
      )
    } finally {
      setIsLoading(false)
    }
  }, [refreshCompanies])

  React.useEffect(() => {
    let active = true
    fetchSuperAdminDashboardData()
      .then((payload) => {
        if (!active) return
        setCompanies(payload.companies)
        setStats(payload.stats)
        setActivities(payload.recentActivities)
        setErrorMessage(null)
      })
      .catch((err) => {
        if (!active) return
        setCompanies([])
        setStats(ZERO_STATS)
        setActivities([])
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Unable to load live platform statistics from Supabase."
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const handleOpenAddModal = () => {
    setEditingCompany(null)
    setFormOpen(true)
  }

  const handleOpenEditModal = (company: RealCompanyRecord) => {
    setEditingCompany(company)
    setFormOpen(true)
  }

  const handleToggleCompanyStatus = async (company: RealCompanyRecord) => {
    if (togglingId) return
    const nextStatus = company.status === "active" ? "inactive" : "active"
    setTogglingId(company.id)
    try {
      const updated = await toggleRealCompanyStatus(company.id, nextStatus)
      success(
        nextStatus === "active" ? "Company Activated" : "Company Deactivated",
        `${updated.name} is now ${nextStatus}.`
      )
      await refreshDashboard()
    } catch (err) {
      toastError(
        "Status Update Failed",
        err instanceof Error ? err.message : "Could not update company status."
      )
    } finally {
      setTogglingId(null)
    }
  }

  const handleOpenCompanyDashboard = (company: RealCompanyRecord) => {
    setActiveCompany(mapRealCompanyToLayoutCompany(company, true))
    navigate(`/company/${company.id}/dashboard`)
  }

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Welcome back, Nasim!
          </h2>
          <p className="text-sm text-slate-500">
            Manage your companies, users and platform operations from one place.
          </p>
        </div>
        <Button
          type="button"
          onClick={handleOpenAddModal}
          className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700 sm:shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Company
        </Button>
      </div>

      {errorMessage ? (
        <ErrorState
          title="Unable to load Supabase platform data"
          message={errorMessage}
          onRetry={() => void refreshDashboard()}
        />
      ) : null}

      {/* Four Live Statistics Cards */}
      {isLoading ? (
        <CardGridSkeleton count={4} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-slate-500">
                Total Companies
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Building2 className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-slate-900">
                {stats.totalCompanies}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Registered database tenants
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-slate-500">
                Active Companies
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-slate-900">
                {stats.activeCompanies}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Live operational entities
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-slate-500">
                Inactive Companies
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <XCircle className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-slate-900">
                {stats.inactiveCompanies}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Paused or suspended tenants
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-slate-500">
                Total Platform Users
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                <Users className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-slate-900">
                {stats.totalPlatformUsers}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Verified user profiles
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Your Companies Section */}
      <CompaniesDirectorySection
        companies={companies}
        isLoading={isLoading}
        globalSearch={outletCtx?.globalSearch}
        togglingId={togglingId}
        onAddCompany={handleOpenAddModal}
        onViewCompany={setViewingCompany}
        onEditCompany={handleOpenEditModal}
        onToggleStatus={(company) => void handleToggleCompanyStatus(company)}
        onOpenDashboard={handleOpenCompanyDashboard}
      />

      {/* Recent Platform Activity Section (Real audit_logs only) */}
      <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Activity className="h-4 w-4 text-blue-600" />
              Recent Platform Activity
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Live audit events recorded by PostgreSQL triggers in <code>public.audit_logs</code>
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => navigate("/super-admin/activity")}
            className="text-xs text-blue-600 hover:text-blue-700"
          >
            View All Logs
          </Button>
        </CardHeader>
        <CardContent className="pt-4">
          {activities.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 py-10 text-center">
              <p className="text-xs font-medium text-slate-700">
                No platform activities recorded yet.
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Actions such as company creation, status changes, user additions, and module updates appear here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {activities.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 font-medium text-slate-900">
                      <span>{item.action}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {item.record_type}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Module: {item.module}
                      {item.record_id ? ` • Record: ${item.record_id}` : ""}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {item.created_at.replace("T", " ").slice(0, 19)} UTC
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <AddCompanyDialog
        key={editingCompany ? editingCompany.id : formOpen ? "create-open" : "closed"}
        open={formOpen}
        editingCompany={editingCompany}
        onOpenChange={(nextOpen) => {
          setFormOpen(nextOpen)
          if (!nextOpen) setEditingCompany(null)
        }}
        onCompanySaved={async () => {
          await refreshDashboard()
        }}
      />

      <ViewCompanyDialog
        company={viewingCompany}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setViewingCompany(null)
        }}
        onOpenDashboard={handleOpenCompanyDashboard}
      />
    </div>
  )
}
