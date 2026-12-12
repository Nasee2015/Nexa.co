export type PointTransactionType =
  | "Earned"
  | "Deduction"
  | "Adjustment"
  | "Bonus Points"
  | "Reversal"

export type PointTransactionStatus =
  | "Pending"
  | "Approved"
  | "Rejected"
  | "Reversed"

export type PerformancePeriodType = "Daily" | "Weekly" | "Monthly" | "Quarterly"

export type LeaderboardPeriod = "Daily" | "Weekly" | "Monthly" | "Company-Wide"

export type CommissionRuleType =
  | "Fixed"
  | "Percentage"
  | "Task-Based"
  | "Project-Based"
  | "Custom"

export type BonusType =
  | "Performance"
  | "Monthly"
  | "Target Achievement"
  | "Special"

export type IncentiveStatus =
  | "Proposed"
  | "Pending Approval"
  | "Approved"
  | "Rejected"
  | "Linked to Payroll"
  | "Paid"
  | "Reversed"

export type IncentiveEntityType = "PointTransaction" | "Commission" | "Bonus"

export type IncentiveApprovalDecision = "Pending" | "Approved" | "Rejected"

export interface PointRuleRecord {
  id: string
  companyId: string
  serviceId: string | null
  taskType: string
  basePoints: number
  latePenaltyEnabled: boolean
  latePenaltyPercentage: number
  revisionPenaltyEnabled: boolean
  revisionPenaltyPoints: number
  approvalRequired: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface PointTransactionRecord {
  id: string
  companyId: string
  membershipId: string
  taskId: string | null
  pointRuleId: string | null
  reversedTransactionId: string | null
  idempotencyKey: string | null
  transactionType: PointTransactionType
  points: number
  status: PointTransactionStatus
  reason: string
  createdBy: string
  createdByName: string
  approvedBy: string | null
  approvedByName: string | null
  createdAt: string
  approvedAt: string | null
}

export interface PerformanceSnapshotRecord {
  id: string
  companyId: string
  membershipId: string
  periodType: PerformancePeriodType
  periodStart: string
  periodEnd: string
  totalPoints: number
  tasksAssigned: number
  tasksCompleted: number
  completionRate: number
  onTimeTasks: number
  deadlinePerformance: number
  revisionRate: number
  productivityScore: number
  qualityRating: number
  calculatedAt: string
}

export interface LeaderboardConfigRecord {
  companyId: string
  pointsWeight: number
  completionWeight: number
  onTimeWeight: number
  qualityWeight: number
}

export interface CommissionRuleRecord {
  id: string
  companyId: string
  name: string
  serviceId: string | null
  ruleType: CommissionRuleType
  rateValue: number
  baseAmountSource: "AgreedPrice" | "ProjectBudget" | "TaskFlat" | "Custom"
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface CommissionRecord {
  id: string
  companyId: string
  membershipId: string
  ruleId: string | null
  projectId: string | null
  taskId: string | null
  amount: number
  currency: string
  calculationDetails: string
  idempotencyKey: string | null
  status: IncentiveStatus
  proposedBy: string
  proposedByName: string
  approvedBy: string | null
  approvedByName: string | null
  approvedAt: string | null
  payrollRunId: string | null
  paymentReferenceId: string | null
  paidAt: string | null
  createdAt: string
  updatedAt: string
}

export interface BonusRuleRecord {
  id: string
  companyId: string
  name: string
  bonusType: BonusType
  defaultAmount: number
  targetThreshold: number | null
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface BonusRecord {
  id: string
  companyId: string
  membershipId: string
  ruleId: string | null
  bonusType: BonusType
  amount: number
  currency: string
  reason: string
  periodMonth: string
  idempotencyKey: string | null
  status: IncentiveStatus
  proposedBy: string
  proposedByName: string
  approvedBy: string | null
  approvedByName: string | null
  approvedAt: string | null
  payrollRunId: string | null
  paymentReferenceId: string | null
  paidAt: string | null
  createdAt: string
  updatedAt: string
}

export interface IncentiveApprovalRecord {
  id: string
  companyId: string
  entityType: IncentiveEntityType
  entityId: string
  membershipId: string
  proposedBy: string
  proposedByName: string
  approverId: string | null
  approverName: string | null
  decision: IncentiveApprovalDecision
  comments: string
  decidedAt: string | null
  createdAt: string
}
