import * as React from "react"
import { FormDialog } from "@/components/dialogs"
import {
  NumberInput,
  SelectInput,
  TextareaInput,
  TextInput,
} from "@/components/forms"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { usePerformance } from "@/hooks/use-performance"
import { useTasks } from "@/hooks/use-tasks"
import { useToast } from "@/hooks/use-toast"
import {
  calculateCommissionAmount,
  calculatePointsWithPenalties,
} from "@/services/performance"
import type { BonusType, PointTransactionType } from "@/types/performance"

export type ProposeIncentiveMode = "Points" | "Commission" | "Bonus"

export interface ProposeIncentiveDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyId: string
  companyName: string
  proposerId: string
  proposerName: string
  initialMode?: ProposeIncentiveMode
}

export const ProposeIncentiveDialog: React.FC<ProposeIncentiveDialogProps> = (
  props
) => {
  const formKey = `${props.companyId}-${props.initialMode ?? "Points"}-${props.open ? "1" : "0"}`
  return <ProposeIncentiveDialogInner key={formKey} {...props} />
}

const ProposeIncentiveDialogInner: React.FC<ProposeIncentiveDialogProps> = ({
  open,
  onOpenChange,
  companyId,
  companyName,
  proposerId,
  proposerName,
  initialMode = "Points",
}) => {
  const { staff } = useCrm()
  const { projects } = useDelivery()
  const { tasks, revisions } = useTasks()
  const {
    pointRules,
    commissionRules,
    bonusRules,
    creditPoints,
    proposeCommission,
    proposeBonus,
  } = usePerformance()
  const { success, error: toastError } = useToast()

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === companyId && s.isActiveMember),
    [staff, companyId]
  )
  const companyProjects = React.useMemo(
    () => projects.filter((p) => p.companyId === companyId),
    [projects, companyId]
  )
  const companyTasks = React.useMemo(
    () => tasks.filter((t) => t.companyId === companyId),
    [tasks, companyId]
  )
  const companyPointRules = React.useMemo(
    () => pointRules.filter((r) => r.companyId === companyId && r.isActive),
    [pointRules, companyId]
  )
  const companyCommRules = React.useMemo(
    () =>
      commissionRules.filter((r) => r.companyId === companyId && r.isActive),
    [commissionRules, companyId]
  )
  const companyBonusRules = React.useMemo(
    () => bonusRules.filter((r) => r.companyId === companyId && r.isActive),
    [bonusRules, companyId]
  )

  const [mode, setMode] = React.useState<ProposeIncentiveMode>(initialMode)
  const [membershipId, setMembershipId] = React.useState(
    companyStaff[0]?.id ?? ""
  )

  // Points state
  const [txType, setTxType] =
    React.useState<Exclude<PointTransactionType, "Reversal">>("Earned")
  const [selectedPointRuleId, setSelectedPointRuleId] = React.useState(
    companyPointRules[0]?.id ?? ""
  )
  const [selectedTaskId, setSelectedTaskId] = React.useState("")
  const [pointsValue, setPointsValue] = React.useState(
    String(companyPointRules[0]?.basePoints ?? 10)
  )

  // Commission state
  const [selectedCommRuleId, setSelectedCommRuleId] = React.useState(
    companyCommRules[0]?.id ?? ""
  )
  const [selectedProjectId, setSelectedProjectId] = React.useState(
    companyProjects[0]?.id ?? ""
  )
  const [commAmount, setCommAmount] = React.useState("250")

  // Bonus state
  const [bonusType, setBonusType] = React.useState<BonusType>("Special")
  const [selectedBonusRuleId, setSelectedBonusRuleId] = React.useState(
    companyBonusRules[0]?.id ?? ""
  )
  const [bonusAmount, setBonusAmount] = React.useState("150")
  const [reason, setReason] = React.useState("")
  const [errMsg, setErrMsg] = React.useState<string | undefined>()

  const applyRuleCalculation = (ruleId: string, tskId: string) => {
    const rule = companyPointRules.find((r) => r.id === ruleId)
    if (!rule) return
    const task = companyTasks.find((t) => t.id === tskId)
    const isLate = Boolean(
      task?.deadline &&
        Date.parse(task.completedAt ?? task.updatedAt) >
          Date.parse(task.deadline)
    )
    const revCount = task
      ? revisions.filter(
          (rev) => rev.companyId === companyId && rev.taskId === task.id
        ).length
      : 0

    const calc = calculatePointsWithPenalties({
      basePoints: rule.basePoints,
      latePenaltyEnabled: rule.latePenaltyEnabled,
      latePenaltyPercentage: rule.latePenaltyPercentage,
      isLate,
      revisionPenaltyEnabled: rule.revisionPenaltyEnabled,
      revisionPenaltyPoints: rule.revisionPenaltyPoints,
      revisionCount: revCount,
    })
    setPointsValue(String(calc))
  }

  const applyCommRuleCalculation = (ruleId: string, projId: string) => {
    const rule = companyCommRules.find((r) => r.id === ruleId)
    if (!rule) return
    const proj = companyProjects.find((p) => p.id === projId)
    const amt = calculateCommissionAmount({
      ruleType: rule.ruleType,
      rateValue: rule.rateValue,
      baseAmount: proj?.budget ?? 0,
    })
    setCommAmount(String(amt))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!membershipId) {
      setErrMsg("Select an active company employee.")
      return
    }
    if (!reason.trim()) {
      setErrMsg("Reason / calculation description is required.")
      return
    }

    try {
      if (mode === "Points") {
        const rule = companyPointRules.find((r) => r.id === selectedPointRuleId)
        const tx = creditPoints({
          companyId,
          membershipId,
          taskId: selectedTaskId || null,
          pointRuleId: rule?.id ?? null,
          transactionType: txType,
          points: Number.parseFloat(pointsValue || "0") || 0,
          reason,
          requireApproval: rule?.approvalRequired ?? true,
          proposerId,
          proposerName,
        })
        success(
          `Point Transaction ${tx.status}`,
          `${tx.points > 0 ? `+${tx.points}` : tx.points} pts recorded (${tx.status}).`
        )
      } else if (mode === "Commission") {
        const amt = Number.parseFloat(commAmount || "0") || 0
        proposeCommission({
          companyId,
          membershipId,
          ruleId: selectedCommRuleId || null,
          projectId: selectedProjectId || null,
          taskId: selectedTaskId || null,
          amount: amt,
          calculationDetails: reason,
          proposerId,
          proposerName,
        })
        success(
          "Commission Proposed",
          `$${amt.toLocaleString()} submitted for authorized approval.`
        )
      } else {
        const amt = Number.parseFloat(bonusAmount || "0") || 0
        proposeBonus({
          companyId,
          membershipId,
          ruleId: selectedBonusRuleId || null,
          bonusType,
          amount: amt,
          reason,
          periodMonth: new Date().toISOString().slice(0, 7) + "-01",
          proposerId,
          proposerName,
        })
        success(
          "Bonus Proposed",
          `$${amt.toLocaleString()} ${bonusType} bonus submitted for approval.`
        )
      }
      onOpenChange(false)
    } catch (err) {
      toastError(
        "Proposal Failed",
        err instanceof Error ? err.message : "Unable to propose incentive."
      )
    }
  }

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Propose Incentive / Points (${companyName})`}
      description="Authorized approvers (other than the proposer or recipient) must approve before monetary payout or leaderboard ranking."
      submitLabel={`Submit ${mode}`}
      onSubmit={handleSubmit}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SelectInput
          label="Incentive Type"
          value={mode}
          onChange={(e) => setMode(e.target.value as ProposeIncentiveMode)}
          options={[
            { label: "Performance Points", value: "Points" },
            { label: "Commission Award (USD)", value: "Commission" },
            { label: "Employee Bonus (USD)", value: "Bonus" },
          ]}
        />

        <SelectInput
          label="Recipient Employee"
          required
          value={membershipId}
          onChange={(e) => setMembershipId(e.target.value)}
          options={companyStaff.map((s) => ({
            label: `${s.name} (${s.role})`,
            value: s.id,
          }))}
        />

        {mode === "Points" && (
          <>
            <SelectInput
              label="Transaction Type"
              value={txType}
              onChange={(e) =>
                setTxType(
                  e.target.value as Exclude<PointTransactionType, "Reversal">
                )
              }
              options={[
                { label: "Earned (Task Credit)", value: "Earned" },
                { label: "Bonus Points", value: "Bonus Points" },
                { label: "Adjustment", value: "Adjustment" },
                { label: "Deduction", value: "Deduction" },
              ]}
            />
            <SelectInput
              label="Point Rule"
              value={selectedPointRuleId}
              onChange={(e) => {
                setSelectedPointRuleId(e.target.value)
                applyRuleCalculation(e.target.value, selectedTaskId)
              }}
              placeholder="Custom points"
              options={companyPointRules.map((r) => ({
                label: `${r.taskType} (${r.basePoints} pts)`,
                value: r.id,
              }))}
            />
            <SelectInput
              label="Related Task (Idempotency Protected)"
              value={selectedTaskId}
              onChange={(e) => {
                setSelectedTaskId(e.target.value)
                applyRuleCalculation(selectedPointRuleId, e.target.value)
              }}
              placeholder="None (manual points)"
              options={companyTasks.map((t) => ({
                label: t.title,
                value: t.id,
              }))}
            />
            <NumberInput
              label="Points (After Penalties)"
              step="0.5"
              value={pointsValue}
              onChange={(e) => setPointsValue(e.target.value)}
            />
          </>
        )}

        {mode === "Commission" && (
          <>
            <SelectInput
              label="Commission Rule"
              value={selectedCommRuleId}
              onChange={(e) => {
                setSelectedCommRuleId(e.target.value)
                applyCommRuleCalculation(e.target.value, selectedProjectId)
              }}
              placeholder="Custom commission"
              options={companyCommRules.map((r) => ({
                label: `${r.name} (${r.ruleType})`,
                value: r.id,
              }))}
            />
            <SelectInput
              label="Related Project"
              value={selectedProjectId}
              onChange={(e) => {
                setSelectedProjectId(e.target.value)
                applyCommRuleCalculation(selectedCommRuleId, e.target.value)
              }}
              placeholder="Optional project"
              options={companyProjects.map((p) => ({
                label: `${p.projectCode} — ${p.projectName}`,
                value: p.id,
              }))}
            />
            <NumberInput
              label="Commission Amount (USD)"
              min="0"
              step="10"
              value={commAmount}
              onChange={(e) => setCommAmount(e.target.value)}
              containerClassName="sm:col-span-2"
            />
          </>
        )}

        {mode === "Bonus" && (
          <>
            <SelectInput
              label="Bonus Rule"
              value={selectedBonusRuleId}
              onChange={(e) => {
                setSelectedBonusRuleId(e.target.value)
                const br = companyBonusRules.find(
                  (b) => b.id === e.target.value
                )
                if (br) {
                  setBonusType(br.bonusType)
                  setBonusAmount(String(br.defaultAmount))
                }
              }}
              placeholder="Custom award"
              options={companyBonusRules.map((b) => ({
                label: `${b.name} ($${b.defaultAmount})`,
                value: b.id,
              }))}
            />
            <SelectInput
              label="Bonus Category"
              value={bonusType}
              onChange={(e) => setBonusType(e.target.value as BonusType)}
              options={[
                { label: "Performance", value: "Performance" },
                { label: "Monthly", value: "Monthly" },
                { label: "Target Achievement", value: "Target Achievement" },
                { label: "Special", value: "Special" },
              ]}
            />
            <TextInput
              label="Bonus Amount (USD)"
              type="number"
              min="1"
              step="10"
              value={bonusAmount}
              onChange={(e) => setBonusAmount(e.target.value)}
              containerClassName="sm:col-span-2"
            />
          </>
        )}
      </div>

      <TextareaInput
        label={
          mode === "Commission"
            ? "Calculation Details & Justification"
            : "Reason / Achievement Notes"
        }
        required
        placeholder="Explain calculation basis, target achieved, or task deliverables..."
        value={reason}
        onChange={(e) => {
          setReason(e.target.value)
          if (errMsg) setErrMsg(undefined)
        }}
        error={errMsg}
      />
    </FormDialog>
  )
}
