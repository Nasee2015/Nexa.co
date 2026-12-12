import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  Play,
  Send,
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
import { EmptyState, PageHeading } from "@/components/common"
import { SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { useTasks } from "@/hooks/use-tasks"
import { useToast } from "@/hooks/use-toast"
import { isTaskOverdue } from "@/services/tasks"
import { cn } from "@/lib/utils"
import type { TaskRecord } from "@/types/tasks"
import { SubmitWorkDialog } from "../components/SubmitWorkDialog"
import { TaskDetailsDialog } from "../components/TaskDetailsDialog"
import { TaskSubNav } from "../components/TaskSubNav"

type EmployeeBucket =
  | "all"
  | "Pending"
  | "In Progress"
  | "Submitted"
  | "Revision Required"
  | "Completed"
  | "Overdue"

export const EmployeeDashboardPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const { projects } = useDelivery()
  const { tasks, assignments, revisions, updateTaskStatus } = useTasks()
  const { success, error: toastError } = useToast()

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )

  const defaultEmployee =
    companyStaff.find((s) => !s.role.toLowerCase().includes("lead")) ??
    companyStaff[0]

  const [selectedEmpIdState, setSelectedEmpIdState] = React.useState("")
  const selectedEmp =
    companyStaff.find((s) => s.id === selectedEmpIdState) ?? defaultEmployee

  const [activeBucket, setActiveBucket] = React.useState<EmployeeBucket>("all")
  const [submitTargetTask, setSubmitTargetTask] =
    React.useState<TaskRecord | null>(null)
  const [detailsTaskId, setDetailsTaskId] = React.useState<string | null>(null)

  const myTasks = React.useMemo(() => {
    if (!selectedEmp) return []
    const myTaskIds = new Set(
      assignments
        .filter(
          (a) =>
            a.companyId === activeCompany.id &&
            a.membershipId === selectedEmp.id &&
            a.status === "Active"
        )
        .map((a) => a.taskId)
    )
    return tasks.filter(
      (t) => t.companyId === activeCompany.id && myTaskIds.has(t.id)
    )
  }, [tasks, assignments, activeCompany.id, selectedEmp])

  const counts = React.useMemo(
    () => ({
      all: myTasks.length,
      Pending: myTasks.filter((t) => t.status === "Pending").length,
      "In Progress": myTasks.filter((t) => t.status === "In Progress").length,
      Submitted: myTasks.filter((t) => t.status === "Submitted").length,
      "Revision Required": myTasks.filter(
        (t) => t.status === "Revision Required"
      ).length,
      Completed: myTasks.filter((t) => t.status === "Completed").length,
      Overdue: myTasks.filter((t) => isTaskOverdue(t)).length,
    }),
    [myTasks]
  )

  const visibleTasks = React.useMemo(() => {
    if (activeBucket === "all") return myTasks
    if (activeBucket === "Overdue") {
      return myTasks.filter((t) => isTaskOverdue(t))
    }
    return myTasks.filter((t) => t.status === activeBucket)
  }, [myTasks, activeBucket])

  const detailsTask = detailsTaskId
    ? myTasks.find((t) => t.id === detailsTaskId) ?? null
    : null

  const handleStartTask = (task: TaskRecord) => {
    try {
      updateTaskStatus(activeCompany.id, task.id, "In Progress")
      success("Task Started", `${task.title} moved to In Progress.`)
    } catch (err) {
      toastError(
        "Update Blocked",
        err instanceof Error ? err.message : "Cannot update status."
      )
    }
  }

  const bucketItems: { id: EmployeeBucket; label: string; count: number }[] = [
    { id: "all", label: "My Tasks", count: counts.all },
    { id: "Pending", label: "Pending Tasks", count: counts.Pending },
    { id: "In Progress", label: "In Progress", count: counts["In Progress"] },
    { id: "Submitted", label: "Submitted Tasks", count: counts.Submitted },
    {
      id: "Revision Required",
      label: "Revision Required",
      count: counts["Revision Required"],
    },
    { id: "Completed", label: "Completed Tasks", count: counts.Completed },
    { id: "Overdue", label: "Overdue Tasks", count: counts.Overdue },
  ]

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Employee Task Dashboard"
        description={`Personal queue of assigned tasks, work submissions, comments, file uploads, and revision responses in ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Tasks", href: "/tasks" },
          { label: "Employee Dashboard" },
        ]}
        actions={
          companyStaff.length > 0 && (
            <div className="w-64">
              <SelectInput
                aria-label="Preview assigned tasks for employee"
                value={selectedEmp?.id ?? ""}
                onChange={(e) => setSelectedEmpIdState(e.target.value)}
                options={companyStaff.map((s) => ({
                  label: `${s.name} (${s.role})`,
                  value: s.id,
                }))}
              />
            </div>
          )
        }
      />

      <TaskSubNav />

      {/* Bucket Selector Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {bucketItems.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setActiveBucket(b.id)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
              activeBucket === b.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-muted"
            )}
          >
            <span>{b.label}</span>
            <Badge
              variant={activeBucket === b.id ? "secondary" : "outline"}
              className="text-[10px]"
            >
              {b.count}
            </Badge>
          </button>
        ))}
      </div>

      {/* Assigned Tasks List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {selectedEmp
              ? `${selectedEmp.name} — ${bucketItems.find((b) => b.id === activeBucket)?.label}`
              : "My Tasks"}
          </CardTitle>
          <CardDescription>
            Employees can only access, comment on, upload files to, and submit
            their own authorized assignments
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {visibleTasks.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No tasks in this bucket"
              description="Switch tabs above or assign tasks to this employee from the Manager Dashboard."
            />
          ) : (
            visibleTasks.map((task) => {
              const proj = projects.find((p) => p.id === task.projectId)
              const overdue = isTaskOverdue(task)
              const openRevision = revisions.find(
                (r) =>
                  r.companyId === activeCompany.id &&
                  r.taskId === task.id &&
                  (r.status === "Open" || r.status === "In Progress")
              )

              return (
                <div
                  key={task.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border p-4 text-xs sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {proj?.projectCode ?? "PRJ"}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => setDetailsTaskId(task.id)}
                        className="text-sm font-semibold text-foreground hover:text-primary hover:underline text-left"
                      >
                        {task.title}
                      </button>
                      <Badge variant="secondary">{task.status}</Badge>
                      {overdue && (
                        <Badge variant="destructive" className="gap-1">
                          <Clock className="h-3 w-3" />
                          Overdue
                        </Badge>
                      )}
                    </div>

                    <p className="text-muted-foreground">{task.description}</p>

                    {openRevision && (
                      <div className="mt-1 flex items-start gap-1.5 rounded bg-amber-500/10 p-2 text-amber-800 dark:text-amber-200">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>
                          <strong>Revision #{openRevision.revisionNumber}:</strong>{" "}
                          {openRevision.revisionReason}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {task.status === "Pending" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleStartTask(task)}
                      >
                        <Play className="mr-1 h-3.5 w-3.5" />
                        Start
                      </Button>
                    )}

                    {task.status !== "Completed" &&
                      task.status !== "Cancelled" && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => setSubmitTargetTask(task)}
                        >
                          <Send className="mr-1 h-3.5 w-3.5" />
                          {task.status === "Revision Required"
                            ? "Resubmit"
                            : "Submit Work"}
                        </Button>
                      )}

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setDetailsTaskId(task.id)}
                    >
                      <Eye className="mr-1 h-3.5 w-3.5" />
                      Details / Comments
                    </Button>
                  </div>
                </div>
              )
            })
          )}
        </CardContent>
      </Card>

      <SubmitWorkDialog
        open={Boolean(submitTargetTask)}
        onOpenChange={(v) => {
          if (!v) setSubmitTargetTask(null)
        }}
        companyId={activeCompany.id}
        task={submitTargetTask}
        submittedById={selectedEmp?.id ?? "emp-demo"}
        submittedByName={selectedEmp?.name ?? "Employee"}
      />

      <TaskDetailsDialog
        task={detailsTask}
        open={Boolean(detailsTask)}
        onOpenChange={(v) => {
          if (!v) setDetailsTaskId(null)
        }}
        companyId={activeCompany.id}
        actorId={selectedEmp?.id ?? "emp-demo"}
        actorName={selectedEmp?.name ?? "Employee"}
      />
    </div>
  )
}
