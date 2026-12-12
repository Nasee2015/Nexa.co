import * as React from "react"
import { FormDialog } from "@/components/dialogs"
import {
  CheckboxInput,
  NumberInput,
  SelectInput,
  TextInput,
} from "@/components/forms"
import { useDelivery } from "@/hooks/use-delivery"
import { usePerformance } from "@/hooks/use-performance"
import { useToast } from "@/hooks/use-toast"
import type { PointRuleRecord } from "@/types/performance"

export interface PointRuleDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  companyName: string
  editingRule?: PointRuleRecord | null
}

export const PointRuleDialog: React.FC<PointRuleDialogProps> = (props) => {
  const formKey = `${props.companyId}-${props.editingRule?.id ?? "new"}-${props.open ? "1" : "0"}`
  return <PointRuleDialogInner key={formKey} {...props} />
}

const PointRuleDialogInner: React.FC<PointRuleDialogProps> = ({
  open,
  onOpenChange,
  companyId,
  companyName,
  editingRule = null,
}) => {
  const { services } = useDelivery()
  const { savePointRule } = usePerformance()
  const { success, error: toastError } = useToast()

  const companyServices = React.useMemo(
    () => services.filter((s) => s.companyId === companyId),
    [services, companyId]
  )

  const [taskType, setTaskType] = React.useState(editingRule?.taskType ?? "")
  const [serviceId, setServiceId] = React.useState(
    editingRule?.serviceId ?? ""
  )
  const [basePoints, setBasePoints] = React.useState(
    editingRule ? String(editingRule.basePoints) : "10"
  )
  const [latePenaltyEnabled, setLatePenaltyEnabled] = React.useState(
    editingRule?.latePenaltyEnabled ?? true
  )
  const [latePenaltyPercentage, setLatePenaltyPercentage] = React.useState(
    editingRule ? String(editingRule.latePenaltyPercentage) : "15"
  )
  const [revisionPenaltyEnabled, setRevisionPenaltyEnabled] = React.useState(
    editingRule?.revisionPenaltyEnabled ?? true
  )
  const [revisionPenaltyPoints, setRevisionPenaltyPoints] = React.useState(
    editingRule ? String(editingRule.revisionPenaltyPoints) : "2"
  )
  const [approvalRequired, setApprovalRequired] = React.useState(
    editingRule?.approvalRequired ?? true
  )
  const [isActive, setIsActive] = React.useState(editingRule?.isActive ?? true)
  const [errMsg, setErrMsg] = React.useState<string | undefined>()

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!taskType.trim()) {
      setErrMsg("Task or rule category is required.")
      return
    }

    try {
      const saved = savePointRule({
        id: editingRule?.id,
        companyId,
        serviceId: serviceId || null,
        taskType,
        basePoints: Number.parseFloat(basePoints || "0") || 0,
        latePenaltyEnabled,
        latePenaltyPercentage:
          Number.parseFloat(latePenaltyPercentage || "0") || 0,
        revisionPenaltyEnabled,
        revisionPenaltyPoints:
          Number.parseFloat(revisionPenaltyPoints || "0") || 0,
        approvalRequired,
        isActive,
      })
      onOpenChange(false)
      success(
        editingRule ? "Point Rule Updated" : "Point Rule Created",
        `${saved.taskType} (${saved.basePoints} pts) saved for ${companyName}.`
      )
    } catch (err) {
      toastError(
        "Unable to save rule",
        err instanceof Error ? err.message : "Rule save failed."
      )
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        editingRule
          ? `Edit Point Rule: ${editingRule.taskType}`
          : "Configure Point Rule"
      }
      description={`Configurable company rule for ${companyName}. Sample rules do not lock future adjustments.`}
      submitLabel={editingRule ? "Save Rule" : "Create Rule"}
      onSubmit={handleSubmit}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextInput
          label="Task / Activity Name"
          required
          placeholder="e.g., Video Editing, Script Writing"
          value={taskType}
          onChange={(e) => {
            setTaskType(e.target.value)
            if (errMsg) setErrMsg(undefined)
          }}
          error={errMsg}
        />

        <NumberInput
          label="Base Points"
          min="0"
          step="1"
          value={basePoints}
          onChange={(e) => setBasePoints(e.target.value)}
        />

        <SelectInput
          label="Linked Service (Optional)"
          value={serviceId}
          onChange={(e) => setServiceId(e.target.value)}
          placeholder="Applies by task type"
          options={companyServices.map((s) => ({
            label: s.serviceName,
            value: s.id,
          }))}
          containerClassName="sm:col-span-2"
        />

        <NumberInput
          label="Late Penalty (%)"
          min="0"
          max="100"
          step="1"
          value={latePenaltyPercentage}
          onChange={(e) => setLatePenaltyPercentage(e.target.value)}
        />

        <NumberInput
          label="Revision Penalty (Points / Revision)"
          min="0"
          step="1"
          value={revisionPenaltyPoints}
          onChange={(e) => setRevisionPenaltyPoints(e.target.value)}
        />
      </div>

      <div className="space-y-2 pt-1">
        <CheckboxInput
          label="Apply late penalty when completed after deadline"
          checked={latePenaltyEnabled}
          onChange={(e) => setLatePenaltyEnabled(e.target.checked)}
        />
        <CheckboxInput
          label="Apply revision deduction per manager revision request"
          checked={revisionPenaltyEnabled}
          onChange={(e) => setRevisionPenaltyEnabled(e.target.checked)}
        />
        <CheckboxInput
          label="Require manager/approver sign-off before points count on leaderboard"
          checked={approvalRequired}
          onChange={(e) => setApprovalRequired(e.target.checked)}
        />
        <CheckboxInput
          label="Rule is active"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
        />
      </div>
    </FormDialog>
  )
}
