import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  ArrowRight,
  CheckCircle2,
  GitMerge,
  History,
  Lock,
  Play,
  ShieldCheck,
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
import { canAdvanceWorkflowInstance } from "@/services/tasks"
import { cn } from "@/lib/utils"
import { TaskSubNav } from "../components/TaskSubNav"

export const WorkflowEnginePage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const { projects } = useDelivery()
  const {
    workflowTemplates,
    workflowSteps,
    workflowInstances,
    workflowHistory,
    tasks,
    approvals,
    startWorkflowInstance,
    advanceWorkflowInstance,
  } = useTasks()
  const { success, error: toastError } = useToast()

  const companyTemplates = React.useMemo(
    () =>
      workflowTemplates.filter(
        (t) => t.companyId === activeCompany.id && t.isActive
      ),
    [workflowTemplates, activeCompany.id]
  )
  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === activeCompany.id),
    [projects, activeCompany.id]
  )
  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )
  const companyInstances = React.useMemo(
    () => workflowInstances.filter((w) => w.companyId === activeCompany.id),
    [workflowInstances, activeCompany.id]
  )

  const [selectedTemplateId, setSelectedTemplateId] = React.useState("")
  const [selectedProjectId, setSelectedProjectId] = React.useState("")
  const [selectedAssigneeId, setSelectedAssigneeId] = React.useState("")

  const effTemplateId = companyTemplates.some((t) => t.id === selectedTemplateId)
    ? selectedTemplateId
    : (companyTemplates[0]?.id ?? "")
  const effProjectId = companyProjects.some((p) => p.id === selectedProjectId)
    ? selectedProjectId
    : (companyProjects[0]?.id ?? "")

  const handleLaunchWorkflow = (e: React.FormEvent) => {
    e.preventDefault()
    if (!effTemplateId || !effProjectId) return
    try {
      const inst = startWorkflowInstance({
        companyId: activeCompany.id,
        projectId: effProjectId,
        templateId: effTemplateId,
        initialAssigneeId: selectedAssigneeId || null,
      })
      success(
        "Workflow Launched",
        `Generated sequential tasks & dependencies for instance ${inst.id}.`
      )
    } catch (err) {
      toastError(
        "Launch Failed",
        err instanceof Error ? err.message : "Unable to start workflow."
      )
    }
  }

  const handleAdvance = (instanceId: string) => {
    try {
      advanceWorkflowInstance(activeCompany.id, instanceId, "Manual")
      success(
        "Workflow Advanced",
        "Authorized workflow step transition recorded."
      )
    } catch (err) {
      toastError(
        "Progression Blocked",
        err instanceof Error ? err.message : "Current step not cleared."
      )
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Configurable Workflow Engine"
        description={`Define sequential multi-stage pipelines, approval gates, dependencies, and authorized manual/automatic step transitions for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Tasks", href: "/tasks" },
          { label: "Workflow Engine" },
        ]}
      />

      <TaskSubNav />

      {/* Launch Workflow Instance */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Launch Workflow on Project</CardTitle>
          <CardDescription>
            Creates ordered tasks with dependencies and optional manual or
            authorized automatic transitions
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleLaunchWorkflow}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end"
          >
            <SelectInput
              label="Workflow Template"
              value={effTemplateId}
              onChange={(e) => setSelectedTemplateId(e.target.value)}
              options={companyTemplates.map((t) => ({
                label: t.name,
                value: t.id,
              }))}
            />
            <SelectInput
              label="Target Project"
              value={effProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              options={companyProjects.map((p) => ({
                label: `${p.projectCode} — ${p.projectName}`,
                value: p.id,
              }))}
            />
            <SelectInput
              label="Step 1 Assignee (Optional)"
              value={selectedAssigneeId}
              onChange={(e) => setSelectedAssigneeId(e.target.value)}
              placeholder="Assign manually later"
              options={companyStaff.map((s) => ({
                label: `${s.name} (${s.role})`,
                value: s.id,
              }))}
            />
            <Button
              type="submit"
              size="sm"
              disabled={!effTemplateId || !effProjectId}
              className="gap-1.5"
            >
              <Play className="h-4 w-4" />
              <span>Start Workflow</span>
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Active Workflow Instances */}
      <div className="space-y-4">
        <h3 className="text-sm font-semibold text-foreground">
          Active Workflow Instances ({companyInstances.length})
        </h3>
        {companyInstances.length === 0 ? (
          <Card>
            <CardContent className="py-8">
              <EmptyState
                icon={GitMerge}
                title="No active workflow instances"
                description="Use the launcher above to instantiate a template on a project."
              />
            </CardContent>
          </Card>
        ) : (
          companyInstances.map((inst) => {
            const tpl = companyTemplates.find((t) => t.id === inst.templateId)
            const proj = companyProjects.find((p) => p.id === inst.projectId)
            const steps = workflowSteps
              .filter(
                (s) =>
                  s.companyId === activeCompany.id &&
                  s.templateId === inst.templateId
              )
              .sort((a, b) => a.stepOrder - b.stepOrder)
            const advanceCheck = canAdvanceWorkflowInstance({
              instance: inst,
              steps: workflowSteps,
              tasks,
              approvals,
            })
            const instHist = workflowHistory.filter(
              (h) =>
                h.companyId === activeCompany.id &&
                h.workflowInstanceId === inst.id
            )

            return (
              <Card key={inst.id}>
                <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base">
                        {tpl?.name ?? "Workflow"}
                      </CardTitle>
                      <Badge variant="secondary">{inst.status}</Badge>
                    </div>
                    <CardDescription>
                      Project: {proj?.projectCode} — {proj?.projectName}
                    </CardDescription>
                  </div>
                  {inst.status !== "Completed" && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleAdvance(inst.id)}
                    >
                      Advance Step (Manual)
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {steps.map((step, idx) => {
                      const isCurrent = inst.currentStepId === step.id
                      const stepTask = tasks.find(
                        (t) =>
                          t.workflowInstanceId === inst.id &&
                          t.workflowStepId === step.id
                      )
                      const done =
                        inst.status === "Completed" ||
                        stepTask?.status === "Completed"
                      return (
                        <React.Fragment key={step.id}>
                          <div
                            className={cn(
                              "flex shrink-0 flex-col gap-1 rounded-md border px-3 py-2 text-xs min-w-36",
                              done
                                ? "border-emerald-500/40 bg-emerald-500/10"
                                : isCurrent
                                  ? "border-primary bg-primary/5"
                                  : "border-border bg-muted/20"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold">
                                {step.stepOrder}. {step.stepName}
                              </span>
                              {step.requiresApproval && (
                                <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />
                              )}
                            </div>
                            <span className="text-[11px] text-muted-foreground">
                              {stepTask
                                ? `Task: ${stepTask.status}`
                                : step.autoAdvanceOnComplete
                                  ? "Auto-advance step"
                                  : "Manual progression"}
                            </span>
                          </div>
                          {idx < steps.length - 1 && (
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          )}
                        </React.Fragment>
                      )
                    })}
                  </div>

                  {!advanceCheck.allowed && inst.status !== "Completed" && (
                    <div className="flex items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>{advanceCheck.reason}</span>
                    </div>
                  )}

                  {instHist.length > 0 && (
                    <div className="space-y-1 border-t border-border pt-3 text-[11px] text-muted-foreground">
                      <p className="font-semibold text-foreground flex items-center gap-1">
                        <History className="h-3 w-3" /> Workflow History:
                      </p>
                      {instHist.slice(0, 4).map((h) => (
                        <p key={h.id}>
                          • [{h.transitionMode}] {h.notes} ({h.actorName})
                        </p>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })
        )}
      </div>

      {/* Configurable Workflow Templates Catalog */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Configured Workflow Templates ({companyTemplates.length})
          </CardTitle>
          <CardDescription>
            Database-backed workflow definitions supporting sequential steps,
            approval gates, and dependencies
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {companyTemplates.map((tpl) => {
            const steps = workflowSteps
              .filter(
                (s) =>
                  s.companyId === activeCompany.id && s.templateId === tpl.id
              )
              .sort((a, b) => a.stepOrder - b.stepOrder)
            return (
              <div
                key={tpl.id}
                className="rounded-lg border border-border p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {tpl.name}
                    </p>
                    <p className="text-muted-foreground">{tpl.description}</p>
                  </div>
                  <Badge variant="outline">
                    {tpl.autoAdvanceEnabled
                      ? "Auto-Advance Enabled"
                      : "Manual Gate Progression"}
                  </Badge>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {steps.map((s, idx) => (
                    <React.Fragment key={s.id}>
                      <Badge variant="secondary" className="gap-1">
                        {s.requiresApproval && (
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                        )}
                        {s.stepOrder}. {s.stepName}
                      </Badge>
                      {idx < steps.length - 1 && (
                        <ArrowRight className="h-3 w-3 text-muted-foreground" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}
