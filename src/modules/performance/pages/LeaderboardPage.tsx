import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { ShieldCheck, Sliders, Trophy } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { PageHeading } from "@/components/common"
import { NumberInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { usePerformance } from "@/hooks/use-performance"
import { useTasks } from "@/hooks/use-tasks"
import { useToast } from "@/hooks/use-toast"
import { computeLeaderboardEntries } from "@/services/performance"
import { cn } from "@/lib/utils"
import type { LeaderboardPeriod } from "@/types/performance"
import { PerformanceSubNav } from "../components/PerformanceSubNav"

const PERIODS: LeaderboardPeriod[] = [
  "Daily",
  "Weekly",
  "Monthly",
  "Company-Wide",
]

export const LeaderboardPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const { tasks, assignments, revisions } = useTasks()
  const {
    pointTransactions,
    leaderboardConfigs,
    updateLeaderboardConfig,
  } = usePerformance()
  const { success } = useToast()

  const [period, setPeriod] = React.useState<LeaderboardPeriod>("Monthly")

  const currentConfig = React.useMemo(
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

  const [weights, setWeights] = React.useState(currentConfig)
  const [prevCompanyId, setPrevCompanyId] = React.useState(activeCompany.id)
  if (prevCompanyId !== activeCompany.id) {
    setPrevCompanyId(activeCompany.id)
    setWeights(currentConfig)
  }

  const entries = React.useMemo(
    () =>
      computeLeaderboardEntries({
        companyId: activeCompany.id,
        period,
        staff,
        transactions: pointTransactions,
        tasks,
        assignments,
        revisions,
        config: currentConfig,
      }),
    [
      activeCompany.id,
      period,
      staff,
      pointTransactions,
      tasks,
      assignments,
      revisions,
      currentConfig,
    ]
  )

  const handleSaveWeights = (e: React.FormEvent) => {
    e.preventDefault()
    updateLeaderboardConfig({
      ...weights,
      companyId: activeCompany.id,
    })
    success(
      "Leaderboard Formula Updated",
      "Company-specific ranking weights applied immediately."
    )
  }

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Company Performance Leaderboard"
        description={`Daily, weekly, monthly, and company-wide employee rankings for ${activeCompany.name} calculated strictly from approved points.`}
        breadcrumbs={[
          { label: "Performance", href: "/performance" },
          { label: "Leaderboard" },
        ]}
      />

      <PerformanceSubNav />

      {/* Period Filter + Guardrail Notice */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={cn(
                "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                period === p
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:bg-muted"
              )}
            >
              {p}
            </button>
          ))}
        </div>

        <Badge variant="info" className="gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" />
          Unapproved &amp; Pending Points Excluded
        </Badge>
      </div>

      {/* Leaderboard Standings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-500" />
            <span>
              {period} Standings — {activeCompany.name}
            </span>
          </CardTitle>
          <CardDescription>
            Formula: (Approved Points × {currentConfig.pointsWeight}) +
            (Completion% × {currentConfig.completionWeight}) + (On-Time% ×{" "}
            {currentConfig.onTimeWeight}) + (Quality ×{" "}
            {currentConfig.qualityWeight})
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5 text-xs">
          {entries.map((entry) => (
            <div
              key={entry.member.id}
              className="flex flex-col justify-between gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-3">
                <Badge
                  variant={entry.rank === 1 ? "default" : "outline"}
                  className="h-7 w-9 justify-center text-xs font-bold"
                >
                  #{entry.rank}
                </Badge>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {entry.member.name}
                  </p>
                  <p className="text-muted-foreground">
                    {entry.member.role} • {entry.tasksCompleted}/
                    {entry.tasksAssigned} tasks • On-time {entry.onTimeRate}% •
                    Quality {entry.qualityRating}/5
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success">
                  {entry.approvedPoints} Approved Pts
                </Badge>
                {entry.pendingPoints > 0 && (
                  <Badge variant="outline">
                    +{entry.pendingPoints} Pending (Excluded)
                  </Badge>
                )}
                <Badge variant="secondary">Score {entry.rankingScore}</Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Configurable Ranking Formula */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2">
            <Sliders className="h-4 w-4 text-primary" />
            <span>Configurable Ranking Formula Weights</span>
          </CardTitle>
          <CardDescription>
            Adjust how approved points, completion rate, deadlines, and quality
            contribute to the company score
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleSaveWeights}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end"
          >
            <NumberInput
              label="Approved Points Weight"
              min="0"
              step="0.1"
              value={String(weights.pointsWeight)}
              onChange={(e) =>
                setWeights((w) => ({
                  ...w,
                  pointsWeight: Number.parseFloat(e.target.value || "0") || 0,
                }))
              }
            />
            <NumberInput
              label="Completion% Weight"
              min="0"
              step="0.1"
              value={String(weights.completionWeight)}
              onChange={(e) =>
                setWeights((w) => ({
                  ...w,
                  completionWeight:
                    Number.parseFloat(e.target.value || "0") || 0,
                }))
              }
            />
            <NumberInput
              label="On-Time% Weight"
              min="0"
              step="0.1"
              value={String(weights.onTimeWeight)}
              onChange={(e) =>
                setWeights((w) => ({
                  ...w,
                  onTimeWeight: Number.parseFloat(e.target.value || "0") || 0,
                }))
              }
            />
            <NumberInput
              label="Quality Weight"
              min="0"
              step="1"
              value={String(weights.qualityWeight)}
              onChange={(e) =>
                setWeights((w) => ({
                  ...w,
                  qualityWeight: Number.parseFloat(e.target.value || "0") || 0,
                }))
              }
            />
            <Button type="submit" size="sm">
              Update Formula
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
