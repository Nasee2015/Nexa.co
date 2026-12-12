import * as React from "react"
import { useNavigate, useOutletContext } from "react-router-dom"
import {
  Briefcase,
  Building2,
  Edit,
  Eye,
  FolderKanban,
  FolderPlus,
  Plus,
  Sparkles,
  Users,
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
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import type { ClientRecord, ClientStatus } from "@/types/delivery"
import { ClientFormDialog } from "./ClientFormDialog"
import { ProjectFormDialog } from "../projects/ProjectFormDialog"

const CLIENT_STATUS_OPTIONS: { label: string; value: ClientStatus }[] = [
  { label: "Onboarding", value: "Onboarding" },
  { label: "Active", value: "Active" },
  { label: "On Hold", value: "On Hold" },
  { label: "Inactive", value: "Inactive" },
  { label: "Archived", value: "Archived" },
]

function mapClientStatusTone(status: ClientStatus) {
  switch (status) {
    case "Active":
      return "active"
    case "Onboarding":
      return "onboarding"
    case "On Hold":
      return "pending"
    case "Inactive":
      return "inactive"
    default:
      return "draft"
  }
}

export const ClientsListPage: React.FC = () => {
  const navigate = useNavigate()
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { leads, staff } = useCrm()
  const { clients, projects, projectServices } = useDelivery()

  const [searchQuery, setSearchQuery] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState<string[]>([])
  const [categoryFilter, setCategoryFilter] = React.useState<string[]>([])

  const [isClientFormOpen, setIsClientFormOpen] = React.useState(false)
  const [editingClient, setEditingClient] = React.useState<ClientRecord | null>(
    null
  )
  const [presetLeadId, setPresetLeadId] = React.useState<string | null>(null)
  const [projectClientTarget, setProjectClientTarget] =
    React.useState<ClientRecord | null>(null)

  const companyClients = React.useMemo(
    () => clients.filter((c) => c.companyId === activeCompany.id),
    [clients, activeCompany.id]
  )

  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )

  const companyProjectIds = React.useMemo(
    () => new Set(companyProjects.map((p) => p.id)),
    [companyProjects]
  )

  // Identify Won CRM leads in this company that do not yet have a Client record
  const unconvertedWonLeads = React.useMemo(() => {
    const convertedLeadIds = new Set(
      companyClients
        .map((c) => c.convertedFromLeadId)
        .filter((id): id is string => Boolean(id))
    )
    return leads.filter(
      (l) =>
        l.companyId === activeCompany.id &&
        l.status === "Won" &&
        !convertedLeadIds.has(l.id)
    )
  }, [leads, companyClients, activeCompany.id])

  const categories = React.useMemo(
    () =>
      Array.from(
        new Set(
          companyClients
            .map((c) => c.businessCategory)
            .filter((cat) => Boolean(cat && cat.trim()))
        )
      ),
    [companyClients]
  )

  const filteredClients = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return companyClients.filter((c) => {
      const matchesSearch =
        !q ||
        c.clientName.toLowerCase().includes(q) ||
        c.contactPerson.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.businessCategory.toLowerCase().includes(q)
      const matchesStatus =
        statusFilter.length === 0 || statusFilter.includes(c.status)
      const matchesCat =
        categoryFilter.length === 0 ||
        categoryFilter.includes(c.businessCategory)
      return matchesSearch && matchesStatus && matchesCat
    })
  }, [companyClients, searchQuery, statusFilter, categoryFilter])

  const activeCount = companyClients.filter((c) => c.status === "Active").length
  const totalServicesAssigned = projectServices.filter(
    (ps) =>
      ps.companyId === activeCompany.id && companyProjectIds.has(ps.projectId)
  ).length

  const columns: DataTableColumn<ClientRecord>[] = [
    {
      id: "clientName",
      header: "Client Account",
      accessorKey: "clientName",
      sortable: true,
      cell: (row) => (
        <div>
          <button
            type="button"
            onClick={() => navigate(`/clients/${row.id}`)}
            className="text-left font-semibold text-foreground hover:text-primary hover:underline"
          >
            {row.clientName}
          </button>
          <div className="text-[11px] text-muted-foreground">
            {row.contactPerson || "No primary contact"} •{" "}
            {row.email || row.phone || "No contact info"}
          </div>
        </div>
      ),
    },
    {
      id: "businessCategory",
      header: "Category",
      accessorKey: "businessCategory",
      sortable: true,
      cell: (row) => (
        <Badge variant="outline" className="text-[11px]">
          {row.businessCategory || "General"}
        </Badge>
      ),
    },
    {
      id: "assignedManagerId",
      header: "Account Manager",
      accessorFn: (row) =>
        staff.find((m) => m.id === row.assignedManagerId)?.name ?? "Unassigned",
      sortable: true,
      cell: (row) => {
        const mgr = staff.find((m) => m.id === row.assignedManagerId)
        return (
          <span className="text-xs text-foreground">
            {mgr ? mgr.name : "Unassigned"}
          </span>
        )
      },
    },
    {
      id: "projectsCount",
      header: "Projects & Services",
      accessorFn: (row) =>
        companyProjects.filter((p) => p.clientId === row.id).length,
      sortable: true,
      cell: (row) => {
        const clientProjects = companyProjects.filter(
          (p) => p.clientId === row.id
        )
        const clientProjIds = new Set(clientProjects.map((p) => p.id))
        const clientServicesCount = projectServices.filter((ps) =>
          clientProjIds.has(ps.projectId)
        ).length
        return (
          <div className="text-xs">
            <span className="font-medium text-foreground">
              {clientProjects.length} projects
            </span>
            <span className="text-muted-foreground">
              {" "}
              • {clientServicesCount} services
            </span>
          </div>
        )
      },
    },
    {
      id: "status",
      header: "Status",
      accessorKey: "status",
      sortable: true,
      cell: (row) => (
        <StatusBadge status={mapClientStatusTone(row.status)} label={row.status} />
      ),
    },
  ]

  const actions: DataTableAction<ClientRecord>[] = [
    {
      label: "View Client Details",
      icon: Eye,
      onClick: (row) => navigate(`/clients/${row.id}`),
    },
    {
      label: "Create Project",
      icon: FolderPlus,
      onClick: (row) => setProjectClientTarget(row),
    },
    {
      label: "Edit Client",
      icon: Edit,
      onClick: (row) => {
        setPresetLeadId(null)
        setEditingClient(row)
        setIsClientFormOpen(true)
      },
    },
  ]

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Client Management"
        description={`Company-isolated customer directory, account managers, projects, and subscribed services for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Clients" },
        ]}
        actions={
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              setPresetLeadId(null)
              setEditingClient(null)
              setIsClientFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Add Client</span>
          </Button>
        }
      />

      {/* Metrics Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Clients
            </CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyClients.length}</div>
            <p className="text-[11px] text-muted-foreground">
              Isolated to {activeCompany.code}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Active Accounts
            </CardTitle>
            <Building2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeCount}</div>
            <p className="text-[11px] text-muted-foreground">
              In active delivery / SLA
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Linked Projects
            </CardTitle>
            <FolderKanban className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyProjects.length}</div>
            <p className="text-[11px] text-muted-foreground">
              Multi-project capable
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Assigned Services
            </CardTitle>
            <Briefcase className="h-4 w-4 text-violet-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalServicesAssigned}</div>
            <p className="text-[11px] text-muted-foreground">
              Across client engagements
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Won CRM Leads awaiting Client creation */}
      {unconvertedWonLeads.length > 0 && (
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Sparkles className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold text-foreground">
                  {unconvertedWonLeads.length} Won CRM Lead
                  {unconvertedWonLeads.length > 1 ? "s" : ""} Ready for Client
                  Onboarding
                </p>
                <p className="text-muted-foreground">
                  Create client accounts directly from won leads without
                  duplicating existing records:{" "}
                  {unconvertedWonLeads.map((l) => l.leadName).join(", ")}.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setEditingClient(null)
                setPresetLeadId(unconvertedWonLeads[0].id)
                setIsClientFormOpen(true)
              }}
            >
              Onboard {unconvertedWonLeads[0].leadName}
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Client Table */}
      <DataTable
        data={filteredClients}
        columns={columns}
        actions={actions}
        getRowId={(r) => r.id}
        searchable
        searchPlaceholder="Search clients by name, contact, email, or category..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        emptyTitle="No clients found"
        emptyDescription="Add a new client account or onboard a won CRM lead."
        toolbarFilters={
          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              label="Status"
              options={CLIENT_STATUS_OPTIONS}
              selectedValues={statusFilter}
              onSelectionChange={setStatusFilter}
            />
            {categories.length > 0 && (
              <FilterDropdown
                label="Category"
                options={categories.map((cat) => ({ label: cat, value: cat }))}
                selectedValues={categoryFilter}
                onSelectionChange={setCategoryFilter}
              />
            )}
          </div>
        }
      />

      <ClientFormDialog
        open={isClientFormOpen}
        onOpenChange={(open) => {
          setIsClientFormOpen(open)
          if (!open) {
            setEditingClient(null)
            setPresetLeadId(null)
          }
        }}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        editingClient={editingClient}
        presetFromLeadId={presetLeadId}
      />

      <ProjectFormDialog
        open={Boolean(projectClientTarget)}
        onOpenChange={(open) => {
          if (!open) setProjectClientTarget(null)
        }}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        companyCode={activeCompany.code}
        presetClientId={projectClientTarget?.id}
      />
    </div>
  )
}
