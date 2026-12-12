import * as React from "react"
import { Link, useNavigate, useOutletContext } from "react-router-dom"
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  DollarSign,
  Edit,
  Eye,
  FolderKanban,
  Plus,
  UserCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DataTable,
  type DataTableAction,
  type DataTableColumn,
} from "@/components/data-table"
import { FilterDropdown, PageHeading, StatusBadge } from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import type {
  ProjectPriority,
  ProjectRecord,
  ProjectStatus,
} from "@/types/delivery"
import { ProjectFormDialog } from "./ProjectFormDialog"

const PROJECT_STATUSES: ProjectStatus[] = [
  "Draft",
  "Planned",
  "Active",
  "On Hold",
  "Completed",
  "Cancelled",
]

const PROJECT_PRIORITIES: ProjectPriority[] = [
  "Low",
  "Medium",
  "High",
  "Critical",
]

function mapProjectStatusTone(status: ProjectStatus) {
  switch (status) {
    case "Active":
      return "active"
    case "Completed":
      return "approved"
    case "Planned":
      return "onboarding"
    case "On Hold":
      return "pending"
    case "Cancelled":
      return "rejected"
    default:
      return "draft"
  }
}

export const ProjectsListPage: React.FC = () => {
  const navigate = useNavigate()
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff, leads } = useCrm()
  const { clients, projects, projectServices } = useDelivery()

  const [searchQuery, setSearchQuery] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState<string[]>([])
  const [priorityFilter, setPriorityFilter] = React.useState<string[]>([])
  const [clientFilter, setClientFilter] = React.useState<string[]>([])

  const [isFormOpen, setIsFormOpen] = React.useState(false)
  const [editingProject, setEditingProject] =
    React.useState<ProjectRecord | null>(null)

  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )
  const companyClients = React.useMemo(
    () => clients.filter((c) => c.companyId === activeCompany.id),
    [clients, activeCompany.id]
  )

  const filteredProjects = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return companyProjects.filter((p) => {
      const cliName =
        companyClients.find((c) => c.id === p.clientId)?.clientName ?? ""
      const matchesSearch =
        !q ||
        p.projectName.toLowerCase().includes(q) ||
        p.projectCode.toLowerCase().includes(q) ||
        cliName.toLowerCase().includes(q)
      const matchesStatus =
        statusFilter.length === 0 || statusFilter.includes(p.status)
      const matchesPriority =
        priorityFilter.length === 0 || priorityFilter.includes(p.priority)
      const matchesClient =
        clientFilter.length === 0 || clientFilter.includes(p.clientId)
      return matchesSearch && matchesStatus && matchesPriority && matchesClient
    })
  }, [
    companyProjects,
    companyClients,
    searchQuery,
    statusFilter,
    priorityFilter,
    clientFilter,
  ])

  const activeProjectsCount = companyProjects.filter(
    (p) => p.status === "Active"
  ).length
  const completedProjectsCount = companyProjects.filter(
    (p) => p.status === "Completed"
  ).length
  const totalBudget = companyProjects.reduce((sum, p) => sum + p.budget, 0)
  const assignedServicesCount = projectServices.filter(
    (ps) => ps.companyId === activeCompany.id
  ).length

  const wonLeadsCount = leads.filter(
    (l) =>
      l.companyId === activeCompany.id &&
      (l.status === "Won" || l.status === "Converted")
  ).length

  const workflowMilestones = [
    { label: "Client Won", count: wonLeadsCount },
    { label: "Client Created", count: companyClients.length },
    { label: "Project Created", count: companyProjects.length },
    { label: "Services Added", count: assignedServicesCount },
    {
      label: "PM Assigned",
      count: companyProjects.filter((p) => Boolean(p.managerId)).length,
    },
    { label: "Project Active", count: activeProjectsCount },
    { label: "Completed", count: completedProjectsCount },
  ]

  const columns: DataTableColumn<ProjectRecord>[] = [
    {
      id: "projectCode",
      header: "Project",
      accessorKey: "projectCode",
      sortable: true,
      cell: (row) => (
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="font-mono text-[10px]">
              {row.projectCode}
            </Badge>
            <button
              type="button"
              onClick={() => navigate(`/projects/${row.id}`)}
              className="text-left font-semibold text-foreground hover:text-primary hover:underline"
            >
              {row.projectName}
            </button>
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            {row.startDate || "No start"} → {row.endDate || "Open end"}
          </div>
        </div>
      ),
    },
    {
      id: "clientId",
      header: "Client",
      accessorFn: (row) =>
        companyClients.find((c) => c.id === row.clientId)?.clientName ?? "",
      sortable: true,
      cell: (row) => {
        const cli = companyClients.find((c) => c.id === row.clientId)
        return cli ? (
          <Link
            to={`/clients/${cli.id}`}
            className="text-xs font-medium text-primary hover:underline"
          >
            {cli.clientName}
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">Unknown</span>
        )
      },
    },
    {
      id: "managerId",
      header: "Project Manager",
      accessorFn: (row) =>
        staff.find((m) => m.id === row.managerId)?.name ?? "Unassigned",
      sortable: true,
      cell: (row) => {
        const pm = staff.find((m) => m.id === row.managerId)
        return (
          <span className="text-xs text-foreground">
            {pm ? pm.name : "Unassigned"}
          </span>
        )
      },
    },
    {
      id: "budget",
      header: "Services & Budget",
      accessorKey: "budget",
      sortable: true,
      cell: (row) => {
        const srvItems = projectServices.filter((ps) => ps.projectId === row.id)
        return (
          <div className="text-xs">
            <span className="font-semibold text-foreground">
              ${row.budget.toLocaleString()}
            </span>
            <span className="text-muted-foreground">
              {" "}
              • {srvItems.length} services
            </span>
          </div>
        )
      },
    },
    {
      id: "priority",
      header: "Priority",
      accessorKey: "priority",
      sortable: true,
      cell: (row) => (
        <Badge
          variant={
            row.priority === "Critical" || row.priority === "High"
              ? "warning"
              : "secondary"
          }
          className="text-[11px]"
        >
          {row.priority}
        </Badge>
      ),
    },
    {
      id: "status",
      header: "Status",
      accessorKey: "status",
      sortable: true,
      cell: (row) => (
        <StatusBadge
          status={mapProjectStatusTone(row.status)}
          label={row.status}
        />
      ),
    },
  ]

  const actions: DataTableAction<ProjectRecord>[] = [
    {
      label: "Open Project Details",
      icon: Eye,
      onClick: (row) => navigate(`/projects/${row.id}`),
    },
    {
      label: "Edit Project",
      icon: Edit,
      onClick: (row) => {
        setEditingProject(row)
        setIsFormOpen(true)
      },
    },
  ]

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Project Management"
        description={`Client-linked project portfolio, controlled status transitions, manager assignments, and service scopes for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Projects" },
        ]}
        actions={
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              setEditingProject(null)
              setIsFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Create Project</span>
          </Button>
        }
      />

      {/* Portfolio KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Projects
            </CardTitle>
            <FolderKanban className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyProjects.length}</div>
            <p className="text-[11px] text-muted-foreground">
              {completedProjectsCount} completed
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Active Delivery
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeProjectsCount}</div>
            <p className="text-[11px] text-muted-foreground">
              Controlled status flow
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Attached Services
            </CardTitle>
            <Briefcase className="h-4 w-4 text-violet-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{assignedServicesCount}</div>
            <p className="text-[11px] text-muted-foreground">
              Agreed pricing preserved
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Portfolio Budget
            </CardTitle>
            <DollarSign className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${totalBudget.toLocaleString()}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Scoped to {activeCompany.code}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Delivery Lifecycle Foundation Strip */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <UserCheck className="h-3.5 w-3.5 text-primary" />
            <span>End-to-End Delivery Workflow</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {workflowMilestones.map((step, idx) => (
              <React.Fragment key={step.label}>
                <div className="flex shrink-0 items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-1.5 text-xs">
                  <span className="font-medium text-foreground">
                    {step.label}
                  </span>
                  <Badge variant="secondary" className="text-[10px]">
                    {step.count}
                  </Badge>
                </div>
                {idx < workflowMilestones.length - 1 && (
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                )}
              </React.Fragment>
            ))}
          </div>
        </CardContent>
      </Card>

      <DataTable
        data={filteredProjects}
        columns={columns}
        actions={actions}
        getRowId={(r) => r.id}
        searchable
        searchPlaceholder="Search by project name, code, or client..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        emptyTitle="No projects found"
        emptyDescription="Create a project for an existing company client."
        toolbarFilters={
          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              label="Status"
              options={PROJECT_STATUSES.map((s) => ({ label: s, value: s }))}
              selectedValues={statusFilter}
              onSelectionChange={setStatusFilter}
            />
            <FilterDropdown
              label="Priority"
              options={PROJECT_PRIORITIES.map((p) => ({ label: p, value: p }))}
              selectedValues={priorityFilter}
              onSelectionChange={setPriorityFilter}
            />
            {companyClients.length > 0 && (
              <FilterDropdown
                label="Client"
                options={companyClients.map((c) => ({
                  label: c.clientName,
                  value: c.id,
                }))}
                selectedValues={clientFilter}
                onSelectionChange={setClientFilter}
              />
            )}
          </div>
        }
      />

      <ProjectFormDialog
        open={isFormOpen}
        onOpenChange={(open) => {
          setIsFormOpen(open)
          if (!open) setEditingProject(null)
        }}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        companyCode={activeCompany.code}
        editingProject={editingProject}
      />
    </div>
  )
}
