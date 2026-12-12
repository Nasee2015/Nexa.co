import * as React from "react"
import {
  initialBonusRecords,
  initialBonusRules,
  initialCommissionRecords,
  initialCommissionRules,
  initialIncentiveApprovals,
  initialLeaderboardConfigs,
  initialPerformanceSnapshots,
  initialPointRules,
  initialPointTransactions,
} from "@/config/performance-demo"
import { useCrm } from "@/hooks/use-crm"
import type {
  BonusRecord,
  CommissionRecord,
  IncentiveApprovalDecision,
  IncentiveApprovalRecord,
  IncentiveEntityType,
  LeaderboardConfigRecord,
  PointRuleRecord,
  PointTransactionRecord,
} from "@/types/performance"
import {
  type CreditPointsInput,
  PerformanceContext,
  type PerformanceContextValue,
  type ProposeBonusInput,
  type ProposeCommissionInput,
  type SavePointRuleInput,
} from "./performance-context"

export interface PerformanceProviderProps {
  children: React.ReactNode
}

export const PerformanceProvider: React.FC<PerformanceProviderProps> = ({
  children,
}) => {
  const { staff } = useCrm()

  const [pointRules, setPointRules] =
    React.useState<PointRuleRecord[]>(initialPointRules)
  const [pointTransactions, setPointTransactions] = React.useState<
    PointTransactionRecord[]
  >(initialPointTransactions)
  const [snapshots] = React.useState(initialPerformanceSnapshots)
  const [leaderboardConfigs, setLeaderboardConfigs] = React.useState<
    LeaderboardConfigRecord[]
  >(initialLeaderboardConfigs)
  const [commissionRules] = React.useState(initialCommissionRules)
  const [commissionRecords, setCommissionRecords] = React.useState<
    CommissionRecord[]
  >(initialCommissionRecords)
  const [bonusRules] = React.useState(initialBonusRules)
  const [bonusRecords, setBonusRecords] =
    React.useState<BonusRecord[]>(initialBonusRecords)
  const [incentiveApprovals, setIncentiveApprovals] = React.useState<
    IncentiveApprovalRecord[]
  >(initialIncentiveApprovals)

  const assertActiveMember = React.useCallback(
    (companyId: string, membershipId: string) => {
      const ok = staff.some(
        (m) =>
          m.id === membershipId && m.companyId === companyId && m.isActiveMember
      )
      if (!ok) {
        throw new Error(
          "Selected employee does not hold an active membership in the active company."
        )
      }
    },
    [staff]
  )

  const savePointRule = React.useCallback(
    (input: SavePointRuleInput): PointRuleRecord => {
      const now = new Date().toISOString()
      if (input.id) {
        const existing = pointRules.find(
          (r) => r.id === input.id && r.companyId === input.companyId
        )
        if (!existing) {
          throw new Error("Point rule not found in active company.")
        }
        const updated: PointRuleRecord = {
          ...existing,
          serviceId: input.serviceId ?? null,
          taskType: input.taskType.trim(),
          basePoints: Math.max(0, input.basePoints),
          latePenaltyEnabled: input.latePenaltyEnabled,
          latePenaltyPercentage: Math.min(
            100,
            Math.max(0, input.latePenaltyPercentage)
          ),
          revisionPenaltyEnabled: input.revisionPenaltyEnabled,
          revisionPenaltyPoints: Math.max(0, input.revisionPenaltyPoints),
          approvalRequired: input.approvalRequired,
          isActive: input.isActive,
          updatedAt: now,
        }
        setPointRules((prev) =>
          prev.map((r) => (r.id === updated.id ? updated : r))
        )
        return updated
      }

      const created: PointRuleRecord = {
        id: `pr-${Date.now().toString(36)}`,
        companyId: input.companyId,
        serviceId: input.serviceId ?? null,
        taskType: input.taskType.trim(),
        basePoints: Math.max(0, input.basePoints),
        latePenaltyEnabled: input.latePenaltyEnabled,
        latePenaltyPercentage: Math.min(
          100,
          Math.max(0, input.latePenaltyPercentage)
        ),
        revisionPenaltyEnabled: input.revisionPenaltyEnabled,
        revisionPenaltyPoints: Math.max(0, input.revisionPenaltyPoints),
        approvalRequired: input.approvalRequired,
        isActive: input.isActive,
        createdAt: now,
        updatedAt: now,
      }
      setPointRules((prev) => [created, ...prev])
      return created
    },
    [pointRules]
  )

  const creditPoints = React.useCallback(
    (input: CreditPointsInput): PointTransactionRecord => {
      assertActiveMember(input.companyId, input.membershipId)

      if (input.taskId && input.transactionType === "Earned") {
        const duplicate = pointTransactions.some(
          (tx) =>
            tx.companyId === input.companyId &&
            tx.taskId === input.taskId &&
            tx.membershipId === input.membershipId &&
            tx.transactionType === "Earned" &&
            (tx.status === "Pending" || tx.status === "Approved")
        )
        if (duplicate) {
          throw new Error(
            "Duplicate credit blocked: points already credited for this employee on this task."
          )
        }
      }

      const now = new Date().toISOString()
      const txId = `ptx-${Date.now().toString(36)}`
      const signedPoints =
        input.transactionType === "Deduction"
          ? -Math.abs(input.points)
          : input.points

      const created: PointTransactionRecord = {
        id: txId,
        companyId: input.companyId,
        membershipId: input.membershipId,
        taskId: input.taskId ?? null,
        pointRuleId: input.pointRuleId ?? null,
        reversedTransactionId: null,
        idempotencyKey: input.taskId
          ? `task:${input.taskId}:member:${input.membershipId}`
          : null,
        transactionType: input.transactionType,
        points: signedPoints,
        status: input.requireApproval ? "Pending" : "Approved",
        reason: input.reason.trim(),
        createdBy: input.proposerId,
        createdByName: input.proposerName,
        approvedBy: input.requireApproval ? null : input.proposerId,
        approvedByName: input.requireApproval ? null : input.proposerName,
        createdAt: now,
        approvedAt: input.requireApproval ? null : now,
      }

      setPointTransactions((prev) => [created, ...prev])

      if (input.requireApproval) {
        setIncentiveApprovals((prev) => [
          {
            id: `ia-${Date.now().toString(36)}`,
            companyId: input.companyId,
            entityType: "PointTransaction",
            entityId: txId,
            membershipId: input.membershipId,
            proposedBy: input.proposerId,
            proposedByName: input.proposerName,
            approverId: null,
            approverName: null,
            decision: "Pending",
            comments: "",
            decidedAt: null,
            createdAt: now,
          },
          ...prev,
        ])
      }

      return created
    },
    [pointTransactions, assertActiveMember]
  )

  const reversePointTransaction = React.useCallback(
    (params: {
      companyId: string
      transactionId: string
      reason: string
      actorId: string
      actorName: string
    }): PointTransactionRecord => {
      const orig = pointTransactions.find(
        (tx) =>
          tx.id === params.transactionId && tx.companyId === params.companyId
      )
      if (!orig) {
        throw new Error("Point transaction not found in active company.")
      }
      if (orig.status === "Reversed") {
        throw new Error("Transaction has already been reversed.")
      }
      if (orig.status !== "Approved") {
        throw new Error(
          "Only Approved transactions may be reversed; reject Pending items instead."
        )
      }

      const now = new Date().toISOString()
      const reversalTx: PointTransactionRecord = {
        id: `ptx-rev-${Date.now().toString(36)}`,
        companyId: params.companyId,
        membershipId: orig.membershipId,
        taskId: orig.taskId,
        pointRuleId: orig.pointRuleId,
        reversedTransactionId: orig.id,
        idempotencyKey: null,
        transactionType: "Reversal",
        points: -1 * orig.points,
        status: "Approved",
        reason:
          params.reason.trim() || `Reversal of ${orig.id} (${orig.reason})`,
        createdBy: params.actorId,
        createdByName: params.actorName,
        approvedBy: params.actorId,
        approvedByName: params.actorName,
        createdAt: now,
        approvedAt: now,
      }

      setPointTransactions((prev) => [
        reversalTx,
        ...prev.map((tx) =>
          tx.id === orig.id ? { ...tx, status: "Reversed" as const } : tx
        ),
      ])

      return reversalTx
    },
    [pointTransactions]
  )

  const proposeCommission = React.useCallback(
    (input: ProposeCommissionInput): CommissionRecord => {
      assertActiveMember(input.companyId, input.membershipId)
      const now = new Date().toISOString()
      const id = `comm-${Date.now().toString(36)}`
      const created: CommissionRecord = {
        id,
        companyId: input.companyId,
        membershipId: input.membershipId,
        ruleId: input.ruleId ?? null,
        projectId: input.projectId ?? null,
        taskId: input.taskId ?? null,
        amount: Math.max(0, input.amount),
        currency: "USD",
        calculationDetails: input.calculationDetails.trim(),
        idempotencyKey: null,
        status: "Pending Approval",
        proposedBy: input.proposerId,
        proposedByName: input.proposerName,
        approvedBy: null,
        approvedByName: null,
        approvedAt: null,
        payrollRunId: null,
        paymentReferenceId: null,
        paidAt: null,
        createdAt: now,
        updatedAt: now,
      }

      setCommissionRecords((prev) => [created, ...prev])
      setIncentiveApprovals((prev) => [
        {
          id: `ia-${Date.now().toString(36)}`,
          companyId: input.companyId,
          entityType: "Commission",
          entityId: id,
          membershipId: input.membershipId,
          proposedBy: input.proposerId,
          proposedByName: input.proposerName,
          approverId: null,
          approverName: null,
          decision: "Pending",
          comments: "",
          decidedAt: null,
          createdAt: now,
        },
        ...prev,
      ])

      return created
    },
    [assertActiveMember]
  )

  const proposeBonus = React.useCallback(
    (input: ProposeBonusInput): BonusRecord => {
      assertActiveMember(input.companyId, input.membershipId)
      if (input.amount <= 0) {
        throw new Error("Bonus amount must be greater than zero.")
      }
      const now = new Date().toISOString()
      const id = `bon-${Date.now().toString(36)}`
      const created: BonusRecord = {
        id,
        companyId: input.companyId,
        membershipId: input.membershipId,
        ruleId: input.ruleId ?? null,
        bonusType: input.bonusType,
        amount: input.amount,
        currency: "USD",
        reason: input.reason.trim(),
        periodMonth: input.periodMonth,
        idempotencyKey: null,
        status: "Pending Approval",
        proposedBy: input.proposerId,
        proposedByName: input.proposerName,
        approvedBy: null,
        approvedByName: null,
        approvedAt: null,
        payrollRunId: null,
        paymentReferenceId: null,
        paidAt: null,
        createdAt: now,
        updatedAt: now,
      }

      setBonusRecords((prev) => [created, ...prev])
      setIncentiveApprovals((prev) => [
        {
          id: `ia-${Date.now().toString(36)}`,
          companyId: input.companyId,
          entityType: "Bonus",
          entityId: id,
          membershipId: input.membershipId,
          proposedBy: input.proposerId,
          proposedByName: input.proposerName,
          approverId: null,
          approverName: null,
          decision: "Pending",
          comments: "",
          decidedAt: null,
          createdAt: now,
        },
        ...prev,
      ])

      return created
    },
    [assertActiveMember]
  )

  const decideIncentive = React.useCallback(
    (params: {
      companyId: string
      entityType: IncentiveEntityType
      entityId: string
      decision: Exclude<IncentiveApprovalDecision, "Pending">
      approverId: string
      approverName: string
      comments: string
    }) => {
      let membershipId = ""
      let proposedBy = ""

      if (params.entityType === "PointTransaction") {
        const tx = pointTransactions.find(
          (t) => t.id === params.entityId && t.companyId === params.companyId
        )
        if (!tx) throw new Error("Point transaction not found.")
        membershipId = tx.membershipId
        proposedBy = tx.createdBy
      } else if (params.entityType === "Commission") {
        const rec = commissionRecords.find(
          (c) => c.id === params.entityId && c.companyId === params.companyId
        )
        if (!rec) throw new Error("Commission record not found.")
        membershipId = rec.membershipId
        proposedBy = rec.proposedBy
      } else {
        const rec = bonusRecords.find(
          (b) => b.id === params.entityId && b.companyId === params.companyId
        )
        if (!rec) throw new Error("Bonus record not found.")
        membershipId = rec.membershipId
        proposedBy = rec.proposedBy
      }

      // Enforce separation of duties: employee / proposer cannot approve own incentive
      if (
        params.approverId === membershipId ||
        params.approverId === proposedBy
      ) {
        throw new Error(
          "Anti-self-approval rule: users cannot approve their own earned or proposed incentives."
        )
      }

      const now = new Date().toISOString()

      if (params.entityType === "PointTransaction") {
        setPointTransactions((prev) =>
          prev.map((tx) =>
            tx.id === params.entityId
              ? {
                  ...tx,
                  status: params.decision,
                  approvedBy: params.approverId,
                  approvedByName: params.approverName,
                  approvedAt: now,
                }
              : tx
          )
        )
      } else if (params.entityType === "Commission") {
        setCommissionRecords((prev) =>
          prev.map((c) =>
            c.id === params.entityId
              ? {
                  ...c,
                  status: params.decision,
                  approvedBy: params.approverId,
                  approvedByName: params.approverName,
                  approvedAt: now,
                  updatedAt: now,
                }
              : c
          )
        )
      } else {
        setBonusRecords((prev) =>
          prev.map((b) =>
            b.id === params.entityId
              ? {
                  ...b,
                  status: params.decision,
                  approvedBy: params.approverId,
                  approvedByName: params.approverName,
                  approvedAt: now,
                  updatedAt: now,
                }
              : b
          )
        )
      }

      setIncentiveApprovals((prev) => {
        const exists = prev.some(
          (a) =>
            a.entityType === params.entityType && a.entityId === params.entityId
        )
        if (exists) {
          return prev.map((a) =>
            a.entityType === params.entityType && a.entityId === params.entityId
              ? {
                  ...a,
                  approverId: params.approverId,
                  approverName: params.approverName,
                  decision: params.decision,
                  comments: params.comments.trim(),
                  decidedAt: now,
                }
              : a
          )
        }
        return [
          {
            id: `ia-${Date.now().toString(36)}`,
            companyId: params.companyId,
            entityType: params.entityType,
            entityId: params.entityId,
            membershipId,
            proposedBy,
            proposedByName: proposedBy,
            approverId: params.approverId,
            approverName: params.approverName,
            decision: params.decision,
            comments: params.comments.trim(),
            decidedAt: now,
            createdAt: now,
          },
          ...prev,
        ]
      })
    },
    [pointTransactions, commissionRecords, bonusRecords]
  )

  const linkIncentiveToPayroll = React.useCallback(
    (
      companyId: string,
      entityType: "Commission" | "Bonus",
      entityId: string,
      payrollRunId: string
    ) => {
      const now = new Date().toISOString()
      if (entityType === "Commission") {
        const target = commissionRecords.find(
          (c) => c.id === entityId && c.companyId === companyId
        )
        if (!target || target.status !== "Approved") {
          throw new Error(
            "Only Approved commissions may be linked to Payroll (prevents double counting)."
          )
        }
        setCommissionRecords((prev) =>
          prev.map((c) =>
            c.id === entityId
              ? {
                  ...c,
                  status: "Linked to Payroll",
                  payrollRunId,
                  updatedAt: now,
                }
              : c
          )
        )
      } else {
        const target = bonusRecords.find(
          (b) => b.id === entityId && b.companyId === companyId
        )
        if (!target || target.status !== "Approved") {
          throw new Error(
            "Only Approved bonuses may be linked to Payroll (prevents double counting)."
          )
        }
        setBonusRecords((prev) =>
          prev.map((b) =>
            b.id === entityId
              ? {
                  ...b,
                  status: "Linked to Payroll",
                  payrollRunId,
                  updatedAt: now,
                }
              : b
          )
        )
      }
    },
    [commissionRecords, bonusRecords]
  )

  const markIncentivePaid = React.useCallback(
    (
      companyId: string,
      entityType: "Commission" | "Bonus",
      entityId: string,
      paymentReferenceId: string
    ) => {
      if (!paymentReferenceId.trim()) {
        throw new Error(
          "Actual payment reference is required before marking incentive Paid."
        )
      }
      const now = new Date().toISOString()
      if (entityType === "Commission") {
        setCommissionRecords((prev) =>
          prev.map((c) =>
            c.id === entityId && c.companyId === companyId
              ? {
                  ...c,
                  status: "Paid",
                  paymentReferenceId,
                  paidAt: now,
                  updatedAt: now,
                }
              : c
          )
        )
      } else {
        setBonusRecords((prev) =>
          prev.map((b) =>
            b.id === entityId && b.companyId === companyId
              ? {
                  ...b,
                  status: "Paid",
                  paymentReferenceId,
                  paidAt: now,
                  updatedAt: now,
                }
              : b
          )
        )
      }
    },
    []
  )

  const updateLeaderboardConfig = React.useCallback(
    (config: LeaderboardConfigRecord) => {
      setLeaderboardConfigs((prev) => {
        const exists = prev.some((c) => c.companyId === config.companyId)
        if (exists) {
          return prev.map((c) =>
            c.companyId === config.companyId ? config : c
          )
        }
        return [...prev, config]
      })
    },
    []
  )

  const value = React.useMemo<PerformanceContextValue>(
    () => ({
      pointRules,
      pointTransactions,
      snapshots,
      leaderboardConfigs,
      commissionRules,
      commissionRecords,
      bonusRules,
      bonusRecords,
      incentiveApprovals,
      savePointRule,
      creditPoints,
      reversePointTransaction,
      proposeCommission,
      proposeBonus,
      decideIncentive,
      linkIncentiveToPayroll,
      markIncentivePaid,
      updateLeaderboardConfig,
    }),
    [
      pointRules,
      pointTransactions,
      snapshots,
      leaderboardConfigs,
      commissionRules,
      commissionRecords,
      bonusRules,
      bonusRecords,
      incentiveApprovals,
      savePointRule,
      creditPoints,
      reversePointTransaction,
      proposeCommission,
      proposeBonus,
      decideIncentive,
      linkIncentiveToPayroll,
      markIncentivePaid,
      updateLeaderboardConfig,
    ]
  )

  return (
    <PerformanceContext.Provider value={value}>
      {children}
    </PerformanceContext.Provider>
  )
}
