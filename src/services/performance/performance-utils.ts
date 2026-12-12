import type { CrmStaffMember } from "@/types/crm"
import type {
  CommissionRuleType,
  IncentiveStatus,
  LeaderboardConfigRecord,
  LeaderboardPeriod,
  PointTransactionRecord,
} from "@/types/performance"
import type {
  TaskAssignmentRecord,
  TaskRecord,
  TaskRevisionRecord,
} from "@/types/tasks"

export function calculatePointsWithPenalties(params: {
  basePoints: number
  latePenaltyEnabled: boolean
  latePenaltyPercentage: number
  isLate: boolean
  revisionPenaltyEnabled: boolean
  revisionPenaltyPoints: number
  revisionCount: number
}): number {
  let pts = Math.max(0, params.basePoints)

  if (params.latePenaltyEnabled && params.isLate) {
    const deduction = Math.round(
      pts * (Math.min(100, Math.max(0, params.latePenaltyPercentage)) / 100) * 100
    ) / 100
    pts -= deduction
  }

  if (params.revisionPenaltyEnabled && params.revisionCount > 0) {
    pts -= params.revisionCount * Math.max(0, params.revisionPenaltyPoints)
  }

  return Math.max(0, Math.round(pts * 100) / 100)
}

export function calculateCommissionAmount(params: {
  ruleType: CommissionRuleType
  rateValue: number
  baseAmount: number
}): number {
  if (params.ruleType === "Percentage") {
    return (
      Math.round(
        Math.max(0, params.baseAmount) * (Math.max(0, params.rateValue) / 100) * 100
      ) / 100
    )
  }
  return Math.max(0, Math.round(params.rateValue * 100) / 100)
}

/**
 * Computes net approved vs pending points for a company/employee.
 * - Approved + Reversed original + compensating Approved Reversal nets accurately to 0 on reversal.
 * - Pending and Rejected points are strictly excluded from approvedPoints.
 */
export function summarizeEmployeePoints(
  transactions: PointTransactionRecord[],
  companyId: string,
  membershipId?: string
): {
  approvedPoints: number
  pendingPoints: number
  rejectedPoints: number
} {
  let approvedPoints = 0
  let pendingPoints = 0
  let rejectedPoints = 0

  for (const tx of transactions) {
    if (tx.companyId !== companyId) continue
    if (membershipId && tx.membershipId !== membershipId) continue

    if (tx.status === "Approved" || tx.status === "Reversed") {
      approvedPoints += tx.points
    } else if (tx.status === "Pending") {
      pendingPoints += tx.points
    } else if (tx.status === "Rejected") {
      rejectedPoints += tx.points
    }
  }

  return {
    approvedPoints: Math.round(approvedPoints * 100) / 100,
    pendingPoints: Math.round(pendingPoints * 100) / 100,
    rejectedPoints: Math.round(rejectedPoints * 100) / 100,
  }
}

export function getPeriodStartTimestamp(
  period: LeaderboardPeriod,
  referenceDateIso: string = new Date().toISOString()
): number {
  if (period === "Company-Wide") return 0
  const d = new Date(referenceDateIso)
  if (Number.isNaN(d.getTime())) return 0

  if (period === "Daily") {
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
  }
  if (period === "Weekly") {
    const day = d.getUTCDay()
    const diff = day === 0 ? 6 : day - 1 // Monday start
    return Date.UTC(
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate() - diff
    )
  }
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
}

export interface LeaderboardEntry {
  rank: number
  member: CrmStaffMember
  approvedPoints: number
  pendingPoints: number
  tasksAssigned: number
  tasksCompleted: number
  completionRate: number
  onTimeRate: number
  revisionRate: number
  qualityRating: number
  rankingScore: number
}

/**
 * Computes company rankings using ONLY Approved (and net-reversed) points.
 * Pending/unapproved points NEVER inflate rankingScore.
 */
export function computeLeaderboardEntries(params: {
  companyId: string
  period: LeaderboardPeriod
  referenceDateIso?: string
  staff: CrmStaffMember[]
  transactions: PointTransactionRecord[]
  tasks: TaskRecord[]
  assignments: TaskAssignmentRecord[]
  revisions: TaskRevisionRecord[]
  config: LeaderboardConfigRecord
}): LeaderboardEntry[] {
  const startTs = getPeriodStartTimestamp(params.period, params.referenceDateIso)
  const companyStaff = params.staff.filter(
    (s) => s.companyId === params.companyId && s.isActiveMember
  )

  const rows = companyStaff.map((member) => {
    const periodTxs = params.transactions.filter(
      (tx) =>
        tx.companyId === params.companyId &&
        tx.membershipId === member.id &&
        Date.parse(tx.createdAt) >= startTs
    )
    const { approvedPoints, pendingPoints } = summarizeEmployeePoints(
      periodTxs,
      params.companyId,
      member.id
    )

    const assignedTaskIds = new Set(
      params.assignments
        .filter(
          (a) =>
            a.companyId === params.companyId &&
            a.membershipId === member.id &&
            a.status !== "Removed"
        )
        .map((a) => a.taskId)
    )

    const memberTasks = params.tasks.filter(
      (t) => t.companyId === params.companyId && assignedTaskIds.has(t.id)
    )
    const tasksAssigned = memberTasks.length
    const completedTasks = memberTasks.filter(
      (t) =>
        t.status === "Completed" &&
        Date.parse(t.completedAt ?? t.updatedAt) >= startTs
    )
    const tasksCompleted = completedTasks.length
    const completionRate =
      tasksAssigned > 0
        ? Math.round((tasksCompleted / tasksAssigned) * 100)
        : 0

    const onTimeTasks = completedTasks.filter(
      (t) =>
        !t.deadline ||
        Date.parse(t.completedAt ?? t.updatedAt) <= Date.parse(t.deadline)
    ).length
    const onTimeRate =
      tasksCompleted > 0
        ? Math.round((onTimeTasks / tasksCompleted) * 100)
        : 0

    const revCount = params.revisions.filter(
      (r) => r.companyId === params.companyId && assignedTaskIds.has(r.taskId)
    ).length
    const revisionRate =
      tasksAssigned > 0 ? Math.round((revCount / tasksAssigned) * 100) : 0

    const qualityRating = Math.max(
      1,
      Math.min(5, Math.round((5 - revisionRate / 50) * 10) / 10)
    )

    // Strictly uses approvedPoints (never pendingPoints) & excludes Attendance
    const rankingScore =
      Math.round(
        (approvedPoints * params.config.pointsWeight +
          completionRate * params.config.completionWeight +
          onTimeRate * params.config.onTimeWeight +
          qualityRating * params.config.qualityWeight) *
          100
      ) / 100

    return {
      rank: 0,
      member,
      approvedPoints,
      pendingPoints,
      tasksAssigned,
      tasksCompleted,
      completionRate,
      onTimeRate,
      revisionRate,
      qualityRating,
      rankingScore,
    }
  })

  rows.sort((a, b) => {
    if (b.rankingScore !== a.rankingScore) return b.rankingScore - a.rankingScore
    return b.approvedPoints - a.approvedPoints
  })

  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }))
}

export function canMarkIncentivePaid(
  currentStatus: IncentiveStatus,
  paymentReferenceId: string | null
): boolean {
  if (!paymentReferenceId || !paymentReferenceId.trim()) return false
  return currentStatus === "Approved" || currentStatus === "Linked to Payroll"
}
