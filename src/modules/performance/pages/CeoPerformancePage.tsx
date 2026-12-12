import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  Award,
  Crown,
  DollarSign,
  TrendingUp,
  Users,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { PageHeading } from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { usePerformance } from "@/hooks/use-performance"
import { useTasks } from "@/hooks/use-tasks"
import {
  computeLeaderboardEntries,
  summarizeEmployeePoints,
} from "@/services/performance"
import { PerformanceSubNav } from "../components/PerformanceSubNav"

export const CeoPerformancePage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const { tasks, assignments, revisions } = useTasks()
  const {
    pointTransactions,
    commissionRecords,
    bonusRecords,
    snapshots,
    leaderboardConfigs,
  } = usePerformance()

  const companyPointsSummary = React.useMemo(
    () => summarizeEmployeePoints(pointTransactions, activeCompany.id),
    [pointTransactions, activeCompany.id]
  )

  const companyCommissions = commissionRecords.filter(
    (c) => c.companyId === activeCompany.id
  )
  const companyBonuses = bonusRecords.filter(
    (b) => b.companyId === activeCompany.id
  )
  const companySnapshots = snapshots.filter(
    (s) => s.companyId === activeCompany.id
  )

  const config = React.useMemo(
    () =>
      leaderboardConfigs.find((c) => c.companyId === activeCompany.id) ?? {
        companyId: activeCompany.id,
        pointsWeight: 1,
        completionWeight: 0.5,
        onTimeWeight: 0.5,
        qualityWeight: 10,
      },
    [leaderboardConfigs, activeCompany.id]
  )

  const rankings = React.useMemo(
    () =>
      computeLeaderboardEntries({
        companyId: activeCompany.id,
        period: "Company-Wide",
        staff,
        transactions: pointTransactions,
        tasks,
        assignments,
        revisions,
        config,
      }),
    [
      activeCompany.id,
      staff,
      pointTransactions,
      tasks,
      assignments,
      revisions,
      config,
    ]
  )

  const approvedUnpaidComm = companyCommissions
    .filter((c) => c.status === "Approved" || c.status === "Linked to Payroll")
    .reduce((s, c) => s + c.amount, 0)
  const paidComm = companyCommissions
    .filter((c) => c.status === "Paid")
    .reduce((s, c) => s + c.amount, 0)
  const pendingComm = companyCommissions
    .filter((c) => c.status === "Pending Approval" || c.status === "Proposed")
    .reduce((s, c) => s + c.amount, 0)

  const approvedUnpaidBonus = companyBonuses
    .filter((b) => b.status === "Approved" || b.status === "Linked to Payroll")
    .reduce((s, b) => s + b.amount, 0)
  const paidBonus = companyBonuses
    .filter((b) => b.status === "Paid")
    .reduce((s, b) => s + b.amount, 0)
  const pendingBonus = companyBonuses
    .filter((b) => b.status === "Pending Approval" || b.status === "Proposed")
    .reduce((s, b) => s + b.amount, 0)

  const totalApprovedExpense =
    approvedUnpaidComm + approvedUnpaidBonus + paidComm + paidBonus

  const avgCompletion =
    rankings.length > 0
      ? Math.round(
          rankings.reduce((s, r) => s + r.completionRate, 0) / rankings.length
        )
      : 0

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="CEO Performance & Incentive Overview"
        description={`Executive analytics for company-wide approved points, employee rankings, incentive expenses, and monthly performance trends in ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Performance", href: "/performance" },
          { label: "CEO Overview" },
        ]}
      />

      <PerformanceSubNav />

      {/* Company Performance Overview KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Approved Company Points
            </CardTitle>
            <Award className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {companyPointsSummary.approvedPoints}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {companyPointsSummary.pendingPoints} pts awaiting approval
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Team Avg Completion
            </CardTitle>
            <Users className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{avgCompletion}%</div>
            <p className="text-[11px] text-muted-foreground">
              Across {rankings.length} active staff
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Approved Incentive Liability
            </CardTitle>
            <DollarSign className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${totalApprovedExpense.toLocaleString()}
            </div>
            <p className="text-[11px] text-muted-foreground">
              ${(paidComm + paidBonus).toLocaleString()} disbursed with payment
              ref
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pending Approval Exposure
            </CardTitle>
            <Crown className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${(pendingComm + pendingBonus).toLocaleString()}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Requires executive sign-off
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Employee Rankings + Incentive Expenses */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Company Employee Rankings (Approved Points Only)
            </CardTitle>
            <CardDescription>
              Ordered by configured formula score (attendance excluded)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {rankings.map((r) => (
              <div
                key={r.member.id}
                className="flex items-center justify-between rounded-md border border-border p-3"
              >
                <div className="flex items-center gap-2.5">
                  <Badge variant={r.rank === 1 ? "default" : "outline"}>
                    #{r.rank}
                  </Badge>
                  <div>
                    <p className="font-semibold text-foreground">
                      {r.member.name}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {r.member.role} • {r.tasksCompleted}/{r.tasksAssigned}{" "}
                      tasks
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-bold text-foreground">
                    {r.approvedPoints} pts
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Score {r.rankingScore}
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Incentive Expenses & Payroll Integration Readiness
            </CardTitle>
            <CardDescription>
              Monetary commissions & bonuses kept separate from points
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-md border border-border p-3">
              <div>
                <p className="font-semibold">Commissions — Pending Approval</p>
                <p className="text-muted-foreground">Awaiting sign-off</p>
              </div>
              <Badge variant="warning">${pendingComm.toLocaleString()}</Badge>
            </div>
            <div className="flex items-center justify-between rounded-md border border-border p-3">
              <div>
                <p className="font-semibold">
                  Commissions — Approved / Payroll Queued
                </p>
                <p className="text-muted-foreground">
                  Eligible for payroll run (unpaid)
                </p>
              </div>
              <Badge variant="info">
                ${approvedUnpaidComm.toLocaleString()}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-md border border-border p-3">
              <div>
                <p className="font-semibold">
                  Bonuses — Approved / Payroll Queued
                </p>
                <p className="text-muted-foreground">
                  Eligible for payroll run (unpaid)
                </p>
              </div>
              <Badge variant="info">
                ${approvedUnpaidBonus.toLocaleString()}
              </Badge>
            </div>
            <div className="flex items-center justify-between rounded-md border border-border p-3">
              <div>
                <p className="font-semibold">Total Disbursed (Paid)</p>
                <p className="text-muted-foreground">
                  Verified payment reference attached
                </p>
              </div>
              <Badge variant="success">
                ${(paidComm + paidBonus).toLocaleString()}
              </Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Performance Trends */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            <span>Monthly Performance Trends</span>
          </CardTitle>
          <CardDescription>
            Reporting snapshots across productivity, deadline adherence, and
            quality ratings
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5 text-xs">
          {companySnapshots.length === 0 ? (
            <p className="text-muted-foreground">
              Live period metrics above track current tasks; historical monthly
              snapshots accumulate at period close.
            </p>
          ) : (
            companySnapshots.map((s) => {
              const member = staff.find((m) => m.id === s.membershipId)
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3"
                >
                  <div>
                    <p className="font-semibold text-foreground">
                      {member?.name ?? s.membershipId} — {s.periodStart} to{" "}
                      {s.periodEnd}
                    </p>
                    <p className="text-muted-foreground">
                      Completion {s.completionRate}% • Deadline Perf{" "}
                      {s.deadlinePerformance}% • Revision Rate{" "}
                      {s.revisionRate}%
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{s.totalPoints} pts</Badge>
                    <Badge variant="secondary">
                      Productivity {s.productivityScore}
                    </Badge>
                  </div>
                </div>
              )
            })
          )}
        </CardContent>
      </Card>
    </div>
  )
}
