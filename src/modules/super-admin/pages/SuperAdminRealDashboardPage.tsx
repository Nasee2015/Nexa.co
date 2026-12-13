import * as React from "react"
import { useNavigate } from "react-router-dom"
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react"
import {
  CardGridSkeleton,
  EmptyState,
  ErrorState,
  PageHeading,
  SearchBar,
  TableSkeleton,
} from "@/components/common"
import { SelectInput } from "@/components/forms"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAuth } from "@/hooks/use-auth"
import { useCompanies } from "@/hooks/use-companies"
import { useToast } from "@/hooks/use-toast"
import {
  fetchSuperAdminDashboardData,
  mapRealCompanyToLayoutCompany,
  toggleRealCompanyStatus,
} from "@/services/super-admin"
import type {
  RealCompanyRecord,
  SuperAdminLiveStats,
} from "@/types/super-admin"
import { AddCompanyDialog } from "../components/AddCompanyDialog"
import { ViewCompanyDialog } from "../components/ViewCompanyDialog"

const ZERO_STATS: SuperAdminLiveStats = {
  totalCompanies: 0,
  activeCompanies: 0,
  inactiveCompanies: 0,
  totalPlatformUsers: 0,
}

export const SuperAdminRealDashboardPage: React.FC = () => {
  const { user } = useAuth()
  const { setActiveCompany, refreshCompanies } = useCompanies()
  const { success, error: toastError } = useToast()
  const navigate = useNavigate()

  const [companies, setCompanies] = React.useState<RealCompanyRecord[]>([])
  const [stats, setStats] = React.useState<SuperAdminLiveStats>(ZERO_STATS)
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [search, setSearch] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState("all")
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
      await refreshCompanies()
    } catch (err) {
      setCompanies([])
      setStats(ZERO_STATS)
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
        setErrorMessage(null)
      })
      .catch((err) => {
        if (!active) return
        setCompanies([])
        setStats(ZERO_STATS)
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

  const filteredCompanies = React.useMemo(() => {
    const query = search.trim().toLowerCase()
    return companies.filter((company) => {
      if (statusFilter === "active" && company.status !== "active") {
        return false
      }
      if (statusFilter === "inactive" && company.status === "active") {
        return false
      }
      if (!query) return true
      const hay = [
        company.name,
        company.company_code ?? company.slug,
        company.business_type ?? "",
        company.email ?? "",
      ]
        .join(" ")
        .toLowerCase()
      return hay.includes(query)
    })
  }, [companies, search, statusFilter])

  return (
    <div className="space-y-6">
      <PageHeading
        title="Super Admin Dashboard"
        description={`Platform Administrator: ${user?.email ?? ""} • Live multi-company directory and tenant controls.`}
        badge="Platform Admin Verified"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refreshDashboard()}
              disabled={isLoading}
              className="gap-1.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleOpenAddModal}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Add Company
            </Button>
          </div>
        }
      />

      {/* 4 Live Database KPI Cards */}
      {isLoading ? (
        <CardGridSkeleton count={4} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Total Companies
              </CardTitle>
              <Building2 className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalCompanies}</div>
              <p className="text-xs text-muted-foreground">
                Registered in Supabase
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Active Companies
              </CardTitle>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.activeCompanies}</div>
              <p className="text-xs text-muted-foreground">
                Operational tenant workspaces
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Inactive Companies
              </CardTitle>
              <XCircle className="h-4 w-4 text-amber-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.inactiveCompanies}</div>
              <p className="text-xs text-muted-foreground">
                Inactive or suspended
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Total Platform Users
              </CardTitle>
              <Users className="h-4 w-4 text-sky-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {stats.totalPlatformUsers}
              </div>
              <p className="text-xs text-muted-foreground">
                Verified user profiles
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Company Directory Table */}
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Company Management ({companies.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Manage organizations stored in PostgreSQL <code>public.companies</code>.
              </CardDescription>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <SearchBar
                value={search}
                onValueChange={setSearch}
                placeholder="Search by company name, code, business type, or email..."
                containerClassName="w-full"
              />
            </div>
            <SelectInput
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: "all", label: "All Statuses" },
                { value: "active", label: "Active" },
                { value: "inactive", label: "Inactive" },
              ]}
              aria-label="Filter companies by status"
            />
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <TableSkeleton rows={4} />
          ) : errorMessage ? (
            <ErrorState
              title="Unable to load companies from Supabase"
              message={errorMessage}
              onRetry={() => void refreshDashboard()}
            />
          ) : companies.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No companies created yet"
              description="Your Supabase database currently has 0 companies. Click Add Company to register your first organization."
              actionLabel="Add Company"
              onAction={handleOpenAddModal}
            />
          ) : filteredCompanies.length === 0 ? (
            <EmptyState
              title="No matching companies"
              description="Adjust your search query or status filter to view created companies."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-2.5 pr-4 font-medium">Company Name</th>
                    <th className="py-2.5 pr-4 font-medium">Company Code</th>
                    <th className="py-2.5 pr-4 font-medium">Business Type</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 pr-4 font-medium">Created Date</th>
                    <th className="py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredCompanies.map((company) => {
                    const isActive = company.status === "active"
                    const displayCode =
                      company.company_code?.trim() ||
                      company.slug.toUpperCase()
                    return (
                      <tr key={company.id} className="hover:bg-muted/30">
                        <td className="py-3 pr-4">
                          <div className="font-semibold text-foreground">
                            {company.name}
                          </div>
                          {company.email && (
                            <div className="text-[11px] text-muted-foreground">
                              {company.email}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] font-medium text-foreground">
                          {displayCode}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant="outline">
                            {company.business_type || "Other"}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={isActive ? "success" : "secondary"}>
                            {isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] text-muted-foreground">
                          {company.created_at.slice(0, 10)}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setViewingCompany(company)}
                              className="h-7 px-2 text-xs"
                              title="View Company"
                            >
                              <Eye className="mr-1 h-3.5 w-3.5" />
                              View
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleOpenEditModal(company)}
                              className="h-7 px-2 text-xs"
                              title="Edit Company"
                            >
                              <Pencil className="mr-1 h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={togglingId === company.id}
                              onClick={() =>
                                void handleToggleCompanyStatus(company)
                              }
                              className="h-7 px-2 text-xs"
                            >
                              <Power className="mr-1 h-3 w-3" />
                              {isActive ? "Deactivate" : "Activate"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                handleOpenCompanyDashboard(company)
                              }
                              className="h-7 px-2.5 text-xs"
                            >
                              Open Dashboard
                              <ArrowRight className="ml-1 h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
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
