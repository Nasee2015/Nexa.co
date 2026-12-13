import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  ArrowDownRight,
  ArrowUpRight,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Clock,
  DollarSign,
  Filter,
  FolderKanban,
  MoreVertical,
  Plus,
  RefreshCw,
  Sparkles,
  Target,
  TrendingUp,
  UserPlus,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  demoRecentActivities,
  demoUpcomingTasks,
} from "@/config/site"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import type { UpcomingTaskItem } from "@/types"
import { useAuth } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"

export const DashboardPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const { success, info } = useToast()

  const companyMetrics = {
    totalLeads: { value: "0", change: "No live records", isPositive: true },
    activeProjects: { value: "0", change: "0 active", isPositive: true },
    pendingTasks: { value: "0", change: "0 pending", isPositive: true },
    monthlyRevenue: { value: "$0", change: "0 transactions", isPositive: true },
  }

  // Interactive Task state
  const [tasks, setTasks] = React.useState<UpcomingTaskItem[]>(demoUpcomingTasks)

  // Dialog modal states
  const [isNewProjectDialogOpen, setIsNewProjectDialogOpen] = React.useState(false)
  const [projectName, setProjectName] = React.useState("")
  const [projectBudget, setProjectBudget] = React.useState("")

  const [isNewTaskDialogOpen, setIsNewTaskDialogOpen] = React.useState(false)
  const [taskTitle, setTaskTitle] = React.useState("")
  const [taskPriority, setTaskPriority] = React.useState<"Low" | "Medium" | "High" | "Critical">("High")

  // Toggle task completion
  const handleToggleTask = (taskId: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id === taskId) {
          const nextCompleted = !t.completed
          if (nextCompleted) {
            success("Task Completed", `Marked "${t.title}" as completed.`)
          }
          return { ...t, completed: nextCompleted }
        }
        return t
      })
    )
  }

  // Handle Project Creation Simulation
  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault()
    if (!projectName.trim()) return
    setIsNewProjectDialogOpen(false)
    success(
      "Project Created (Demo Data)",
      `Successfully registered "${projectName}" under ${activeCompany.name}.`
    )
    setProjectName("")
    setProjectBudget("")
  }

  // Handle Quick Task Creation Simulation
  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault()
    if (!taskTitle.trim()) return
    const newTask: UpcomingTaskItem = {
      id: `tsk-${Date.now()}`,
      title: taskTitle.trim(),
      project: activeCompany.code,
      dueDate: "Tomorrow",
      priority: taskPriority,
      completed: false,
      assignedTo: user?.name ?? "Assigned User",
    }
    setTasks([newTask, ...tasks])
    setIsNewTaskDialogOpen(false)
    success("Task Scheduled", `"${taskTitle}" added to upcoming tasks.`)
    setTaskTitle("")
  }

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Header Banner & Welcome Section */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between border-b border-border/80 pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Welcome back, {user?.name ?? "Administrator"}
            </h1>
            <Badge variant="outline" className="border-primary/40 text-primary font-medium text-xs">
              <Sparkles className="h-3 w-3 mr-1 text-primary" />
              Company Workspace
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1.5 flex-wrap">
            <span>Executive consolidated overview for</span>
            <span className="font-semibold text-foreground flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5 text-primary" />
              {activeCompany.name} ({activeCompany.code})
            </span>
            <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded font-mono">
              Base: {activeCompany.currency}
            </span>
          </p>
        </div>

        {/* Quick Actions Header Toolbar */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Quick Action: New Project Modal */}
          <Dialog open={isNewProjectDialogOpen} onOpenChange={setIsNewProjectDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5 shadow-xs">
                <Plus className="h-4 w-4" />
                <span>New Project</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create Commercial Project</DialogTitle>
                <DialogDescription>
                  Initialize a project contract scoped to{" "}
                  <strong className="text-foreground">{activeCompany.name}</strong>.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateProject} className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Project Name
                  </label>
                  <Input
                    placeholder="e.g., Enterprise Cloud Migration & ERP Sync"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Planned Budget ({activeCompany.currency})
                    </label>
                    <Input
                      type="number"
                      placeholder="e.g., 75000"
                      value={projectBudget}
                      onChange={(e) => setProjectBudget(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-foreground">
                      Department Scope
                    </label>
                    <Input defaultValue="Engineering & IT" />
                  </div>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline">
                      Cancel
                    </Button>
                  </DialogClose>
                  <Button type="submit">Create Project (Demo)</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          {/* Quick Action: New Task Modal */}
          <Dialog open={isNewTaskDialogOpen} onOpenChange={setIsNewTaskDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5">
                <CheckSquare className="h-4 w-4" />
                <span>Quick Task</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add Priority Task</DialogTitle>
                <DialogDescription>
                  Schedule an immediate task for {activeCompany.code}.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateTask} className="space-y-4 py-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Task Title
                  </label>
                  <Input
                    placeholder="e.g., Prepare statutory compliance filing"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">
                    Priority Level
                  </label>
                  <div className="flex gap-2">
                    {(["Low", "Medium", "High", "Critical"] as const).map((p) => (
                      <Button
                        key={p}
                        type="button"
                        size="sm"
                        variant={taskPriority === p ? "default" : "outline"}
                        onClick={() => setTaskPriority(p)}
                        className="text-xs flex-1"
                      >
                        {p}
                      </Button>
                    ))}
                  </div>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button type="button" variant="outline">
                      Cancel
                    </Button>
                  </DialogClose>
                  <Button type="submit">Schedule Task</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          {/* Filter Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-1.5">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <span className="hidden sm:inline">Scope:</span>
                <span>Current Fiscal</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>Reporting Window</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => info("Filter set to Current Month")}>
                Current Month (Nov 2026)
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => info("Filter set to Q4 Consolidated")}>
                Q4 Consolidated
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => info("Filter set to Full Fiscal Year")}>
                Full Fiscal Year 2026
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* 2. Key Metrics Section: Total Leads, Active Projects, Pending Tasks, Monthly Revenue */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-primary" />
            Core Enterprise Indicators
          </h2>
          <span className="text-xs text-muted-foreground italic">
            *Demo data scoped to {activeCompany.code}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {/* Total Leads */}
          <Card className="border-border hover:border-primary/50 transition-all hover:shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Total Leads
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Target className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold tracking-tight text-foreground">
                {companyMetrics.totalLeads.value}
              </div>
              <div className="flex items-center gap-1.5 mt-2">
                <Badge variant="success" className="gap-0.5 text-[10px] px-1.5 py-0">
                  <ArrowUpRight className="h-3 w-3" />
                  {companyMetrics.totalLeads.change}
                </Badge>
                <span className="text-xs text-muted-foreground">In active pipeline</span>
              </div>
            </CardContent>
          </Card>

          {/* Active Projects */}
          <Card className="border-border hover:border-primary/50 transition-all hover:shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Active Projects
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-sky-500/10 text-sky-600 dark:text-sky-400">
                <FolderKanban className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold tracking-tight text-foreground">
                {companyMetrics.activeProjects.value}
              </div>
              <div className="flex items-center gap-1.5 mt-2">
                <Badge variant="info" className="gap-0.5 text-[10px] px-1.5 py-0">
                  <Clock className="h-3 w-3" />
                  {companyMetrics.activeProjects.change}
                </Badge>
                <span className="text-xs text-muted-foreground">Across departments</span>
              </div>
            </CardContent>
          </Card>

          {/* Pending Tasks */}
          <Card className="border-border hover:border-primary/50 transition-all hover:shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Pending Tasks
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <CheckSquare className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold tracking-tight text-foreground">
                {companyMetrics.pendingTasks.value}
              </div>
              <div className="flex items-center gap-1.5 mt-2">
                <Badge variant="warning" className="gap-0.5 text-[10px] px-1.5 py-0">
                  <ArrowDownRight className="h-3 w-3" />
                  {companyMetrics.pendingTasks.change}
                </Badge>
                <span className="text-xs text-muted-foreground">Action required</span>
              </div>
            </CardContent>
          </Card>

          {/* Monthly Revenue */}
          <Card className="border-border hover:border-primary/50 transition-all hover:shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Monthly Revenue
              </CardTitle>
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <DollarSign className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold tracking-tight text-foreground">
                {companyMetrics.monthlyRevenue.value}
              </div>
              <div className="flex items-center gap-1.5 mt-2">
                <Badge variant="success" className="gap-0.5 text-[10px] px-1.5 py-0">
                  <ArrowUpRight className="h-3 w-3" />
                  {companyMetrics.monthlyRevenue.change}
                </Badge>
                <span className="text-xs text-muted-foreground">Gross recognized</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 3. Interactive Quick Actions Grid */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Fast ERP Operations
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Button
            variant="outline"
            className="h-auto flex-col items-start gap-1 p-3.5 text-left border-border/80 hover:border-primary/50 hover:bg-primary/5"
            onClick={() => {
              setIsNewProjectDialogOpen(true)
            }}
          >
            <div className="flex h-7 w-7 items-center justify-center rounded bg-primary/10 text-primary mb-1">
              <Plus className="h-4 w-4" />
            </div>
            <span className="font-semibold text-xs text-foreground">New Project</span>
            <span className="text-[11px] text-muted-foreground">Start commercial engagement</span>
          </Button>

          <Button
            variant="outline"
            className="h-auto flex-col items-start gap-1 p-3.5 text-left border-border/80 hover:border-primary/50 hover:bg-primary/5"
            onClick={() => {
              info("Add Client Workflow", "Client intake forms will be enabled in CRM module.")
            }}
          >
            <div className="flex h-7 w-7 items-center justify-center rounded bg-sky-500/10 text-sky-600 mb-1">
              <UserPlus className="h-4 w-4" />
            </div>
            <span className="font-semibold text-xs text-foreground">Add Client</span>
            <span className="text-[11px] text-muted-foreground">Register customer entity</span>
          </Button>

          <Button
            variant="outline"
            className="h-auto flex-col items-start gap-1 p-3.5 text-left border-border/80 hover:border-primary/50 hover:bg-primary/5"
            onClick={() => {
              setIsNewTaskDialogOpen(true)
            }}
          >
            <div className="flex h-7 w-7 items-center justify-center rounded bg-amber-500/10 text-amber-600 mb-1">
              <CheckSquare className="h-4 w-4" />
            </div>
            <span className="font-semibold text-xs text-foreground">Assign Task</span>
            <span className="text-[11px] text-muted-foreground">Delegate work item</span>
          </Button>

          <Button
            variant="outline"
            className="h-auto flex-col items-start gap-1 p-3.5 text-left border-border/80 hover:border-primary/50 hover:bg-primary/5"
            onClick={() => {
              info("Financial Entry Workflow", "General Ledger journal entries ready in Finance phase.")
            }}
          >
            <div className="flex h-7 w-7 items-center justify-center rounded bg-emerald-500/10 text-emerald-600 mb-1">
              <DollarSign className="h-4 w-4" />
            </div>
            <span className="font-semibold text-xs text-foreground">Record Payment</span>
            <span className="text-[11px] text-muted-foreground">Multi-currency voucher</span>
          </Button>
        </div>
      </section>

      {/* 4. Two-Column Layout: Recent Activities & Upcoming Tasks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-7">
        {/* Recent Activities (4 columns on lg) */}
        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base font-semibold">Recent Activities</CardTitle>
              <CardDescription>
                Consolidated audit trail across {activeCompany.code}
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => info("Refreshed", "Activity stream synced with latest demo events.")}
              className="h-8 gap-1 text-xs text-muted-foreground"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sync
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="divide-y divide-border/60">
              {demoRecentActivities.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No recent activity recorded yet.
                </p>
              ) : (
                demoRecentActivities.map((act) => (
                <div key={act.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  {/* User Avatar Initials */}
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-bold text-xs">
                    {act.userInitials}
                  </div>

                  {/* Activity Details */}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-foreground leading-relaxed">
                      <span className="font-semibold text-foreground">{act.user}</span>{" "}
                      <span className="text-muted-foreground">{act.action}</span>{" "}
                      <span className="font-semibold text-foreground">{act.target}</span>
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant={act.badgeVariant} className="text-[10px] px-1.5 py-0 h-4">
                        {act.module}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">{act.timeAgo}</span>
                    </div>
                  </div>

                  {/* Actions Dropdown */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground">
                        <MoreVertical className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => info(`Inspecting event ${act.id}`)}>
                        View Audit Log
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => info(`Filtering by ${act.module}`)}>
                        Filter by {act.module}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                ))
              )}
            </div>
          </CardContent>
          <CardFooter className="border-t border-border pt-3 text-xs text-muted-foreground flex justify-between">
            <span>Showing latest 5 cross-module actions</span>
            <span className="font-semibold text-primary cursor-pointer hover:underline" onClick={() => info("Full audit logs will be available in Reports.")}>
              View All Activities &rarr;
            </span>
          </CardFooter>
        </Card>

        {/* Upcoming Tasks (3 columns on lg) */}
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base font-semibold">Upcoming Tasks</CardTitle>
              <CardDescription>
                Prioritized items requiring attention
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs">
              {tasks.filter((t) => !t.completed).length} Pending
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2.5">
              {tasks.map((task) => (
                <div
                  key={task.id}
                  className={`flex items-start gap-3 p-2.5 rounded-lg border transition-all ${
                    task.completed
                      ? "bg-muted/40 border-border opacity-60"
                      : "bg-card border-border hover:border-primary/40"
                  }`}
                >
                  {/* Interactive Completion Button */}
                  <button
                    type="button"
                    onClick={() => handleToggleTask(task.id)}
                    className="mt-0.5 text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                    title={task.completed ? "Mark incomplete" : "Mark complete"}
                  >
                    {task.completed ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <div className="h-4 w-4 rounded border border-input hover:border-primary" />
                    )}
                  </button>

                  {/* Task Metadata */}
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-xs font-medium leading-snug truncate ${
                        task.completed ? "line-through text-muted-foreground" : "text-foreground"
                      }`}
                    >
                      {task.title}
                    </p>
                    <div className="flex items-center gap-1.5 mt-1 text-[11px] text-muted-foreground flex-wrap">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {task.dueDate}
                      </span>
                      <span>•</span>
                      <span className="truncate">{task.project}</span>
                    </div>
                  </div>

                  {/* Priority Badge */}
                  <Badge
                    variant={
                      task.priority === "Critical"
                        ? "destructive"
                        : task.priority === "High"
                        ? "warning"
                        : task.priority === "Medium"
                        ? "info"
                        : "secondary"
                    }
                    className="text-[10px] px-1.5 py-0 h-4 shrink-0"
                  >
                    {task.priority}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
          <CardFooter className="border-t border-border pt-3">
            <Button
              variant="outline"
              size="sm"
              className="w-full text-xs gap-1.5"
              onClick={() => setIsNewTaskDialogOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Another Task
            </Button>
          </CardFooter>
        </Card>
      </div>

      {/* 5. Enterprise Multi-Company Status Footer Card */}
      <Card className="border-border/80 bg-muted/30">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                <Briefcase className="h-5 w-5" />
              </div>
              <div>
                <span className="font-semibold text-foreground text-sm block">
                  Active Entity: {activeCompany.name} ({activeCompany.code})
                </span>
                <span className="text-muted-foreground text-xs">
                  Currency: {activeCompany.currency} • Role: {activeCompany.role} • Status:{" "}
                  <strong className="text-emerald-600 font-medium capitalize">{activeCompany.status}</strong>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="outline" className="border-border bg-background">
                Fiscal Period: Q4-2026
              </Badge>
              <Badge variant="success">
                System Healthy
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
