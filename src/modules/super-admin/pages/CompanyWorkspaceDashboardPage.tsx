import * as React from "react"
import { useNavigate, useParams } from "react-router-dom"
import {
  ArrowLeft,
  Building2,
  CheckSquare,
  FolderKanban,
  Globe,
  Mail,
  MapPin,
  Phone,
  Target,
  Users,
} from "lucide-react"
import {
  CardGridSkeleton,
  EmptyState,
  ErrorState,
  PageHeading,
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
import { useAuth } from "@/hooks/use-auth"
import { useCompanies } from "@/hooks/use-companies"
import { fetchCompanyWorkspaceSummary } from "@/services/super-admin"
import type { CompanyWorkspaceSummary } from "@/types/super-admin"

export const CompanyWorkspaceDashboardPage: React.FC = () => {
  const { companyId } = useParams<{ companyId: string }>()
  const { user } = useAuth()
  const { selectCompanyById } = useCompanies()
  const navigate = useNavigate()

  const [summary, setSummary] = React.useState<CompanyWorkspaceSummary | null>(
    null
  )
  const [isLoading, setIsLoading] = React.useState(Boolean(companyId))
  const [errorMessage, setErrorMessage] = React.useState<string | null>(
    companyId ? null : "Missing company ID."
  )

  React.useEffect(() => {
    if (!companyId) return
    let active = true
    fetchCompanyWorkspaceSummary(companyId)
      .then((res) => {
        if (!active) return
        setSummary(res)
        setErrorMessage(null)
        selectCompanyById(res.company.id)
      })
      .catch((err) => {
        if (!active) return
        setSummary(null)
        setErrorMessage(
          err instanceof Error ? err.message : "Unable to load company workspace."
        )
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [companyId, selectCompanyById])

  if (isLoading) {
    return (
      <div className="space-y-6">
        <CardGridSkeleton count={4} />
      </div>
    )
  }

  if (errorMessage || !summary) {
    return (
      <div className="space-y-6">
        <ErrorState
          title="Company Workspace Unavailable"
          message={errorMessage ?? "The requested company could not be loaded."}
          onRetry={() => navigate("/super-admin/dashboard")}
          retryLabel="Back to Super Admin Dashboard"
        />
      </div>
    )
  }

  const { company } = summary
  const code = company.company_code?.trim() || company.slug.toUpperCase()
  const hasAnyOperationalRecords =
    summary.activeEmployees > 0 ||
    summary.totalLeads > 0 ||
    summary.activeProjects > 0 ||
    summary.pendingTasks > 0

  return (
    <div className="space-y-6">
      <PageHeading
        title={company.name}
        description={`Company Code: ${code} • ${company.business_type || "Organization"} • Live Supabase workspace`}
        badge={company.status === "active" ? "Active" : "Inactive"}
        actions={
          user?.isPlatformAdmin ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigate("/super-admin/dashboard")}
              className="gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Super Admin Dashboard
            </Button>
          ) : undefined
        }
      />

      {/* Company Metadata Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="h-4 w-4 text-primary" />
            Company Profile
          </CardTitle>
          <CardDescription className="text-xs">
            Direct record from <code>public.companies</code>
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Mail className="h-3.5 w-3.5" /> Email
            </div>
            <div className="font-medium">{company.email || "—"}</div>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Phone className="h-3.5 w-3.5" /> Phone
            </div>
            <div className="font-medium">{company.phone || "—"}</div>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <MapPin className="h-3.5 w-3.5" /> Address
            </div>
            <div className="font-medium">{company.address || "—"}</div>
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Globe className="h-3.5 w-3.5" /> Website
            </div>
            <div className="font-medium">
              {company.website ? (
                <a
                  href={company.website}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary hover:underline"
                >
                  {company.website}
                </a>
              ) : (
                "—"
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Real Database Counts */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Active Employees
            </CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.activeEmployees}</div>
            <p className="text-xs text-muted-foreground">
              Active <code>company_memberships</code>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              CRM Leads
            </CardTitle>
            <Target className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.totalLeads}</div>
            <p className="text-xs text-muted-foreground">
              Scoped <code>public.leads</code>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Active Projects
            </CardTitle>
            <FolderKanban className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.activeProjects}</div>
            <p className="text-xs text-muted-foreground">
              Scoped <code>public.projects</code>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pending Tasks
            </CardTitle>
            <CheckSquare className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{summary.pendingTasks}</div>
            <p className="text-xs text-muted-foreground">
              Scoped <code>public.tasks</code>
            </p>
          </CardContent>
        </Card>
      </div>

      {!hasAnyOperationalRecords && (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={Building2}
              title={`Workspace ready for ${company.name}`}
              description="No employees, CRM leads, projects, or tasks exist in Supabase for this company yet. Counts will populate automatically as records are created."
              secondaryAction={
                <Badge variant="outline">Company Code: {code}</Badge>
              }
            />
          </CardContent>
        </Card>
      )}
    </div>
  )
}
