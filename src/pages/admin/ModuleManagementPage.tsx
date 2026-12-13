import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  Blocks,
  Building2,
  CheckCircle2,
  History,
  Layers,
  Power,
  ShieldCheck,
  Sliders,
  XCircle,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  DataTable,
  type DataTableColumn,
} from "@/components/data-table"
import {
  EmptyState,
  FilterDropdown,
  PageHeading,
  StatusBadge,
} from "@/components/common"
import { DetailsDialog } from "@/components/dialogs"
import { CheckboxInput, SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCompanies } from "@/hooks/use-companies"
import { useModules } from "@/hooks/use-modules"
import { useToast } from "@/hooks/use-toast"
import type { ModuleDefinition } from "@/types/modules"

interface ModuleLibraryRow extends ModuleDefinition {
  companyEnabled: boolean
  enabledFeaturesCount: number
  totalFeaturesCount: number
}

export const ModuleManagementPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { companies } = useCompanies()
  const {
    modules,
    auditLogs,
    isModuleEnabled,
    isFeatureEnabled,
    toggleCompanyModule,
    toggleCompanyFeature,
  } = useModules()
  const { success, warning, error: toastError } = useToast()

  const [selectedCompanyId, setSelectedCompanyId] = React.useState(
    activeCompany.id
  )
  const [searchQuery, setSearchQuery] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState<string[]>([])
  const [featureModalModule, setFeatureModalModule] =
    React.useState<ModuleDefinition | null>(null)

  const selectedCompany =
    companies.find((c) => c.id === selectedCompanyId) ?? companies[0] ?? null

  const rows: ModuleLibraryRow[] = React.useMemo(() => {
    if (!selectedCompany) return []
    return modules.map((mod) => {
      const allFeatures = mod.subModules.flatMap((sm) => sm.features)
      const companyEnabled = isModuleEnabled(selectedCompany.id, mod.moduleKey)
      const enabledFeaturesCount = companyEnabled
        ? allFeatures.filter((f) =>
            isFeatureEnabled(selectedCompany.id, mod.moduleKey, f.featureKey)
          ).length
        : 0

      return {
        ...mod,
        companyEnabled,
        enabledFeaturesCount,
        totalFeaturesCount: allFeatures.length,
      }
    })
  }, [modules, selectedCompany, isModuleEnabled, isFeatureEnabled])

  const filteredRows = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return rows.filter((row) => {
      const matchesSearch =
        !q ||
        row.name.toLowerCase().includes(q) ||
        row.moduleKey.toLowerCase().includes(q) ||
        row.description.toLowerCase().includes(q)

      const matchesStatus =
        statusFilter.length === 0 ||
        (statusFilter.includes("enabled") && row.companyEnabled) ||
        (statusFilter.includes("disabled") && !row.companyEnabled)

      return matchesSearch && matchesStatus
    })
  }, [rows, searchQuery, statusFilter])

  const enabledCount = rows.filter((r) => r.companyEnabled).length
  const disabledCount = rows.length - enabledCount
  const companyAuditLogs = selectedCompany
    ? auditLogs.filter((log) => log.companyId === selectedCompany.id)
    : []

  const handleToggleModule = (row: ModuleLibraryRow) => {
    if (!selectedCompany) return
    const nextState = !row.companyEnabled
    try {
      toggleCompanyModule(selectedCompany.id, row.id, nextState)
      if (nextState) {
        success(
          `${row.name} Enabled`,
          `Authorized for ${selectedCompany.name} (${selectedCompany.code}).`
        )
      } else {
        warning(
          `${row.name} Disabled`,
          `Direct access blocked for ${selectedCompany.name} (${selectedCompany.code}).`
        )
      }
    } catch (err) {
      toastError(
        "Authorization Denied",
        err instanceof Error ? err.message : "Action failed."
      )
    }
  }

  const handleToggleFeature = (
    mod: ModuleDefinition,
    featureId: string,
    featureName: string,
    nextState: boolean
  ) => {
    try {
      toggleCompanyFeature(selectedCompany.id, featureId, nextState)
      success(
        `Feature ${nextState ? "Enabled" : "Disabled"}`,
        `${mod.name} → ${featureName} updated for ${selectedCompany.code}.`
      )
    } catch (err) {
      toastError(
        "Authorization Denied",
        err instanceof Error ? err.message : "Action failed."
      )
    }
  }

  const columns: DataTableColumn<ModuleLibraryRow>[] = [
    {
      id: "name",
      header: "Module",
      accessorKey: "name",
      sortable: true,
      cell: (row) => (
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">{row.name}</span>
            <code className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
              {row.moduleKey}
            </code>
          </div>
          <p className="text-[11px] text-muted-foreground line-clamp-1 max-w-sm">
            {row.description}
          </p>
        </div>
      ),
    },
    {
      id: "release",
      header: "Catalog Release",
      accessorFn: (row) => row.latestRelease.releaseStatus,
      sortable: true,
      cell: (row) => (
        <div className="space-y-1">
          <Badge
            variant={
              row.latestRelease.releaseStatus === "Released"
                ? "success"
                : row.latestRelease.releaseStatus === "Beta"
                ? "info"
                : "secondary"
            }
            className="text-[10px]"
          >
            {row.latestRelease.releaseStatus} • {row.latestRelease.version}
          </Badge>
        </div>
      ),
    },
    {
      id: "features",
      header: "Features",
      accessorFn: (row) => row.enabledFeaturesCount,
      cell: (row) => (
        <span className="text-xs font-medium text-muted-foreground">
          {row.enabledFeaturesCount} / {row.totalFeaturesCount} enabled
        </span>
      ),
    },
    {
      id: "status",
      header: "Company Status",
      accessorFn: (row) => (row.companyEnabled ? "Enabled" : "Disabled"),
      sortable: true,
      cell: (row) => (
        <StatusBadge
          status={row.companyEnabled ? "active" : "inactive"}
          label={row.companyEnabled ? "Enabled" : "Disabled"}
        />
      ),
    },
    {
      id: "controls",
      header: "Controls",
      align: "right",
      cell: (row) => (
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 text-xs"
            onClick={() => setFeatureModalModule(row)}
          >
            <Sliders className="h-3 w-3" />
            Features
          </Button>
          <Button
            type="button"
            variant={row.companyEnabled ? "outline" : "default"}
            size="sm"
            className="h-7 gap-1 text-xs"
            disabled={row.moduleKey === "settings" || row.moduleKey === "dashboard"}
            title={
              row.moduleKey === "settings" || row.moduleKey === "dashboard"
                ? "Core system module remains enabled"
                : undefined
            }
            onClick={() => handleToggleModule(row)}
          >
            <Power className="h-3 w-3" />
            {row.companyEnabled ? "Disable" : "Enable"}
          </Button>
        </div>
      ),
    },
  ]

  if (!selectedCompany) {
    return (
      <EmptyState
        icon={Building2}
        title="No companies available"
        description="Create a company on the Super Admin Dashboard before configuring per-company module entitlements."
      />
    )
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Module Management"
        description="Super Admin governance for the 15-module ERP catalog, per-company enablement, and granular feature flags."
        breadcrumbs={[
          { label: "Administration", href: "/settings" },
          { label: "Module Management" },
        ]}
        badge={
          <Badge variant="outline" className="gap-1 border-primary/40 text-primary">
            <ShieldCheck className="h-3 w-3" />
            Super Admin Only
          </Badge>
        }
        actions={
          <div className="w-64">
            <SelectInput
              aria-label="Select target company"
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              options={companies.map((c) => ({
                label: `${c.name} (${c.code})`,
                value: c.id,
              }))}
            />
          </div>
        }
      />

      {/* Company Scope & KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Target Entity
            </CardTitle>
            <Building2 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-bold truncate">
              {selectedCompany.name}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Code: {selectedCompany.code} • {selectedCompany.currency}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Module Library
            </CardTitle>
            <Blocks className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{modules.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Registered catalog modules
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Enabled Modules
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{enabledCount}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Authorized for {selectedCompany.code}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Disabled Modules
            </CardTitle>
            <XCircle className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{disabledCount}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Blocked on direct route access
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Note distinguishing release metadata from live backend modules */}
      <div className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground flex items-center gap-2">
        <Layers className="h-4 w-4 shrink-0 text-primary" />
        <span>
          <strong>UI Governance Mode:</strong> Enabling a module authorizes UI navigation and route access for{" "}
          <strong className="text-foreground">{selectedCompany.name}</strong>. Catalog release badges reflect planning metadata, not completed business backends.
        </span>
      </div>

      {/* Module Library Table */}
      <DataTable
        data={filteredRows}
        columns={columns}
        getRowId={(r) => r.id}
        searchable
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search module name or key..."
        toolbarFilters={
          <FilterDropdown
            label="Status"
            options={[
              { label: "Enabled", value: "enabled", count: enabledCount },
              { label: "Disabled", value: "disabled", count: disabledCount },
            ]}
            selectedValues={statusFilter}
            onSelectionChange={setStatusFilter}
          />
        }
        paginated
        pageSize={8}
        pageSizeOptions={[8, 15]}
        emptyTitle="No matching modules"
        emptyDescription="Clear search or status filters to see all modules."
        emptyActionLabel="Reset filters"
        onEmptyAction={() => {
          setSearchQuery("")
          setStatusFilter([])
        }}
      />

      {/* Module Audit Trail */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <CardTitle className="text-base font-semibold">
              Module Change Audit Log ({selectedCompany.code})
            </CardTitle>
          </div>
          <CardDescription>
            Tracks module enable/disable, feature toggles, and feature request events.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {companyAuditLogs.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">
              No module changes logged yet for {selectedCompany.name}.
            </p>
          ) : (
            <ul className="divide-y divide-border/60 text-xs">
              {companyAuditLogs.slice(0, 6).map((log) => (
                <li
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2.5"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="text-[10px] font-mono">
                        {log.action}
                      </Badge>
                      <span className="font-medium text-foreground">
                        {log.summary}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Actor: {log.actorName}
                    </p>
                  </div>
                  <span className="text-[11px] text-muted-foreground font-mono shrink-0">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Feature-Level Controls Dialog */}
      <DetailsDialog
        open={Boolean(featureModalModule)}
        onOpenChange={(open) => {
          if (!open) setFeatureModalModule(null)
        }}
        title={
          featureModalModule
            ? `${featureModalModule.name} — Feature Controls`
            : ""
        }
        subtitle={`Company: ${selectedCompany.name} (${selectedCompany.code})`}
        badge={
          featureModalModule && (
            <StatusBadge
              status={
                isModuleEnabled(selectedCompany.id, featureModalModule.moduleKey)
                  ? "active"
                  : "inactive"
              }
              label={
                isModuleEnabled(selectedCompany.id, featureModalModule.moduleKey)
                  ? "Module Enabled"
                  : "Module Disabled"
              }
            />
          )
        }
      >
        {featureModalModule && (
          <div className="space-y-4">
            {!isModuleEnabled(
              selectedCompany.id,
              featureModalModule.moduleKey
            ) && (
              <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
                Enable the parent module first to activate individual features for{" "}
                {selectedCompany.code}.
              </div>
            )}

            {featureModalModule.subModules.map((sub) => (
              <div
                key={sub.id}
                className="rounded-lg border border-border bg-muted/20 p-4 space-y-3"
              >
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                    {sub.name}
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    {sub.description}
                  </p>
                </div>

                <div className="space-y-2.5 border-t border-border/60 pt-3">
                  {sub.features.map((feat) => {
                    const parentEnabled = isModuleEnabled(
                      selectedCompany.id,
                      featureModalModule.moduleKey
                    )
                    const checked = isFeatureEnabled(
                      selectedCompany.id,
                      featureModalModule.moduleKey,
                      feat.featureKey
                    )

                    return (
                      <CheckboxInput
                        key={feat.id}
                        label={`${feat.name} (${feat.featureKey})`}
                        description={feat.description}
                        checked={checked}
                        disabled={!parentEnabled}
                        onCheckedChange={(next) =>
                          handleToggleFeature(
                            featureModalModule,
                            feat.id,
                            feat.name,
                            next
                          )
                        }
                      />
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </DetailsDialog>
    </div>
  )
}
