import * as React from "react"
import { useNavigate, useOutletContext } from "react-router-dom"
import {
  Activity,
  ArrowRight,
  Blocks,
  Building2,
  CheckCircle2,
  Download,
  ShieldCheck,
  Users,
} from "lucide-react"
import { PageHeading, StatusBadge } from "@/components/common"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import { CheckboxInput } from "@/components/forms"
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
import { useCompanies } from "@/hooks/use-companies"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { useFinance } from "@/hooks/use-finance"
import { useModules } from "@/hooks/use-modules"
import { useReports } from "@/hooks/use-reports"
import { useToast } from "@/hooks/use-toast"
import { formatMoney } from "@/modules/finance/utils/formatters"
import { computeSuperAdminOverview } from "@/services/reports"
import type { SuperAdminCompanyRow } from "@/types/reports"

export const SuperAdminDashboardPage: React.FC = () => {
  const { setActiveCompany } = useOutletContext<LayoutContextType>()
  const navigate = useNavigate()
  const { hasRole } = useAuth()
  const { companies } = useCompanies()
  const { staff } = useCrm()
  const { companyModules, modules, auditLogs } = useModules()
  const { projects } = useDelivery()
  const { transactions } = useFinance()
  const { activityLogs, runExportJob } = useReports()
  const { success, error: toastError } = useToast()

  const [showConsolidatedSummary, setShowConsolidatedSummary] =
    React.useState(false)

  const overview = React.useMemo(
    () =>
      computeSuperAdminOverview({
        companies,
        staff,
        companyModules,
        projects,
        transactions,
      }),
    [companies, staff, companyModules, projects, transactions]
  )

  const handleOpenCeoDashboard = (companyId: string) => {
    const target = companies.find((c) => c.id === companyId)
    if (!target) return
    setActiveCompany(target)
    success(
      `Switched to ${target.name}`,
      "Opened company-isolated CEO Dashboard."
    )
    navigate("/reports/ceo")
  }

  const handleExportPlatformOverview = () => {
    try {
      const job = runExportJob({
        companyId: null,
        companyName: "Platform Wide",
        scope: "Platform",
        reportKey: "super_admin_overview",
        title: "Super Admin Company Overview",
        format: "CSV",
        filters: {},
        headers: [
          "Company Code",
          "Company Name",
          "Status",
          "Timezone",
          "Currency",
          "Active Employees",
          "Active Projects",
          "Enabled Modules",
        ],
        rows: overview.companies.map((c) => [
          c.code,
          c.name,
          c.status,
          c.timezone,
          c.currency,
          c.activeEmployees,
          c.activeProjects,
          c.enabledModulesCount,
        ]),
      })
      success("Platform overview exported", `Generated ${job.fileName}.`)
    } catch (err) {
      toastError(
        "Export blocked",
        err instanceof Error ? err.message : "Permission required"
      )
    }
  }

  const columns: DataTableColumn<SuperAdminCompanyRow>[] = [
    {
      id: "company",
      header: "Company",
      accessorKey: "name",
      sortable: true,
      cell: (row) => (
        <div>
          <div className="font-semibold">{row.name}</div>
          <div className="text-xs text-muted-foreground">
            {row.code} · {row.timezone} · {row.currency}
          </div>
        </div>
      ),
    },
    {
      id: "status",
      header: "Status",
      cell: (row) => (
        <StatusBadge
          status={row.status}
          variant={row.status === "active" ? "success" : "warning"}
          label={row.status}
        />
      ),
    },
    {
      id: "employees",
      header: "Active Staff",
      accessorKey: "activeEmployees",
      align: "right",
    },
    {
      id: "projects",
      header: "Active Projects",
      accessorKey: "activeProjects",
      align: "right",
    },
    {
      id: "modules",
      header: "Enabled Modules",
      cell: (row) => (
        <span className="text-xs font-medium">
          {row.enabledModulesCount} / {modules.length} enabled
        </span>
      ),
    },
    {
      id: "cash",
      header: "Isolated Cash Ledger",
      cell: (row) => (
        <div className="text-xs">
          <div className="text-emerald-700 dark:text-emerald-400">
            In: {formatMoney(row.cashIncome, row.currency)}
          </div>
          <div className="text-rose-700 dark:text-rose-400">
            Out: {formatMoney(row.cashExpenses, row.currency)}
          </div>
        </div>
      ),
    },
    {
      id: "action",
      header: "CEO View",
      align: "right",
      cell: (row) => (
        <Button
          size="sm"
          variant="outline"
          onClick={() => handleOpenCeoDashboard(row.companyId)}
        >
          Open CEO Dashboard
          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Super Admin Platform Overview"
        description="Platform-level company directory, user counts, enabled modules, and tenant isolation oversight."
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Super Admin Platform Overview" },
        ]}
        badge={
          <StatusBadge
            status="Platform"
            variant="info"
            label={hasRole(["Super Admin"]) ? "Super Admin" : "Platform View"}
          />
        }
        actions={
          <Button size="sm" variant="outline" onClick={handleExportPlatformOverview}>
            <Download className="mr-1.5 h-4 w-4" />
            Export Directory CSV
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Companies
            </CardTitle>
            <Building2 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overview.totalCompanies}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Registered tenant organizations
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active Companies
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overview.activeCompanies}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Operational tenant workspaces
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Users
            </CardTitle>
            <Users className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overview.totalUsers}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Unique authenticated memberships
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active Employees
            </CardTitle>
            <Activity className="h-4 w-4 text-indigo-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {overview.activeEmployees}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Active staff seats across tenants
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">
                Company-wise Business Overview
              </CardTitle>
              <CardDescription>
                Each company&apos;s financial ledger remains strictly isolated.
                Select any company to launch its dedicated CEO Dashboard.
              </CardDescription>
            </div>
            <div className="rounded-md border border-border bg-muted/40 px-3 py-1.5">
              <CheckboxInput
                label="Authorize multi-currency consolidated reference view"
                checked={showConsolidatedSummary}
                onChange={(e) => setShowConsolidatedSummary(e.target.checked)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {showConsolidatedSummary && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <ShieldCheck className="h-4 w-4 text-amber-600" />
                Explicit Consolidated Platform View (Reference Sum Across Currencies):
              </span>
              <span>
                Cash In:{" "}
                <strong>
                  {overview.companies
                    .reduce((s, c) => s + c.cashIncome, 0)
                    .toFixed(2)}
                </strong>{" "}
                · Cash Out:{" "}
                <strong>
                  {overview.companies
                    .reduce((s, c) => s + c.cashExpenses, 0)
                    .toFixed(2)}
                </strong>
              </span>
            </div>
          )}

          <DataTable
            data={overview.companies}
            columns={columns}
            getRowId={(r) => r.companyId}
            searchPlaceholder="Filter companies..."
          />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Blocks className="h-4 w-4 text-primary" />
              Enabled Modules by Company
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {overview.companies.map((c) => (
              <div key={c.companyId} className="rounded-lg border border-border p-3">
                <div className="mb-1.5 flex items-center justify-between font-semibold">
                  <span>{c.name}</span>
                  <span>{c.enabledModulesCount} active</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {c.enabledModuleKeys.map((key) => (
                    <span
                      key={key}
                      className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                    >
                      {key}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Recent Registrations & Platform Activity
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="space-y-1.5">
              <h4 className="font-semibold text-muted-foreground">
                Recent Company Registrations
              </h4>
              {overview.recentRegistrations.map((reg) => (
                <div
                  key={reg.companyId}
                  className="flex items-center justify-between rounded border border-border px-3 py-2"
                >
                  <span className="font-medium">
                    {reg.name} ({reg.code})
                  </span>
                  <span className="text-muted-foreground">{reg.timezone}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1.5 pt-2">
              <h4 className="font-semibold text-muted-foreground">
                Recent Platform Events ({auditLogs.length + activityLogs.length})
              </h4>
              {auditLogs.slice(0, 4).map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between rounded border border-border px-3 py-1.5"
                >
                  <span>
                    {log.action}: {log.summary}
                  </span>
                  <span className="text-muted-foreground">
                    {log.createdAt.slice(0, 10)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
