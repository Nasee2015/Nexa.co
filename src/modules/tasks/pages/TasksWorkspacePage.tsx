import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Edit,
  Eye,
  ListTodo,
  Plus,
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
import { useAuth } from "@/hooks/use-auth"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { useTasks } from "@/hooks/use-tasks"
import { isTaskOverdue } from "@/services/tasks"
import type { TaskPriority, TaskRecord, TaskStatus } from "@/types/tasks"
import { TaskDetailsDialog } from "../components/TaskDetailsDialog"
import { TaskFormDialog } from "../components/TaskFormDialog"
import { TaskSubNav } from "../components/TaskSubNav"

const TASK_STATUSES: TaskStatus[] = [
  "Pending",
  "In Progress",
  "Submitted",
  "Revision Required",
  "Completed",
  "Cancelled",
]

const TASK_PRIORITIES: TaskPriority[] = ["Low", "Medium", "High", "Urgent"]

function mapTaskStatusTone(status: TaskStatus) {
  switch (status) {
    case "Completed":
      return "approved"
    case "In Progress":
      return "active"
    case "Submitted":
      return "onboarding"
    case "Revision Required":
      return "pending"
    case "Cancelled":
      return "rejected"
    default:
      return "draft"
  }
}

export const TasksWorkspacePage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const { staff } = useCrm()
  const { projects } = useDelivery()
  const { tasks, assignments, approvals } = useTasks()

  const [searchQuery, setSearchQuery] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState<string[]>([])
  const [priorityFilter, setPriorityFilter] = React.useState<string[]>([])
  const [projectFilter, setProjectFilter] = React.useState<string[]>([])

  const [isFormOpen, setIsFormOpen] = React.useState(false)
  const [editingTask, setEditingTask] = React.useState<TaskRecord | null>(null)
  const [detailsTaskId, setDetailsTaskId] = React.useState<string | null>(null)

  const companyTasks = React.useMemo(
    () => tasks.filter((t) => t.companyId === activeCompany.id),
    [tasks, activeCompany.id]
  )
  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )
  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id),
    [staff, activeCompany.id]
  )

  const actorMember = companyStaff[0]
  const actorId = actorMember?.id ?? user?.id ?? "mgr-demo"
  const actorName = user?.name ?? actorMember?.name ?? "Manager"

  const detailsTask = detailsTaskId
    ? companyTasks.find((t) => t.id === detailsTaskId) ?? null
    : null

  const filteredTasks = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return companyTasks.filter((t) => {
      const proj = companyProjects.find((p) => p.id === t.projectId)
      const matchesSearch =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (proj?.projectName.toLowerCase().includes(q) ?? false)
      const matchesStatus =
        statusFilter.length === 0 || statusFilter.includes(t.status)
      const matchesPriority =
        priorityFilter.length === 0 || priorityFilter.includes(t.priority)
      const matchesProject =
        projectFilter.length === 0 || projectFilter.includes(t.projectId)
      return matchesSearch && matchesStatus && matchesPriority && matchesProject
    })
  }, [
    companyTasks,
    companyProjects,
    searchQuery,
    statusFilter,
    priorityFilter,
    projectFilter,
  ])

  const overdueCount = companyTasks.filter((t) => isTaskOverdue(t)).length
  const pendingApprovalCount = approvals.filter(
    (a) => a.companyId === activeCompany.id && a.status === "Pending Review"
  ).length
  const completedCount = companyTasks.filter(
    (t) => t.status === "Completed"
  ).length

  const columns: DataTableColumn<TaskRecord>[] = [
    {
      id: "title",
      header: "Task",
      accessorKey: "title",
      sortable: true,
      cell: (row) => {
        const proj = companyProjects.find((p) => p.id === row.projectId)
        const overdue = isTaskOverdue(row)
        return (
          <div>
            <button
              type="button"
              onClick={() => setDetailsTaskId(row.id)}
              className="text-left font-semibold text-foreground hover:text-primary hover:underline"
            >
              {row.title}
            </button>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5">
              <span>{proj?.projectCode ?? "PRJ"}</span>
              <span>• {row.taskType}</span>
              {overdue && (
                <Badge variant="destructive" className="text-[10px]">
                  Overdue
                </Badge>
              )}
            </div>
          </div>
        )
      },
    },
    {
      id: "assignees",
      header: "Assigned Team",
      accessorFn: (row) =>
        assignments
          .filter(
            (a) =>
              a.companyId === activeCompany.id &&
              a.taskId === row.id &&
              a.status === "Active"
          )
          .map(
            (a) =>
              companyStaff.find((s) => s.id === a.membershipId)?.name ??
              a.membershipId
          )
          .join(", "),
      cell: (row) => {
        const activeAssigns = assignments.filter(
          (a) =>
            a.companyId === activeCompany.id &&
            a.taskId === row.id &&
            a.status === "Active"
        )
        if (activeAssigns.length === 0) {
          return (
            <span className="text-xs text-muted-foreground">Unassigned</span>
          )
        }
        return (
          <div className="flex flex-wrap gap-1">
            {activeAssigns.map((a) => {
              const member = companyStaff.find((s) => s.id === a.membershipId)
              return (
                <Badge key={a.id} variant="outline" className="text-[10px]">
                  {member?.name ?? a.membershipId}
                </Badge>
              )
            })}
          </div>
        )
      },
    },
    {
      id: "deadline",
      header: "Deadline",
      accessorKey: "deadline",
      sortable: true,
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          {row.deadline ? new Date(row.deadline).toLocaleDateString() : "—"}
        </span>
      ),
    },
    {
      id: "priority",
      header: "Priority",
      accessorKey: "priority",
      sortable: true,
      cell: (row) => (
        <Badge
          variant={
            row.priority === "Urgent" || row.priority === "High"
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
      header: "Task Status",
      accessorKey: "status",
      sortable: true,
      cell: (row) => (
        <StatusBadge status={mapTaskStatusTone(row.status)} label={row.status} />
      ),
    },
  ]

  const actions: DataTableAction<TaskRecord>[] = [
    {
      label: "Open Task & Submissions",
      icon: Eye,
      onClick: (row) => setDetailsTaskId(row.id),
    },
    {
      label: "Edit Task",
      icon: Edit,
      onClick: (row) => {
        setEditingTask(row)
        setIsFormOpen(true)
      },
    },
  ]

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Task Management & Workflow Workspace"
        description={`Company-isolated tasks, multi-employee assignments, dependency checks, submissions, and approval tracking for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Tasks" },
        ]}
        actions={
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              setEditingTask(null)
              setIsFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Create Task</span>
          </Button>
        }
      />

      <TaskSubNav />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Total Tasks
            </CardTitle>
            <ListTodo className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyTasks.length}</div>
            <p className="text-[11px] text-muted-foreground">
              Scoped to {activeCompany.code}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pending Approvals
            </CardTitle>
            <AlertCircle className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingApprovalCount}</div>
            <p className="text-[11px] text-muted-foreground">
              Separate approval queue
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Overdue Tasks
            </CardTitle>
            <Clock className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overdueCount}</div>
            <p className="text-[11px] text-muted-foreground">
              Past deadline & open
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Completed
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{completedCount}</div>
            <p className="text-[11px] text-muted-foreground">
              Approved deliverables
            </p>
          </CardContent>
        </Card>
      </div>

      <DataTable
        data={filteredTasks}
        columns={columns}
        actions={actions}
        getRowId={(r) => r.id}
        searchable
        searchPlaceholder="Search tasks by title, description, or project..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        emptyTitle="No tasks found"
        emptyDescription="Create a task or launch a workflow instance."
        toolbarFilters={
          <div className="flex flex-wrap items-center gap-2">
            <FilterDropdown
              label="Status"
              options={TASK_STATUSES.map((s) => ({ label: s, value: s }))}
              selectedValues={statusFilter}
              onSelectionChange={setStatusFilter}
            />
            <FilterDropdown
              label="Priority"
              options={TASK_PRIORITIES.map((p) => ({ label: p, value: p }))}
              selectedValues={priorityFilter}
              onSelectionChange={setPriorityFilter}
            />
            {companyProjects.length > 0 && (
              <FilterDropdown
                label="Project"
                options={companyProjects.map((p) => ({
                  label: p.projectName,
                  value: p.id,
                }))}
                selectedValues={projectFilter}
                onSelectionChange={setProjectFilter}
              />
            )}
          </div>
        }
      />

      <TaskFormDialog
        open={isFormOpen}
        onOpenChange={(v) => {
          setIsFormOpen(v)
          if (!v) setEditingTask(null)
        }}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        editingTask={editingTask}
      />

      <TaskDetailsDialog
        task={detailsTask}
        open={Boolean(detailsTask)}
        onOpenChange={(v) => {
          if (!v) setDetailsTaskId(null)
        }}
        companyId={activeCompany.id}
        actorId={actorId}
        actorName={actorName}
      />
    </div>
  )
}
