import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  CheckCircle2,
  DollarSign,
  Edit,
  Layers,
  Plus,
  Power,
  Repeat,
  Sliders,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DataTable,
  type DataTableAction,
  type DataTableColumn,
} from "@/components/data-table"
import {
  FilterDropdown,
  PageHeading,
  StatusBadge,
} from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useDelivery } from "@/hooks/use-delivery"
import { useToast } from "@/hooks/use-toast"
import type { PricingType, ServiceRecord } from "@/types/delivery"
import { ServiceFormDialog } from "./ServiceFormDialog"

const PRICING_FILTER_OPTIONS: { label: string; value: PricingType }[] = [
  { label: "Monthly", value: "Monthly" },
  { label: "One-Time", value: "One-Time" },
  { label: "Custom", value: "Custom" },
]

export const ServiceLibraryPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { services, projectServices, toggleServiceActive } = useDelivery()
  const { success } = useToast()

  const [searchQuery, setSearchQuery] = React.useState("")
  const [pricingFilter, setPricingFilter] = React.useState<string[]>([])
  const [statusFilter, setStatusFilter] = React.useState<string[]>([])
  const [isFormOpen, setIsFormOpen] = React.useState(false)
  const [editingService, setEditingService] =
    React.useState<ServiceRecord | null>(null)

  const companyServices = React.useMemo(
    () => services.filter((s) => s.companyId === activeCompany.id),
    [services, activeCompany.id]
  )

  const filteredServices = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return companyServices.filter((s) => {
      const matchesSearch =
        !q ||
        s.serviceName.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      const matchesPricing =
        pricingFilter.length === 0 || pricingFilter.includes(s.pricingType)
      const activeKey = s.isActive ? "active" : "inactive"
      const matchesStatus =
        statusFilter.length === 0 || statusFilter.includes(activeKey)
      return matchesSearch && matchesPricing && matchesStatus
    })
  }, [companyServices, searchQuery, pricingFilter, statusFilter])

  const monthlyCount = companyServices.filter(
    (s) => s.pricingType === "Monthly"
  ).length
  const oneTimeCount = companyServices.filter(
    (s) => s.pricingType === "One-Time"
  ).length
  const customCount = companyServices.filter(
    (s) => s.pricingType === "Custom"
  ).length
  const activeCount = companyServices.filter((s) => s.isActive).length

  const columns: DataTableColumn<ServiceRecord>[] = [
    {
      id: "serviceName",
      header: "Service Offering",
      accessorKey: "serviceName",
      sortable: true,
      cell: (row) => (
        <div>
          <div className="font-semibold text-foreground">{row.serviceName}</div>
          <div className="text-[11px] text-muted-foreground line-clamp-1">
            {row.description || "No description"}
          </div>
        </div>
      ),
    },
    {
      id: "pricingType",
      header: "Pricing Configuration",
      accessorKey: "pricingType",
      sortable: true,
      cell: (row) => (
        <Badge
          variant={
            row.pricingType === "Monthly"
              ? "info"
              : row.pricingType === "One-Time"
                ? "secondary"
                : "outline"
          }
          className="text-[11px]"
        >
          {row.pricingType}
        </Badge>
      ),
    },
    {
      id: "defaultPrice",
      header: "Default Price",
      accessorKey: "defaultPrice",
      sortable: true,
      cell: (row) => (
        <div className="text-xs font-semibold text-foreground">
          {row.pricingType === "Custom" && row.defaultPrice === 0
            ? "Custom Quote"
            : `$${row.defaultPrice.toLocaleString()}${row.pricingType === "Monthly" ? " / mo" : ""}`}
        </div>
      ),
    },
    {
      id: "usageCount",
      header: "Active Contracts",
      accessorFn: (row) =>
        projectServices.filter(
          (ps) => ps.companyId === activeCompany.id && ps.serviceId === row.id
        ).length,
      sortable: true,
      cell: (row) => {
        const count = projectServices.filter(
          (ps) => ps.companyId === activeCompany.id && ps.serviceId === row.id
        ).length
        return (
          <span className="text-xs text-muted-foreground">
            {count} project line{count === 1 ? "" : "s"}
          </span>
        )
      },
    },
    {
      id: "isActive",
      header: "Catalog Status",
      accessorFn: (row) => (row.isActive ? "Active" : "Inactive"),
      sortable: true,
      cell: (row) => (
        <StatusBadge
          status={row.isActive ? "active" : "inactive"}
          label={row.isActive ? "Active" : "Paused"}
        />
      ),
    },
  ]

  const actions: DataTableAction<ServiceRecord>[] = [
    {
      label: "Edit Service & Pricing",
      icon: Edit,
      onClick: (row) => {
        setEditingService(row)
        setIsFormOpen(true)
      },
    },
    {
      label: "Toggle Active / Paused",
      icon: Power,
      onClick: (row) => {
        toggleServiceActive(activeCompany.id, row.id)
        success(
          row.isActive ? "Service Paused" : "Service Activated",
          `${row.serviceName} catalog availability updated.`
        )
      },
    },
  ]

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Service Library & Pricing Configuration"
        description={`Editable company service catalog for ${activeCompany.name}. Updating catalog defaults never overwrites agreed project prices.`}
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Services" },
        ]}
        actions={
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              setEditingService(null)
              setIsFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Add Service</span>
          </Button>
        }
      />

      {/* Pricing Configuration Breakdown */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Catalog Offerings
            </CardTitle>
            <Layers className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyServices.length}</div>
            <p className="text-[11px] text-muted-foreground">
              {activeCount} active in {activeCompany.code}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Monthly Recurring
            </CardTitle>
            <Repeat className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{monthlyCount}</div>
            <p className="text-[11px] text-muted-foreground">
              Retainer billable services
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              One-Time Packages
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{oneTimeCount}</div>
            <p className="text-[11px] text-muted-foreground">
              Fixed deliverable setups
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Custom Pricing
            </CardTitle>
            <Sliders className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{customCount}</div>
            <p className="text-[11px] text-muted-foreground">
              Scoped per client agreement
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Agreed Price Preservation Banner */}
      <Card className="border-border bg-muted/20">
        <CardContent className="flex items-center gap-3 p-4 text-xs">
          <DollarSign className="h-4 w-4 text-primary shrink-0" />
          <p className="text-muted-foreground">
            <strong className="text-foreground">Price Snapshot Rule:</strong>{" "}
            Every row added to <code>project_services</code> stores an
            independent <code>agreed_price</code> snapshot, protecting live
            client retainers from future catalog rate changes.
          </p>
        </CardContent>
      </Card>

      <DataTable
        data={filteredServices}
        columns={columns}
        actions={actions}
        getRowId={(r) => r.id}
        searchable
        searchPlaceholder="Search company services..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        emptyTitle="No services found"
        emptyDescription="Add a service offering to build your company catalog."
        toolbarFilters={
          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              label="Pricing Type"
              options={PRICING_FILTER_OPTIONS}
              selectedValues={pricingFilter}
              onSelectionChange={setPricingFilter}
            />
            <FilterDropdown
              label="Status"
              options={[
                { label: "Active", value: "active" },
                { label: "Paused", value: "inactive" },
              ]}
              selectedValues={statusFilter}
              onSelectionChange={setStatusFilter}
            />
          </div>
        }
      />

      <ServiceFormDialog
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open)
          if (!open) setEditingService(null)
        }}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        editingService={editingService}
      />
    </div>
  )
}
