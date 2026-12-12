import * as React from "react"
import { Link, useOutletContext } from "react-router-dom"
import {
  AlertTriangle,
  Building2,
  CheckSquare,
  Clock,
  FolderKanban,
  Plus,
  RefreshCw,
  UserCheck,
  Users,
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
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useAuth } from "@/hooks/use-auth"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { useTasks } from "@/hooks/use-tasks"
import { calculateEmployeeWorkloads, isTaskOverdue } from "@/services/tasks"
import type { TaskSubmissionRecord } from "@/types/tasks"
import { SubmissionReviewDialog } from "../components/SubmissionReviewDialog"
import { TaskDetailsDialog } from "../components/TaskDetailsDialog"
import { TaskFormDialog } from "../components/TaskFormDialog"
import { TaskSubNav } from "../components/TaskSubNav"

export const ManagerDashboardPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const { staff } = useCrm()
  const { projects, clients } = useDelivery()
  const { tasks, assignments, submissions, approvals, revisions } = useTasks()

  const [isCreateTaskOpen, setIsCreateTaskOpen] = React.useState(false)
  const [detailsTaskId, setDetailsTaskId] = React.useState<string | null>(null)
  const [reviewSubmission, setReviewSubmission] =
    React.useState<TaskSubmissionRecord | null>(null)

  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )
  const companyClients = React.useMemo(
    () => clients.filter((c) => c.companyId === activeCompany.id),
    [clients, activeCompany.id]
  )
  const companyTasks = React.useMemo(
    () => tasks.filter((t) => t.companyId === activeCompany.id),
    [tasks, activeCompany.id]
  )
  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id),
    [staff, activeCompany.id]
  )

  const reviewerId = companyStaff[0]?.id ?? user?.id ?? "mgr-demo"
  const reviewerName = user?.name ?? companyStaff[0]?.name ?? "Manager"

  const pendingApprovals = approvals.filter(
    (a) => a.companyId === activeCompany.id && a.status === "Pending Review"
  )
  const openRevisions = revisions.filter(
    (r) =>
      r.companyId === activeCompany.id &&
      (r.status === "Open" || r.status === "In Progress")
  )
  const overdueTasks = companyTasks.filter((t) => isTaskOverdue(t))

  const workloads = React.useMemo(
    () =>
      calculateEmployeeWorkloads(staff, tasks, assignments, activeCompany.id),
    [staff, tasks, assignments, activeCompany.id]
  )

  const detailsTask = detailsTaskId
    ? companyTasks.find((t) => t.id === detailsTaskId) ?? null
    : null

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Manager Dashboard"
        description={`Track team workload, project progress, pending submission approvals, revisions, and overdue tasks across ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Tasks", href: "/tasks" },
          { label: "Manager Dashboard" },
        ]}
        actions={
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => setIsCreateTaskOpen(true)}
          >
            <Plus className="h-4 w-4" />
            <span>Assign / Create Task</span>
          </Button>
        }
      />

      <TaskSubNav />

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              My Projects
            </CardTitle>
            <FolderKanban className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyProjects.length}</div>
            <p className="text-[11px] text-muted-foreground">Active scopes</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              My Clients
            </CardTitle>
            <Building2 className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyClients.length}</div>
            <p className="text-[11px] text-muted-foreground">Account portfolio</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pending Approvals
            </CardTitle>
            <CheckSquare className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pendingApprovals.length}</div>
            <p className="text-[11px] text-muted-foreground">
              Awaiting review
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Revision Requests
            </CardTitle>
            <RefreshCw className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{openRevisions.length}</div>
            <p className="text-[11px] text-muted-foreground">Open rework</p>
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
            <div className="text-2xl font-bold">{overdueTasks.length}</div>
            <p className="text-[11px] text-muted-foreground">Need attention</p>
          </CardContent>
        </Card>
      </div>

      {/* Pending Approvals + Overdue & Revision Requests */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Pending Approvals ({pendingApprovals.length})
            </CardTitle>
            <CardDescription>
              Approve completed submissions or request revisions (submission &
              task statuses tracked separately)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingApprovals.length === 0 ? (
              <EmptyState
                icon={CheckSquare}
                title="Approval queue clear"
                description="All submitted deliverables have been reviewed."
              />
            ) : (
              pendingApprovals.map((apr) => {
                const sub = submissions.find((s) => s.id === apr.submissionId)
                const tsk = companyTasks.find((t) => t.id === apr.taskId)
                if (!sub || !tsk) return null
                return (
                  <div
                    key={apr.id}
                    className="flex flex-col justify-between gap-2 rounded-lg border border-border p-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">
                          v{sub.submissionVersion}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => setDetailsTaskId(tsk.id)}
                          className="font-semibold text-foreground hover:text-primary hover:underline text-left"
                        >
                          {tsk.title}
                        </button>
                      </div>
                      <p className="text-muted-foreground">
                        By {sub.submittedByName} • {sub.description}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setReviewSubmission(sub)}
                    >
                      Review
                    </Button>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <span>Overdue Tasks & Revision Requests</span>
            </CardTitle>
            <CardDescription>
              Immediate blockers across {activeCompany.name}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {overdueTasks.length === 0 && openRevisions.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="No overdue or revision blockers"
                description="All deadlines and revision requests are currently on track."
              />
            ) : (
              <>
                {overdueTasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-md border border-destructive/30 bg-destructive/5 p-2.5"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => setDetailsTaskId(t.id)}
                        className="font-semibold text-foreground hover:underline text-left"
                      >
                        {t.title}
                      </button>
                      <p className="text-[11px] text-muted-foreground">
                        Deadline: {new Date(t.deadline).toLocaleDateString()} •{" "}
                        {t.status}
                      </p>
                    </div>
                    <Badge variant="destructive">Overdue</Badge>
                  </div>
                ))}
                {openRevisions.map((rev) => {
                  const tsk = companyTasks.find((t) => t.id === rev.taskId)
                  return (
                    <div
                      key={rev.id}
                      className="flex items-center justify-between rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => setDetailsTaskId(rev.taskId)}
                          className="font-semibold text-foreground hover:underline text-left"
                        >
                          {tsk?.title ?? "Task"} (Rev #{rev.revisionNumber})
                        </button>
                        <p className="text-[11px] text-muted-foreground">
                          {rev.revisionReason}
                        </p>
                      </div>
                      <Badge variant="warning">{rev.status}</Badge>
                    </div>
                  )
                })}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Employee Work Status + Project Progress */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <span>Employee Work Status</span>
            </CardTitle>
            <CardDescription>
              Real-time active workload distribution and hours by team member
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {workloads.map((w) => (
              <div
                key={w.member.id}
                className="flex flex-col justify-between gap-2 rounded-md border border-border p-3 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">
                      {w.member.name}
                    </span>
                    <Badge variant="outline" className="text-[10px]">
                      {w.member.role}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Pending {w.pendingCount} • In Progress {w.inProgressCount} •
                    Submitted {w.submittedCount} • Revision {w.revisionCount} •
                    Completed {w.completedCount}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">
                    {w.estimatedOpenHours}h open
                  </Badge>
                  {w.overdueCount > 0 && (
                    <Badge variant="destructive">
                      {w.overdueCount} overdue
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Project Progress & Clients
            </CardTitle>
            <CardDescription>
              Task completion percentage across active projects
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {companyProjects.map((proj) => {
              const cli = companyClients.find((c) => c.id === proj.clientId)
              const projTasks = companyTasks.filter(
                (t) => t.projectId === proj.id
              )
              const done = projTasks.filter(
                (t) => t.status === "Completed"
              ).length
              const pct =
                projTasks.length > 0
                  ? Math.round((done / projTasks.length) * 100)
                  : 0
              return (
                <div
                  key={proj.id}
                  className="space-y-1.5 rounded-md border border-border p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <Link
                        to={`/projects/${proj.id}`}
                        className="font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {proj.projectCode} — {proj.projectName}
                      </Link>
                      <p className="text-[11px] text-muted-foreground">
                        Client: {cli?.clientName ?? "—"} • {done}/
                        {projTasks.length} tasks done
                      </p>
                    </div>
                    <Badge variant="outline">{pct}%</Badge>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      {/* All Tasks Quick Assignment Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-primary" />
              <span>All Company Tasks & Manual Assignment</span>
            </CardTitle>
            <CardDescription>
              Click any task to assign multiple employees, reassign, or inspect
              dependencies
            </CardDescription>
          </div>
          <Link to="/tasks">
            <Button type="button" size="sm" variant="outline">
              Full Task List
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {companyTasks.map((t) => {
            const assignCount = assignments.filter(
              (a) => a.taskId === t.id && a.status === "Active"
            ).length
            return (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => setDetailsTaskId(t.id)}
                    className="font-semibold text-foreground hover:text-primary hover:underline text-left"
                  >
                    {t.title}
                  </button>
                  <p className="text-[11px] text-muted-foreground">
                    {assignCount} assignee{assignCount === 1 ? "" : "s"} •
                    Priority {t.priority} • Due{" "}
                    {t.deadline
                      ? new Date(t.deadline).toLocaleDateString()
                      : "Open"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{t.status}</Badge>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setDetailsTaskId(t.id)}
                  >
                    Assign / Manage
                  </Button>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>

      <TaskFormDialog
        open={isCreateTaskOpen}
        onOpenChange={setIsCreateTaskOpen}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
      />

      <TaskDetailsDialog
        task={detailsTask}
        open={Boolean(detailsTask)}
        onOpenChange={(v) => {
          if (!v) setDetailsTaskId(null)
        }}
        companyId={activeCompany.id}
        actorId={reviewerId}
        actorName={reviewerName}
      />

      <SubmissionReviewDialog
        open={Boolean(reviewSubmission)}
        onOpenChange={(v) => {
          if (!v) setReviewSubmission(null)
        }}
        companyId={activeCompany.id}
        submission={reviewSubmission}
        reviewerId={reviewerId}
        reviewerName={reviewerName}
      />
    </div>
  )
}
