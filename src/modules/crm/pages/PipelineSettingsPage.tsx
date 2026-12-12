import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { GitBranch, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { PageHeading } from "@/components/common"
import { FormDialog } from "@/components/dialogs"
import {
  CheckboxInput,
  NumberInput,
  TextareaInput,
  TextInput,
} from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useToast } from "@/hooks/use-toast"
import { CrmSubNav } from "../components/CrmSubNav"

export const PipelineSettingsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { pipelines, stages, createPipeline, addPipelineStage } = useCrm()
  const { success, error: toastError } = useToast()

  const companyPipelines = pipelines.filter(
    (p) => p.companyId === activeCompany.id
  )

  const [isPipelineModalOpen, setIsPipelineModalOpen] = React.useState(false)
  const [pipelineName, setPipelineName] = React.useState("")
  const [pipelineDesc, setPipelineDesc] = React.useState("")
  const [isDefault, setIsDefault] = React.useState(false)

  const [stageTargetPipelineId, setStageTargetPipelineId] = React.useState<
    string | null
  >(null)
  const [stageName, setStageName] = React.useState("")
  const [stageColor, setStageColor] = React.useState("#3b82f6")
  const [stageProb, setStageProb] = React.useState("50")
  const [isWonStage, setIsWonStage] = React.useState(false)
  const [isLostStage, setIsLostStage] = React.useState(false)

  const handleCreatePipeline = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!pipelineName.trim()) {
      toastError("Validation failed", "Pipeline name is required.")
      return
    }
    createPipeline({
      companyId: activeCompany.id,
      name: pipelineName,
      description: pipelineDesc,
      isDefault,
    })
    setIsPipelineModalOpen(false)
    setPipelineName("")
    setPipelineDesc("")
    setIsDefault(false)
    success("Pipeline Created", "Configurable pipeline added for company.")
  }

  const handleAddStage = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!stageTargetPipelineId || !stageName.trim()) {
      toastError("Validation failed", "Stage name is required.")
      return
    }
    if (isWonStage && isLostStage) {
      toastError(
        "Invalid stage flags",
        "A stage cannot be both Won and Lost simultaneously."
      )
      return
    }

    addPipelineStage({
      companyId: activeCompany.id,
      pipelineId: stageTargetPipelineId,
      name: stageName,
      color: stageColor,
      probability: Number(stageProb) || 0,
      isWonStage,
      isLostStage,
    })
    setStageTargetPipelineId(null)
    setStageName("")
    setStageProb("50")
    setIsWonStage(false)
    setIsLostStage(false)
    success("Stage Added", "Pipeline stage saved cleanly.")
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Configurable Pipeline Settings"
        description={`Define custom sales, admissions, or counselling pipelines and stage probabilities for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "CRM", href: "/crm" },
          { label: "Pipeline Settings" },
        ]}
        actions={
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => setIsPipelineModalOpen(true)}
          >
            <Plus className="h-4 w-4" />
            New Pipeline
          </Button>
        }
      />

      <CrmSubNav />

      <div className="space-y-6">
        {companyPipelines.map((pipeline) => {
          const pStages = stages
            .filter(
              (s) =>
                s.pipelineId === pipeline.id &&
                s.companyId === activeCompany.id
            )
            .sort((a, b) => a.sortOrder - b.sortOrder)

          return (
            <Card key={pipeline.id}>
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base font-semibold">
                      {pipeline.name}
                    </CardTitle>
                    {pipeline.isDefault && (
                      <Badge variant="success" className="text-[10px]">
                        Default
                      </Badge>
                    )}
                  </div>
                  <CardDescription>{pipeline.description}</CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => setStageTargetPipelineId(pipeline.id)}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Stage
                </Button>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {pStages.map((stage) => (
                    <div
                      key={stage.id}
                      className="rounded-md border border-border bg-muted/20 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full"
                          style={{ backgroundColor: stage.color }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">
                            {stage.sortOrder}. {stage.name}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Prob: {stage.probability}%
                          </p>
                        </div>
                      </div>
                      {stage.isWonStage && (
                        <Badge variant="success" className="text-[9px]">
                          Won
                        </Badge>
                      )}
                      {stage.isLostStage && (
                        <Badge variant="destructive" className="text-[9px]">
                          Lost
                        </Badge>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Create Pipeline Dialog */}
      <FormDialog
        open={isPipelineModalOpen}
        onOpenChange={setIsPipelineModalOpen}
        title="Create Configurable Pipeline"
        description={`Add a new pipeline record for ${activeCompany.name}.`}
        submitLabel="Create Pipeline"
        onSubmit={handleCreatePipeline}
      >
        <TextInput
          label="Pipeline Name"
          required
          placeholder="e.g., Enterprise Partner Pipeline"
          value={pipelineName}
          onChange={(e) => setPipelineName(e.target.value)}
        />
        <TextareaInput
          label="Description"
          placeholder="Describe intended enquiries and conversion goal..."
          value={pipelineDesc}
          onChange={(e) => setPipelineDesc(e.target.value)}
        />
        <CheckboxInput
          label="Set as Default Company Pipeline"
          checked={isDefault}
          onCheckedChange={setIsDefault}
        />
      </FormDialog>

      {/* Add Stage Dialog */}
      <FormDialog
        open={Boolean(stageTargetPipelineId)}
        onOpenChange={(open) => {
          if (!open) setStageTargetPipelineId(null)
        }}
        title="Add Pipeline Stage"
        description="Configure stage name, win probability, color, and outcome type."
        submitLabel="Add Stage"
        onSubmit={handleAddStage}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextInput
            label="Stage Name"
            required
            placeholder="e.g., Proposal Reviewed"
            value={stageName}
            onChange={(e) => setStageName(e.target.value)}
          />
          <NumberInput
            label="Win Probability (%)"
            min={0}
            max={100}
            value={stageProb}
            onChange={(e) => setStageProb(e.target.value)}
          />
          <TextInput
            label="Stage Hex Color"
            value={stageColor}
            onChange={(e) => setStageColor(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-6 pt-2">
          <CheckboxInput
            label="Won Stage"
            checked={isWonStage}
            onCheckedChange={(v) => {
              setIsWonStage(v)
              if (v) setIsLostStage(false)
            }}
          />
          <CheckboxInput
            label="Lost Stage"
            checked={isLostStage}
            onCheckedChange={(v) => {
              setIsLostStage(v)
              if (v) setIsWonStage(false)
            }}
          />
        </div>
      </FormDialog>
    </div>
  )
}
