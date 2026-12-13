import * as React from "react"
import {
  ArrowRight,
  Building2,
  Eye,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  Users,
} from "lucide-react"
import { SearchBar, TableSkeleton } from "@/components/common"
import { SelectInput } from "@/components/forms"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { BUSINESS_TYPE_OPTIONS } from "@/services/super-admin"
import type { RealCompanyRecord } from "@/types/super-admin"

export interface CompaniesDirectorySectionProps {
  companies: RealCompanyRecord[]
  isLoading: boolean
  globalSearch?: string
  togglingId: string | null
  onAddCompany: () => void
  onViewCompany: (company: RealCompanyRecord) => void
  onEditCompany: (company: RealCompanyRecord) => void
  onToggleStatus: (company: RealCompanyRecord) => void
  onOpenDashboard: (company: RealCompanyRecord) => void
}

export const CompaniesDirectorySection: React.FC<
  CompaniesDirectorySectionProps
> = ({
  companies,
  isLoading,
  globalSearch = "",
  togglingId,
  onAddCompany,
  onViewCompany,
  onEditCompany,
  onToggleStatus,
  onOpenDashboard,
}) => {
  const [search, setSearch] = React.useState("")
  const [businessTypeFilter, setBusinessTypeFilter] = React.useState("all")
  const [statusFilter, setStatusFilter] = React.useState("all")
  const [viewMode, setViewMode] = React.useState<"grid" | "list">("grid")

  const effectiveSearch = (search || globalSearch).trim().toLowerCase()

  const filteredCompanies = React.useMemo(() => {
    return companies.filter((company) => {
      if (
        businessTypeFilter !== "all" &&
        (company.business_type ?? "Other") !== businessTypeFilter
      ) {
        return false
      }
      if (statusFilter === "active" && company.status !== "active") {
        return false
      }
      if (statusFilter === "inactive" && company.status === "active") {
        return false
      }
      if (!effectiveSearch) return true
      const hay = [
        company.name,
        company.company_code ?? company.slug,
        company.business_type ?? "",
        company.email ?? "",
      ]
        .join(" ")
        .toLowerCase()
      return hay.includes(effectiveSearch)
    })
  }, [businessTypeFilter, companies, effectiveSearch, statusFilter])

  return (
    <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
      <CardHeader className="space-y-4 border-b border-slate-100 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold text-slate-900">
              Your Companies
            </CardTitle>
            <p className="mt-0.5 text-xs text-slate-500">
              {companies.length} organization(s) registered in Supabase
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
                aria-label="Grid view"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === "list"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-500 hover:text-slate-900"
                }`}
                aria-label="List view"
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={onAddCompany}
              className="gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Company
            </Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <SearchBar
              value={search}
              onValueChange={setSearch}
              placeholder="Search companies by name, code, or email..."
              containerClassName="w-full"
            />
          </div>
          <SelectInput
            value={businessTypeFilter}
            onChange={(e) => setBusinessTypeFilter(e.target.value)}
            options={[
              { value: "all", label: "All Business Types" },
              ...BUSINESS_TYPE_OPTIONS.map((t) => ({ value: t, label: t })),
            ]}
            aria-label="Filter by business type"
          />
          <SelectInput
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: "all", label: "All Statuses" },
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
            aria-label="Filter by status"
          />
        </div>
      </CardHeader>

      <CardContent className="pt-5">
        {isLoading ? (
          <TableSkeleton rows={4} />
        ) : companies.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <Building2 className="h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              No companies created yet.
            </h3>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              Create your first company to start building your business workspace.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={onAddCompany}
              className="mt-4 gap-1.5 bg-blue-600 text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Create Your First Company
            </Button>
          </div>
        ) : filteredCompanies.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
            No companies match your active search or filters.
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCompanies.map((company) => {
              const isActive = company.status === "active"
              const code =
                company.company_code?.trim() || company.slug.toUpperCase()
              const initials = company.name
                .split(/\s+/)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase() ?? "")
                .join("")

              return (
                <div
                  key={company.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-2xs transition-all hover:border-blue-200 hover:shadow-sm"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        {company.logo_url ? (
                          <img
                            src={company.logo_url}
                            alt={`${company.name} logo`}
                            className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
                            {initials || "CO"}
                          </div>
                        )}
                        <div className="min-w-0">
                          <h4 className="truncate text-sm font-semibold text-slate-900">
                            {company.name}
                          </h4>
                          <p className="truncate font-mono text-[11px] text-slate-500">
                            {code}
                          </p>
                        </div>
                      </div>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0 text-slate-500"
                            aria-label={`More actions for ${company.name}`}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem
                            onClick={() => onViewCompany(company)}
                            className="cursor-pointer text-xs"
                          >
                            <Eye className="mr-2 h-3.5 w-3.5" />
                            View Company
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => onEditCompany(company)}
                            className="cursor-pointer text-xs"
                          >
                            <Pencil className="mr-2 h-3.5 w-3.5" />
                            Edit Company
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            disabled={togglingId === company.id}
                            onClick={() => onToggleStatus(company)}
                            className="cursor-pointer text-xs"
                          >
                            <Power className="mr-2 h-3.5 w-3.5" />
                            {isActive ? "Deactivate" : "Activate"}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-[11px]">
                        {company.business_type || "Other"}
                      </Badge>
                      <Badge
                        variant={isActive ? "success" : "secondary"}
                        className="text-[11px]"
                      >
                        {isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 text-slate-400" />
                        {company.employeeCount ?? 0} employees
                      </span>
                      <span className="font-mono text-[11px]">
                        {company.created_at.slice(0, 10)}
                      </span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onOpenDashboard(company)}
                    className="mt-4 w-full justify-between border-slate-200 text-xs font-medium text-slate-800 hover:border-blue-600 hover:bg-blue-600 hover:text-white"
                  >
                    <span>Open Dashboard</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Company</th>
                  <th className="py-2.5 pr-4 font-medium">Code</th>
                  <th className="py-2.5 pr-4 font-medium">Business Type</th>
                  <th className="py-2.5 pr-4 font-medium">Employees</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 pr-4 font-medium">Created</th>
                  <th className="py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCompanies.map((company) => {
                  const isActive = company.status === "active"
                  const code =
                    company.company_code?.trim() || company.slug.toUpperCase()
                  return (
                    <tr key={company.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          {company.logo_url ? (
                            <img
                              src={company.logo_url}
                              alt={`${company.name} logo`}
                              className="h-7 w-7 rounded border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-7 w-7 items-center justify-center rounded bg-slate-900 text-[10px] font-bold text-white">
                              {company.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <span className="font-semibold text-slate-900">
                            {company.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px] text-slate-600">
                        {code}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="outline">
                          {company.business_type || "Other"}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        {company.employeeCount ?? 0}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={isActive ? "success" : "secondary"}>
                          {isActive ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px] text-slate-500">
                        {company.created_at.slice(0, 10)}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onOpenDashboard(company)}
                            className="h-7 px-2.5 text-xs"
                          >
                            Open Dashboard
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => onViewCompany(company)}
                              >
                                View Company
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => onEditCompany(company)}
                              >
                                Edit Company
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                disabled={togglingId === company.id}
                                onClick={() => onToggleStatus(company)}
                              >
                                {isActive ? "Deactivate" : "Activate"}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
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
  )
}
