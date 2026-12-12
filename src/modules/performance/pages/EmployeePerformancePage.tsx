import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  Award,
  CheckCircle2,
  Clock,
  DollarSign,
  Gift,
  History,
  TrendingUp,
} from "lucide-react"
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
import { useCrm } from "@/hooks/use-crm"
import { usePerformance } from "@/hooks/use-performance"
import { useTasks } from "@/hooks/use-tasks"
import { summarizeEmployeePoints } from "@/services/performance"
import { PerformanceSubNav } from "../components/PerformanceSubNav"

export const EmployeePerformancePage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const { tasks, assignments, revisions } = useTasks()
  const { pointTransactions, commissionRecords, bonusRecords, snapshots } =
    usePerformance()

  const companyStaff = React.useMemo(
    () =>
      staff.filter((s) => s.companyId === activeCompany.id && s.isActiveMember),
    [staff, activeCompany.id]
  )
  const defaultEmployee =
    companyStaff.find((s) => !s.role.toLowerCase().includes("lead")) ??
    companyStaff[0]

  const [selectedEmpIdState, setSelectedEmpIdState] = React.useState("")
  const selectedEmp =
    companyStaff.find((s) => s.id === selectedEmpIdState) ?? defaultEmployee

  const myTransactions = React.useMemo(
    () =>
      selectedEmp
        ? pointTransactions.filter(
            (tx) =>
              tx.companyId === activeCompany.id &&
              tx.membershipId === selectedEmp.id
          )
        : [],
    [pointTransactions, activeCompany.id, selectedEmp]
  )

  const pointTotals = React.useMemo(
    () =>
      selectedEmp
        ? summarizeEmployeePoints(
            pointTransactions,
            activeCompany.id,
            selectedEmp.id
          )
        : { approvedPoints: 0, pendingPoints: 0, rejectedPoints: 0 },
    [pointTransactions, activeCompany.id, selectedEmp]
  )

  const myCommissions = selectedEmp
    ? commissionRecords.filter(
        (c) =>
          c.companyId === activeCompany.id && c.membershipId === selectedEmp.id
      )
    : []
  const myBonuses = selectedEmp
    ? bonusRecords.filter(
        (b) =>
          b.companyId === activeCompany.id && b.membershipId === selectedEmp.id
      )
    : []
  const mySnapshots = selectedEmp
    ? snapshots.filter(
        (s) =>
          s.companyId === activeCompany.id && s.membershipId === selectedEmp.id
      )
    : []

  const totalApprovedCommission = myCommissions
    .filter(
      (c) =>
        c.status === "Approved" ||
        c.status === "Linked to Payroll" ||
        c.status === "Paid"
    )
    .reduce((sum, c) => sum + c.amount, 0)

  const totalApprovedBonus = myBonuses
    .filter(
      (b) =>
        b.status === "Approved" ||
        b.status === "Linked to Payroll" ||
        b.status === "Paid"
    )
    .reduce((sum, b) => sum + b.amount, 0)

  // Live Task Completion & On-time metrics (kept separate from Attendance)
  const myAssignedTaskIds = new Set(
    selectedEmp
      ? assignments
          .filter(
            (a) =>
              a.companyId === activeCompany.id &&
              a.membershipId === selectedEmp.id &&
              a.status !== "Removed"
          )
          .map((a) => a.taskId)
      : []
  )
  const myTasks = tasks.filter(
    (t) => t.companyId === activeCompany.id && myAssignedTaskIds.has(t.id)
  )
  const completedTasks = myTasks.filter((t) => t.status === "Completed")
  const onTimeCompleted = completedTasks.filter(
    (t) =>
      !t.deadline ||
      Date.parse(t.completedAt ?? t.updatedAt) <= Date.parse(t.deadline)
  )
  const completionRate =
    myTasks.length > 0
      ? Math.round((completedTasks.length / myTasks.length) * 100)
      : 0
  const onTimeRate =
    completedTasks.length > 0
      ? Math.round((onTimeCompleted.length / completedTasks.length) * 100)
      : 0
  const revisionCount = revisions.filter(
    (r) => r.companyId === activeCompany.id && myAssignedTaskIds.has(r.taskId)
  ).length

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Employee Performance & Incentives"
        description={`Approved vs pending points, task execution KPIs (independent of attendance), commissions, and bonuses in ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Performance" },
        ]}
        actions={
          companyStaff.length > 0 && (
            <div className="w-64">
              <SelectInput
                aria-label="Select employee view"
                value={selectedEmp?.id ?? ""}
                onChange={(e) => setSelectedEmpIdState(e.target.value)}
                options={companyStaff.map((s) => ({
                  label: `${s.name} (${s.role})`,
                  value: s.id,
                }))}
              />
            </div>
          )
        }
      />

      <PerformanceSubNav />

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              My Points (Approved)
            </CardTitle>
            <Award className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {pointTotals.approvedPoints}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Counts in leaderboard
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Pending Points
            </CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {pointTotals.pendingPoints}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Excluded until approved
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Task Completion
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{completionRate}%</div>
            <p className="text-[11px] text-muted-foreground">
              {completedTasks.length}/{myTasks.length} tasks ({onTimeRate}% on
              time)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              My Commission
            </CardTitle>
            <DollarSign className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${totalApprovedCommission.toLocaleString()}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {myCommissions.length} record{myCommissions.length === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              My Bonus
            </CardTitle>
            <Gift className="h-4 w-4 text-violet-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              ${totalApprovedBonus.toLocaleString()}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {myBonuses.length} award{myBonuses.length === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Performance & Monetary Incentives */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              <span>Monthly Performance & Task Quality</span>
            </CardTitle>
            <CardDescription>
              Productivity snapshots & execution metrics (attendance kept
              separate)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-md border border-border p-3">
                <p className="text-muted-foreground">Completion</p>
                <p className="text-lg font-bold">{completionRate}%</p>
              </div>
              <div className="rounded-md border border-border p-3">
                <p className="text-muted-foreground">On-Time</p>
                <p className="text-lg font-bold">{onTimeRate}%</p>
              </div>
              <div className="rounded-md border border-border p-3">
                <p className="text-muted-foreground">Revisions</p>
                <p className="text-lg font-bold">{revisionCount}</p>
              </div>
            </div>

            {mySnapshots.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="font-semibold text-foreground">
                  Historical Monthly Snapshots:
                </p>
                {mySnapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/20 p-3"
                  >
                    <div>
                      <p className="font-semibold">
                        {snap.periodStart} → {snap.periodEnd}
                      </p>
                      <p className="text-muted-foreground">
                        {snap.tasksCompleted}/{snap.tasksAssigned} tasks •
                        Deadline {snap.deadlinePerformance}% • Quality{" "}
                        {snap.qualityRating}/5
                      </p>
                    </div>
                    <Badge variant="outline">{snap.totalPoints} pts</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              My Commissions & Bonuses (Payroll Status)
            </CardTitle>
            <CardDescription>
              Paid status requires an actual payroll payment reference record
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {myCommissions.length === 0 && myBonuses.length === 0 ? (
              <EmptyState
                icon={DollarSign}
                title="No monetary incentives recorded"
                description="Approved commissions and bonus awards appear here."
              />
            ) : (
              <>
                {myCommissions.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-md border border-border p-3"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        Commission — ${c.amount.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {c.calculationDetails}
                      </p>
                    </div>
                    <Badge
                      variant={
                        c.status === "Paid"
                          ? "success"
                          : c.status === "Approved" ||
                              c.status === "Linked to Payroll"
                            ? "info"
                            : "warning"
                      }
                    >
                      {c.status}
                    </Badge>
                  </div>
                ))}
                {myBonuses.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded-md border border-border p-3"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {b.bonusType} Bonus — ${b.amount.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {b.reason}
                      </p>
                    </div>
                    <Badge
                      variant={
                        b.status === "Paid"
                          ? "success"
                          : b.status === "Approved" ||
                              b.status === "Linked to Payroll"
                            ? "info"
                            : "warning"
                      }
                    >
                      {b.status}
                    </Badge>
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Point Transaction Ledger */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <History className="h-4 w-4 text-primary" />
            <span>Performance Points Ledger ({myTransactions.length})</span>
          </CardTitle>
          <CardDescription>
            Full immutable ledger showing Earned, Bonus Points, Deductions, and
            Reversal entries
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {myTransactions.length === 0 ? (
            <EmptyState
              icon={Award}
              title="No point transactions yet"
              description="Points credited from task completions or manager awards will appear here."
            />
          ) : (
            myTransactions.map((tx) => (
              <div
                key={tx.id}
                className="flex flex-col justify-between gap-2 rounded-md border border-border p-3 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="text-[10px]">
                      {tx.transactionType}
                    </Badge>
                    <span className="font-semibold text-foreground">
                      {tx.points > 0 ? `+${tx.points}` : tx.points} pts
                    </span>
                  </div>
                  <p className="text-muted-foreground mt-0.5">{tx.reason}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-muted-foreground">
                    {new Date(tx.createdAt).toLocaleDateString()}
                  </span>
                  <Badge
                    variant={
                      tx.status === "Approved"
                        ? "success"
                        : tx.status === "Pending"
                          ? "warning"
                          : "secondary"
                    }
                  >
                    {tx.status}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
