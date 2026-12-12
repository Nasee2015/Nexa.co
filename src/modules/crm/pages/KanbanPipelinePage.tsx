import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { ArrowRight, Plus, UserCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { SelectInput } from "@/components/forms"
import { PageHeading } from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useToast } from "@/hooks/use-toast"
import { CrmSubNav } from "../components/CrmSubNav"
import { LeadDetailsDialog } from "../components/LeadDetailsDialog"
import { LeadFormDialog } from "../components/LeadFormDialog"
import type { LeadRecord } from "@/types/crm"

export const KanbanPipelinePage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { pipelines, stages, leads, staff, moveLeadStage } = useCrm()
  const { success, error: toastError } = useToast()

  const companyPipelines = React.useMemo(
    () =>
      pipelines.filter((p) => p.companyId === activeCompany.id && p.isActive),
    [pipelines, activeCompany.id]
  )
  const defaultPipeline =
    companyPipelines.find((p) => p.isDefault) ?? companyPipelines[0]

  const [selectedPipelineIdState, setSelectedPipelineIdState] = React.useState("")
  const selectedPipelineId = React.useMemo(
    () =>
      companyPipelines.some((p) => p.id === selectedPipelineIdState)
        ? selectedPipelineIdState
        : (defaultPipeline?.id ?? ""),
    [companyPipelines, selectedPipelineIdState, defaultPipeline?.id]
  )
  const [addStageId, setAddStageId] = React.useState<string | undefined>()
  const [isAddOpen, setIsAddOpen] = React.useState(false)
  const [editingLead, setEditingLead] = React.useState<LeadRecord | null>(null)
  const [detailsLead, setDetailsLead] = React.useState<LeadRecord | null>(null)

  const pipelineStages = React.useMemo(
    () =>
      stages
        .filter(
          (s) =>
            s.companyId === activeCompany.id &&
            s.pipelineId === selectedPipelineId
        )
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [stages, activeCompany.id, selectedPipelineId]
  )

  const pipelineLeads = React.useMemo(
    () =>
      leads.filter(
        (l) =>
          l.companyId === activeCompany.id &&
          l.pipelineId === selectedPipelineId
      ),
    [leads, activeCompany.id, selectedPipelineId]
  )

  const handleMove = (lead: LeadRecord, targetStageId: string) => {
    try {
      const targetStage = pipelineStages.find((s) => s.id === targetStageId)
      moveLeadStage(activeCompany.id, lead.id, targetStageId)
      success(
        "Stage Updated",
        `${lead.leadName} moved to ${targetStage?.name ?? "next stage"}.`
      )
    } catch (err) {
      toastError(
        "Stage Move Failed",
        err instanceof Error ? err.message : "Unable to move lead."
      )
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Kanban Pipeline"
        description={`Configurable visual pipeline stages for ${activeCompany.name}. Stage transitions automatically record stage history.`}
        breadcrumbs={[
          { label: "CRM", href: "/crm" },
          { label: "Kanban Pipeline" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-64">
              <SelectInput
                aria-label="Select pipeline"
                value={selectedPipelineId}
                onChange={(e) => setSelectedPipelineIdState(e.target.value)}
                options={companyPipelines.map((p) => ({
                  label: p.name,
                  value: p.id,
                }))}
              />
            </div>
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setAddStageId(pipelineStages[0]?.id)
                setEditingLead(null)
                setIsAddOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              <span>Add Lead</span>
            </Button>
          </div>
        }
      />

      <CrmSubNav />

      {/* Horizontal Scrollable Kanban Board */}
      <div className="flex gap-4 overflow-x-auto pb-4">
        {pipelineStages.map((stage, stageIdx) => {
          const stageLeads = pipelineLeads.filter((l) => l.stageId === stage.id)
          const nextStage = pipelineStages[stageIdx + 1]

          return (
            <div
              key={stage.id}
              className="flex w-72 shrink-0 flex-col rounded-lg border border-border bg-muted/30"
            >
              {/* Column Header */}
              <div className="flex items-center justify-between border-b border-border bg-card px-3.5 py-2.5 rounded-t-lg">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: stage.color }}
                  />
                  <span className="text-xs font-semibold text-foreground truncate">
                    {stage.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                    {stageLeads.length}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">
                    {stage.probability}%
                  </span>
                </div>
              </div>

              {/* Cards */}
              <div className="flex-1 space-y-2.5 p-2.5 min-h-[220px]">
                {stageLeads.length === 0 ? (
                  <div className="rounded border border-dashed border-border/80 p-4 text-center text-[11px] text-muted-foreground">
                    No leads in {stage.name}
                  </div>
                ) : (
                  stageLeads.map((lead) => {
                    const owner = staff.find((s) => s.id === lead.assignedTo)
                    return (
                      <div
                        key={lead.id}
                        className="rounded-md border border-border bg-card p-3 shadow-2xs space-y-2 hover:border-primary/50 transition-colors"
                      >
                        <div
                          onClick={() => setDetailsLead(lead)}
                          className="cursor-pointer space-y-1"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-semibold text-foreground leading-snug">
                              {lead.leadName}
                            </p>
                            <Badge
                              variant={
                                lead.priority === "Urgent"
                                  ? "destructive"
                                  : lead.priority === "High"
                                  ? "warning"
                                  : "outline"
                              }
                              className="text-[9px] px-1.5 py-0 shrink-0"
                            >
                              {lead.priority}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {lead.phone || lead.email}
                          </p>
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                            <span className="inline-flex items-center gap-1">
                              <UserCheck className="h-3 w-3" />
                              {owner?.name ?? "Unassigned"}
                            </span>
                            <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                              {lead.status}
                            </Badge>
                          </div>
                        </div>

                        {/* Stage Move Actions */}
                        <div className="flex items-center gap-1.5 border-t border-border/60 pt-2">
                          <select
                            aria-label={`Move ${lead.leadName} to stage`}
                            value={lead.stageId}
                            onChange={(e) => handleMove(lead, e.target.value)}
                            className="h-7 flex-1 rounded border border-input bg-background px-2 text-[11px]"
                          >
                            {pipelineStages.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.name}
                              </option>
                            ))}
                          </select>
                          {nextStage && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-[10px] gap-1"
                              onClick={() => handleMove(lead, nextStage.id)}
                              title={`Advance to ${nextStage.name}`}
                            >
                              <ArrowRight className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              <div className="p-2 border-t border-border/60">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full h-7 text-[11px] text-muted-foreground hover:text-foreground gap-1"
                  onClick={() => {
                    setAddStageId(stage.id)
                    setEditingLead(null)
                    setIsAddOpen(true)
                  }}
                >
                  <Plus className="h-3 w-3" />
                  Add to {stage.name}
                </Button>
              </div>
            </div>
          )
        })}
      </div>

      <LeadFormDialog
        open={isAddOpen || Boolean(editingLead)}
        onOpenChange={(open) => {
          if (!open) {
            setIsAddOpen(false)
            setEditingLead(null)
          }
        }}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        editingLead={editingLead}
        initialStageId={addStageId}
      />

      <LeadDetailsDialog
        lead={detailsLead}
        open={Boolean(detailsLead)}
        onOpenChange={(open) => {
          if (!open) setDetailsLead(null)
        }}
        onEdit={(lead) => setEditingLead(lead)}
      />
    </div>
  )
}
