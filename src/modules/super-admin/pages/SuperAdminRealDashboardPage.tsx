import * as React from "react"
import {
  Building2,
  CheckCircle2,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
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
import { fetchSuperAdminDashboardData } from "@/services/super-admin"
import type {
  RealCompanyRecord,
  SuperAdminLiveStats,
} from "@/types/super-admin"
import { AddCompanyDialog } from "../components/AddCompanyDialog"

const ZERO_STATS: SuperAdminLiveStats = {
  totalCompanies: 0,
  activeCompanies: 0,
  inactiveCompanies: 0,
  totalUsers: 0,
  totalActiveEmployees: 0,
}

export const SuperAdminRealDashboardPage: React.FC = () => {
  const { user } = useAuth()

  const [companies, setCompanies] = React.useState<RealCompanyRecord[]>([])
  const [stats, setStats] = React.useState<SuperAdminLiveStats>(ZERO_STATS)
  const [isLoading, setIsLoading] = React.useState(true)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)
  const [search, setSearch] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState("all")
  const [isAddOpen, setIsAddOpen] = React.useState(false)

  const refreshDashboard = React.useCallback(async () => {
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const payload = await fetchSuperAdminDashboardData()
      setCompanies(payload.companies)
      setStats(payload.stats)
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
  }, [])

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

  const filteredCompanies = React.useMemo(() => {
    const query = search.trim().toLowerCase()
    return companies.filter((company) => {
      if (statusFilter !== "all" && company.status !== statusFilter) {
        return false
      }
      if (!query) return true
      const hay = [
        company.name,
        company.slug,
        company.business_type ?? "",
        company.email ?? "",
        company.phone ?? "",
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
        description={`Verified Platform Admin (${user?.email ?? ""}) • Live PostgreSQL multi-company metrics and tenant creation.`}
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
              onClick={() => setIsAddOpen(true)}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" />
              + Add Company
            </Button>
          </div>
        }
      />

      {/* Live Database KPI Strip */}
      {isLoading ? (
        <CardGridSkeleton count={5} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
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
                From `public.companies`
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
              <p className="text-xs text-muted-foreground">Status = active</p>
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
                Total Users
              </CardTitle>
              <Users className="h-4 w-4 text-sky-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.totalUsers}</div>
              <p className="text-xs text-muted-foreground">
                Registered `user_profiles`
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Total Active Employees
              </CardTitle>
              <UserCheck className="h-4 w-4 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {stats.totalActiveEmployees}
              </div>
              <p className="text-xs text-muted-foreground">
                Active `company_memberships`
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Company Directory */}
      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Registered Companies ({companies.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Live tenant directory queried from Supabase using your active
                platform_admins authorization.
              </CardDescription>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <SearchBar
                value={search}
                onValueChange={setSearch}
                placeholder="Search by company name, slug, business type, or email..."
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
                { value: "suspended", label: "Suspended" },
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
              title="Unable to fetch Supabase companies"
              message={errorMessage}
              onRetry={() => void refreshDashboard()}
            />
          ) : companies.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No companies registered yet"
              description="The companies table in Supabase currently has 0 records. Add your first tenant organization to begin."
              actionLabel="+ Add Company"
              onAction={() => setIsAddOpen(true)}
            />
          ) : filteredCompanies.length === 0 ? (
            <EmptyState
              title="No matching companies"
              description="Clear your search query or status filter to view all registered companies."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-2.5 pr-4 font-medium">Company Name</th>
                    <th className="py-2.5 pr-4 font-medium">Slug</th>
                    <th className="py-2.5 pr-4 font-medium">Business Type</th>
                    <th className="py-2.5 pr-4 font-medium">Contact</th>
                    <th className="py-2.5 pr-4 font-medium">Address</th>
                    <th className="py-2.5 pr-4 font-medium">Status</th>
                    <th className="py-2.5 text-right font-medium">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredCompanies.map((company) => (
                    <tr key={company.id} className="hover:bg-muted/30">
                      <td className="py-3 pr-4 font-semibold text-foreground">
                        {company.name}
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px] text-muted-foreground">
                        {company.slug}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="outline">
                          {company.business_type || "Unspecified"}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4">
                        <div>{company.email || "—"}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {company.phone || "—"}
                        </div>
                      </td>
                      <td className="max-w-xs truncate py-3 pr-4 text-muted-foreground">
                        {company.address || "—"}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge
                          variant={
                            company.status === "active"
                              ? "success"
                              : company.status === "suspended"
                                ? "destructive"
                                : "secondary"
                          }
                        >
                          {company.status}
                        </Badge>
                      </td>
                      <td className="py-3 text-right font-mono text-[11px] text-muted-foreground">
                        {company.created_at.slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <AddCompanyDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        onCompanyCreated={async () => {
          await refreshDashboard()
        }}
      />
    </div>
  )
}
