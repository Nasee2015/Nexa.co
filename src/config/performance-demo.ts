import type {
  BonusRecord,
  BonusRuleRecord,
  CommissionRecord,
  CommissionRuleRecord,
  IncentiveApprovalRecord,
  LeaderboardConfigRecord,
  PerformanceSnapshotRecord,
  PointRuleRecord,
  PointTransactionRecord,
} from "@/types/performance"

export const initialLeaderboardConfigs: LeaderboardConfigRecord[] = []
export const initialPointRules: PointRuleRecord[] = []
export const initialPointTransactions: PointTransactionRecord[] = []
export const initialPerformanceSnapshots: PerformanceSnapshotRecord[] = []
export const initialCommissionRules: CommissionRuleRecord[] = []
export const initialCommissionRecords: CommissionRecord[] = []
export const initialBonusRules: BonusRuleRecord[] = []
export const initialBonusRecords: BonusRecord[] = []
export const initialIncentiveApprovals: IncentiveApprovalRecord[] = []
