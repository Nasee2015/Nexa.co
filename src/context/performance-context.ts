import * as React from "react"
import type {
  BonusRecord,
  BonusRuleRecord,
  BonusType,
  CommissionRecord,
  CommissionRuleRecord,
  IncentiveApprovalDecision,
  IncentiveApprovalRecord,
  IncentiveEntityType,
  LeaderboardConfigRecord,
  PerformanceSnapshotRecord,
  PointRuleRecord,
  PointTransactionRecord,
  PointTransactionType,
} from "@/types/performance"

export interface SavePointRuleInput {
  id?: string
  companyId: string
  serviceId?: string | null
  taskType: string
  basePoints: number
  latePenaltyEnabled: boolean
  latePenaltyPercentage: number
  revisionPenaltyEnabled: boolean
  revisionPenaltyPoints: number
  approvalRequired: boolean
  isActive: boolean
}

export interface CreditPointsInput {
  companyId: string
  membershipId: string
  taskId?: string | null
  pointRuleId?: string | null
  transactionType: Exclude<PointTransactionType, "Reversal">
  points: number
  reason: string
  requireApproval: boolean
  proposerId: string
  proposerName: string
}

export interface ProposeCommissionInput {
  companyId: string
  membershipId: string
  ruleId?: string | null
  projectId?: string | null
  taskId?: string | null
  amount: number
  calculationDetails: string
  proposerId: string
  proposerName: string
}

export interface ProposeBonusInput {
  companyId: string
  membershipId: string
  ruleId?: string | null
  bonusType: BonusType
  amount: number
  reason: string
  periodMonth: string
  proposerId: string
  proposerName: string
}

export interface PerformanceContextValue {
  pointRules: PointRuleRecord[]
  pointTransactions: PointTransactionRecord[]
  snapshots: PerformanceSnapshotRecord[]
  leaderboardConfigs: LeaderboardConfigRecord[]
  commissionRules: CommissionRuleRecord[]
  commissionRecords: CommissionRecord[]
  bonusRules: BonusRuleRecord[]
  bonusRecords: BonusRecord[]
  incentiveApprovals: IncentiveApprovalRecord[]
  savePointRule: (input: SavePointRuleInput) => PointRuleRecord
  creditPoints: (input: CreditPointsInput) => PointTransactionRecord
  reversePointTransaction: (params: {
    companyId: string
    transactionId: string
    reason: string
    actorId: string
    actorName: string
  }) => PointTransactionRecord
  proposeCommission: (input: ProposeCommissionInput) => CommissionRecord
  proposeBonus: (input: ProposeBonusInput) => BonusRecord
  decideIncentive: (params: {
    companyId: string
    entityType: IncentiveEntityType
    entityId: string
    decision: Exclude<IncentiveApprovalDecision, "Pending">
    approverId: string
    approverName: string
    comments: string
  }) => void
  linkIncentiveToPayroll: (
    companyId: string,
    entityType: "Commission" | "Bonus",
    entityId: string,
    payrollRunId: string
  ) => void
  markIncentivePaid: (
    companyId: string,
    entityType: "Commission" | "Bonus",
    entityId: string,
    paymentReferenceId: string
  ) => void
  updateLeaderboardConfig: (config: LeaderboardConfigRecord) => void
}

export const PerformanceContext = React.createContext<
  PerformanceContextValue | undefined
>(undefined)
