import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  Award,
  Check,
  DollarSign,
  Edit,
  Gift,
  Plus,
  RotateCcw,
  Settings2,
  Trophy,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { EmptyState, PageHeading } from "@/components/common"
import { SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useAuth } from "@/hooks/use-auth"
import { useCrm } from "@/hooks/use-crm"
import { usePerformance } from "@/hooks/use-performance"
import { useTasks } from "@/hooks/use-tasks"
import { useToast } from "@/hooks/use-toast"
import { computeLeaderboardEntries } from "@/services/performance"
import type { PointRuleRecord } from "@/types/performance"
import { PerformanceSubNav } from "../components/PerformanceSubNav"
import { PointRuleDialog } from "../components/PointRuleDialog"
import {
  ProposeIncentiveDialog,
  type ProposeIncentiveMode,
} from "../components/ProposeIncentiveDialog"

export const ManagerPerformancePage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { user } = useAuth()
  const { staff } = useCrm()
  const { tasks, assignments, revisions } = useTasks()
  const {
    pointRules,
    pointTransactions,
    commissionRules,
    commissionRecords,
    bonusRules,
    bonusRecords,
    leaderboardConfigs,
    decideIncentive,
    reversePointTransaction,
    linkIncentiveToPayroll,
  } = usePerformance()
  const { success, error: toastError } = useToast()

  const companyStaff = React.useMemo(
    () => staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )
  const [approverIdState, setApproverIdState] = React.useState("")
  const selectedApprover =
    companyStaff.find((s) => s.id === approverIdState) ?? null

  const approverId = selectedApprover?.id ?? user?.id ?? "adm-01"
  const approverName =
    selectedApprover?.name ?? user?.name ?? "Authorized Approver"

  const [isRuleOpen, setIsRuleOpen] = React.useState(false)
  const [editingRule, setEditingRule] = React.useState<PointRuleRecord | null>(
    null
  )
  const [proposeMode, setProposeMode] =
    React.useState<ProposeIncentiveMode | null>(null)

  const pendingPoints = pointTransactions.filter(
    (t) => t.companyId === activeCompany.id && t.status === "Pending"
  )
  const approvedPointsList = pointTransactions.filter(
    (t) => t.companyId === activeCompany.id && t.status === "Approved"
  )
  const companyCommissions = commissionRecords.filter(
    (c) => c.companyId === activeCompany.id
  )
  const companyBonuses = bonusRecords.filter(
    (b) => b.companyId === activeCompany.id
  )
  const companyPointRules = pointRules.filter(
    (r) => r.companyId === activeCompany.id
  )
  const companyCommRules = commissionRules.filter(
    (r) => r.companyId === activeCompany.id
  )
  const companyBonusRules = bonusRules.filter(
    (r) => r.companyId === activeCompany.id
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

  const teamRankings = React.useMemo(
    () =>
      computeLeaderboardEntries({
        companyId: activeCompany.id,
        period: "Monthly",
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

  const handleDecision = (
    entityType: "PointTransaction" | "Commission" | "Bonus",
    entityId: string,
    decision: "Approved" | "Rejected"
  ) => {
    try {
      decideIncentive({
        companyId: activeCompany.id,
        entityType,
        entityId,
        decision,
        approverId,
        approverName,
        comments: `${decision} by ${approverName}`,
      })
      success(
        `${entityType} ${decision}`,
        `Decision recorded under ${approverName}.`
      )
    } catch (err) {
      toastError(
        "Approval Blocked",
        err instanceof Error ? err.message : "Approval failed."
      )
    }
  }

  const handleReverse = (txId: string) => {
    try {
      reversePointTransaction({
        companyId: activeCompany.id,
        transactionId: txId,
        reason: `Reversed by ${approverName}`,
        actorId: approverId,
        actorName: approverName,
      })
      success(
        "Point Transaction Reversed",
        "Compensating reversal transaction created without deleting history."
      )
    } catch (err) {
      toastError(
        "Reversal Failed",
        err instanceof Error ? err.message : "Unable to reverse transaction."
      )
    }
  }

  const handleLinkPayroll = (
    entityType: "Commission" | "Bonus",
    entityId: string
  ) => {
    try {
      linkIncentiveToPayroll(
        activeCompany.id,
        entityType,
        entityId,
        "pay-2026-12-batch"
      )
      success(
        "Linked to Payroll",
        "Marked Linked to Payroll (remains unpaid until payment disbursement)."
      )
    } catch (err) {
      toastError(
        "Payroll Link Blocked",
        err instanceof Error ? err.message : "Unable to link to payroll."
      )
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Manager Performance & Incentive Approvals"
        description={`Review point approvals, commission/bonus proposals, team performance reports, and configurable rules for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Performance", href: "/performance" },
          { label: "Manager View" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-56">
              <SelectInput
                aria-label="Acting approver identity"
                value={approverIdState}
                onChange={(e) => setApproverIdState(e.target.value)}
                placeholder={`Default (${user?.name ?? "Admin"})`}
                options={companyStaff.map((s) => ({
                  label: `Act as: ${s.name}`,
                  value: s.id,
                }))}
              />
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setProposeMode("Points")}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Propose Incentive
            </Button>
          </div>
        }
      />

      <PerformanceSubNav />

      {/* Approval Queues: Points + Commissions + Bonuses */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Points Approval */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm flex items-center gap-1.5">
                <Award className="h-4 w-4 text-primary" />
                <span>Points Approval ({pendingPoints.length})</span>
              </CardTitle>
              <CardDescription>
                Pending points excluded from leaderboard until approved
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {pendingPoints.length === 0 ? (
              <EmptyState
                icon={Award}
                title="No pending points"
                description="All point credits have been reviewed."
              />
            ) : (
              pendingPoints.map((tx) => {
                const mem = companyStaff.find((s) => s.id === tx.membershipId)
                return (
                  <div
                    key={tx.id}
                    className="rounded-md border border-border p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {mem?.name ?? tx.membershipId}
                      </span>
                      <Badge variant="warning">+{tx.points} pts</Badge>
                    </div>
                    <p className="text-muted-foreground">{tx.reason}</p>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          handleDecision("PointTransaction", tx.id, "Approved")
                        }
                      >
                        <Check className="mr-1 h-3.5 w-3.5" />
                        Approve
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleDecision("PointTransaction", tx.id, "Rejected")
                        }
                      >
                        <X className="mr-1 h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </div>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        {/* Commission Approval */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm flex items-center gap-1.5">
                <DollarSign className="h-4 w-4 text-blue-500" />
                <span>Commissions ({companyCommissions.length})</span>
              </CardTitle>
              <CardDescription>
                Approve & prepare for payroll batching
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setProposeMode("Commission")}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {companyCommissions.length === 0 ? (
              <EmptyState
                icon={DollarSign}
                title="No commissions"
                description="Propose task or project-based commissions."
              />
            ) : (
              companyCommissions.map((c) => {
                const mem = companyStaff.find((s) => s.id === c.membershipId)
                return (
                  <div
                    key={c.id}
                    className="rounded-md border border-border p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {mem?.name ?? c.membershipId}
                      </span>
                      <Badge variant="outline">
                        ${c.amount.toLocaleString()} • {c.status}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {c.calculationDetails}
                    </p>
                    {c.status === "Pending Approval" && (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            handleDecision("Commission", c.id, "Approved")
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleDecision("Commission", c.id, "Rejected")
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                    {c.status === "Approved" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleLinkPayroll("Commission", c.id)}
                      >
                        Queue for Payroll
                      </Button>
                    )}
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        {/* Bonus Approval */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm flex items-center gap-1.5">
                <Gift className="h-4 w-4 text-violet-500" />
                <span>Bonuses ({companyBonuses.length})</span>
              </CardTitle>
              <CardDescription>
                Monthly, target achievement & special bonuses
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setProposeMode("Bonus")}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {companyBonuses.length === 0 ? (
              <EmptyState
                icon={Gift}
                title="No bonus awards"
                description="Propose monthly or recognition bonuses."
              />
            ) : (
              companyBonuses.map((b) => {
                const mem = companyStaff.find((s) => s.id === b.membershipId)
                return (
                  <div
                    key={b.id}
                    className="rounded-md border border-border p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {mem?.name ?? b.membershipId}
                      </span>
                      <Badge variant="outline">
                        ${b.amount.toLocaleString()} • {b.status}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {b.bonusType}: {b.reason}
                    </p>
                    {b.status === "Pending Approval" && (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() =>
                            handleDecision("Bonus", b.id, "Approved")
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleDecision("Bonus", b.id, "Rejected")
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                    {b.status === "Approved" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleLinkPayroll("Bonus", b.id)}
                      >
                        Queue for Payroll
                      </Button>
                    )}
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Employee Performance Report & Team Leaderboard */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
              <span>Team Leaderboard & Performance Report</span>
            </CardTitle>
            <CardDescription>
              Ranked strictly using approved points, completion rate, on-time
              delivery, and quality
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {teamRankings.map((entry) => (
              <div
                key={entry.member.id}
                className="flex flex-col justify-between gap-2 rounded-md border border-border p-3 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="default" className="text-[10px]">
                      #{entry.rank}
                    </Badge>
                    <span className="font-semibold text-foreground">
                      {entry.member.name}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Completion {entry.completionRate}% • On-Time{" "}
                    {entry.onTimeRate}% • Quality {entry.qualityRating}/5
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="success">
                    {entry.approvedPoints} approved pts
                  </Badge>
                  {entry.pendingPoints > 0 && (
                    <Badge variant="outline">
                      +{entry.pendingPoints} pending
                    </Badge>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Approved Points Reversal Audit Controls */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Approved Points History & Safe Reversal
            </CardTitle>
            <CardDescription>
              Corrections issue a compensating negative Reversal transaction to
              preserve ledger history
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {approvedPointsList
              .filter((tx) => tx.transactionType !== "Reversal")
              .slice(0, 6)
              .map((tx) => {
                const mem = companyStaff.find((s) => s.id === tx.membershipId)
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-border p-3"
                  >
                    <div>
                      <p className="font-semibold">
                        {mem?.name ?? tx.membershipId} ({tx.points > 0 ? `+${tx.points}` : tx.points} pts)
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {tx.reason}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleReverse(tx.id)}
                    >
                      <RotateCcw className="mr-1 h-3.5 w-3.5" />
                      Reverse
                    </Button>
                  </div>
                )
              })}
          </CardContent>
        </Card>
      </div>

      {/* Configurable Point, Commission & Bonus Rules */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-primary" />
              <span>Configurable Point, Commission & Bonus Rules</span>
            </CardTitle>
            <CardDescription>
              Editable per-company rules (sample values are fully customizable)
            </CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingRule(null)
              setIsRuleOpen(true)
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add Point Rule
          </Button>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {companyPointRules.map((rule) => (
              <div
                key={rule.id}
                className="flex items-start justify-between rounded-md border border-border p-3"
              >
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">
                    {rule.taskType}
                  </p>
                  <p className="text-muted-foreground">
                    {rule.basePoints} pts •{" "}
                    {rule.latePenaltyEnabled
                      ? `Late -${rule.latePenaltyPercentage}%`
                      : "No late penalty"}{" "}
                    •{" "}
                    {rule.revisionPenaltyEnabled
                      ? `Rev -${rule.revisionPenaltyPoints}`
                      : "No rev penalty"}
                  </p>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Edit rule"
                  onClick={() => {
                    setEditingRule(rule)
                    setIsRuleOpen(true)
                  }}
                >
                  <Edit className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
            <div className="rounded-md border border-border p-3 space-y-1.5">
              <p className="font-semibold text-foreground">
                Active Commission Rules ({companyCommRules.length})
              </p>
              {companyCommRules.map((cr) => (
                <p key={cr.id} className="text-muted-foreground">
                  • <strong>{cr.name}</strong> ({cr.ruleType}:{" "}
                  {cr.ruleType === "Percentage"
                    ? `${cr.rateValue}%`
                    : `$${cr.rateValue}`}
                  )
                </p>
              ))}
            </div>
            <div className="rounded-md border border-border p-3 space-y-1.5">
              <p className="font-semibold text-foreground">
                Active Bonus Rules ({companyBonusRules.length})
              </p>
              {companyBonusRules.map((br) => (
                <p key={br.id} className="text-muted-foreground">
                  • <strong>{br.name}</strong> ({br.bonusType}: $
                  {br.defaultAmount})
                </p>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <PointRuleDialog
        open={isRuleOpen}
        onOpenChange={(v) => {
          setIsRuleOpen(v)
          if (!v) setEditingRule(null)
        }}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        editingRule={editingRule}
      />

      <ProposeIncentiveDialog
        open={Boolean(proposeMode)}
        onOpenChange={(v) => {
          if (!v) setProposeMode(null)
        }}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        proposerId={approverId}
        proposerName={approverName}
        initialMode={proposeMode ?? "Points"}
      />
    </div>
  )
}
