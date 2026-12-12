import * as React from "react"
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/common"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { formatMoney } from "@/modules/finance/utils/formatters"

interface ChartFrameProps {
  title: string
  description?: string
  isLoading?: boolean
  error?: string | null
  isEmpty?: boolean
  emptyTitle?: string
  children: React.ReactNode
}

const ChartFrame: React.FC<ChartFrameProps> = ({
  title,
  description,
  isLoading = false,
  error = null,
  isEmpty = false,
  emptyTitle = "No chart data for selected filters",
  children,
}) => {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <LoadingSkeleton className="h-52 w-full" />
        ) : error ? (
          <ErrorState title="Chart error" message={error} />
        ) : isEmpty ? (
          <EmptyState
            title={emptyTitle}
            description="Adjust your date range or module filters to view trend visualizations."
          />
        ) : (
          children
        )}
      </CardContent>
    </Card>
  )
}

const PIE_PALETTE = [
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#64748b",
]

export const RevenueGrowthLineChart: React.FC<{
  data: Array<{ label: string; value: number }>
  currency: string
  isLoading?: boolean
  error?: string | null
}> = ({ data, currency, isLoading, error }) => {
  const maxVal = Math.max(1, ...data.map((d) => d.value))
  const width = 460
  const height = 160
  const padX = 28
  const padY = 18

  const points = data.map((d, idx) => {
    const x =
      data.length === 1
        ? width / 2
        : padX + (idx * (width - padX * 2)) / (data.length - 1)
    const y =
      height - padY - (d.value / maxVal) * (height - padY * 2)
    return { x, y, ...d }
  })

  const polylinePts = points.map((p) => `${p.x},${p.y}`).join(" ")

  return (
    <ChartFrame
      title="Revenue Trend"
      description="Cash receipts trajectory across active filter periods"
      isLoading={isLoading}
      error={error}
      isEmpty={data.length === 0}
    >
      <div className="space-y-3">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-44 w-full overflow-visible"
          role="img"
          aria-label="Revenue trend line chart"
        >
          <line
            x1={padX}
            y1={height - padY}
            x2={width - padX}
            y2={height - padY}
            stroke="currentColor"
            strokeOpacity={0.15}
          />
          {points.length > 1 && (
            <polyline
              fill="none"
              stroke="#10b981"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polylinePts}
            />
          )}
          {points.map((pt) => (
            <g key={pt.label}>
              <circle cx={pt.x} cy={pt.y} r={4.5} fill="#10b981">
                <title>
                  {pt.label}: {formatMoney(pt.value, currency)}
                </title>
              </circle>
              <text
                x={pt.x}
                y={height - 2}
                textAnchor="middle"
                fontSize="10"
                fill="currentColor"
                opacity={0.7}
              >
                {pt.label}
              </text>
            </g>
          ))}
        </svg>
        <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
          {points.map((pt) => (
            <span key={pt.label}>
              {pt.label}:{" "}
              <strong className="text-foreground">
                {formatMoney(pt.value, currency)}
              </strong>
            </span>
          ))}
        </div>
      </div>
    </ChartFrame>
  )
}

export const MonthlyCashBarChart: React.FC<{
  data: Array<{ month: string; income: number; expenses: number }>
  currency: string
  isLoading?: boolean
  error?: string | null
}> = ({ data, currency, isLoading, error }) => {
  const maxVal = Math.max(
    1,
    ...data.flatMap((d) => [d.income, d.expenses])
  )

  return (
    <ChartFrame
      title="Monthly Income vs Expenses"
      description="Cash-basis monthly comparison"
      isLoading={isLoading}
      error={error}
      isEmpty={data.length === 0}
    >
      <div className="space-y-4">
        <div className="flex items-end gap-4 overflow-x-auto pb-1">
          {data.map((row) => {
            const incPct = Math.round((row.income / maxVal) * 100)
            const expPct = Math.round((row.expenses / maxVal) * 100)
            return (
              <div
                key={row.month}
                className="flex min-w-20 flex-1 flex-col items-center gap-2"
              >
                <div className="flex h-36 w-full items-end justify-center gap-1.5 rounded-md bg-muted/30 p-2">
                  <div
                    className="w-4 rounded-t bg-emerald-500 transition-all"
                    style={{ height: `${Math.max(4, incPct)}%` }}
                    title={`Income: ${formatMoney(row.income, currency)}`}
                  />
                  <div
                    className="w-4 rounded-t bg-rose-500 transition-all"
                    style={{ height: `${Math.max(4, expPct)}%` }}
                    title={`Expenses: ${formatMoney(row.expenses, currency)}`}
                  />
                </div>
                <span className="text-xs font-medium text-muted-foreground">
                  {row.month}
                </span>
              </div>
            )
          })}
        </div>
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
            Cash Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" />
            Cash Expenses
          </span>
        </div>
      </div>
    </ChartFrame>
  )
}

export const CategoryDonutChart: React.FC<{
  data: Array<{ categoryName: string; amount: number; percentage: number }>
  currency: string
  isLoading?: boolean
  error?: string | null
}> = ({ data, currency, isLoading, error }) => {
  const nonZero = data.filter((d) => d.amount > 0)
  const total = nonZero.reduce((s, d) => s + d.amount, 0)
  const radius = 52
  const circumference = 2 * Math.PI * radius

  const segments = nonZero.map((d, idx) => {
    const length = total > 0 ? (d.amount / total) * circumference : 0
    const precedingSum = nonZero
      .slice(0, idx)
      .reduce((acc, item) => acc + item.amount, 0)
    const offset = total > 0 ? (precedingSum / total) * circumference : 0
    return {
      ...d,
      color: PIE_PALETTE[idx % PIE_PALETTE.length],
      dashArray: `${length} ${circumference}`,
      dashOffset: -offset,
    }
  })

  return (
    <ChartFrame
      title="Expense Categories Distribution"
      description="Cash expense breakdown by category"
      isLoading={isLoading}
      error={error}
      isEmpty={nonZero.length === 0}
    >
      <div className="flex flex-col items-center gap-6 sm:flex-row">
        <svg
          width="140"
          height="140"
          viewBox="0 0 140 140"
          className="shrink-0 -rotate-90"
          role="img"
          aria-label="Expense categories donut chart"
        >
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.1}
            strokeWidth="22"
          />
          {segments.map((seg) => (
            <circle
              key={seg.categoryName}
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth="22"
              strokeDasharray={seg.dashArray}
              strokeDashoffset={seg.dashOffset}
            >
              <title>
                {seg.categoryName}: {formatMoney(seg.amount, currency)} (
                {seg.percentage}%)
              </title>
            </circle>
          ))}
        </svg>
        <div className="flex-1 space-y-2 text-xs">
          {segments.map((seg) => (
            <div
              key={seg.categoryName}
              className="flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                <span>{seg.categoryName}</span>
              </span>
              <span className="font-semibold">
                {formatMoney(seg.amount, currency)} ({seg.percentage}%)
              </span>
            </div>
          ))}
        </div>
      </div>
    </ChartFrame>
  )
}

export const PipelineFunnelChart: React.FC<{
  stages: Array<{
    stageId: string
    stageName: string
    pipelineName: string
    count: number
    probability: number
  }>
  isLoading?: boolean
  error?: string | null
}> = ({ stages, isLoading, error }) => {
  const maxCount = Math.max(1, ...stages.map((s) => s.count))

  return (
    <ChartFrame
      title="CRM Pipeline Stage Funnel"
      description="Lead volume across filtered pipeline stages"
      isLoading={isLoading}
      error={error}
      isEmpty={stages.length === 0}
    >
      <div className="space-y-2.5">
        {stages.map((st) => {
          const widthPct = Math.round((st.count / maxCount) * 100)
          return (
            <div key={st.stageId} className="space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium">
                  {st.stageName}{" "}
                  <span className="text-muted-foreground">
                    ({st.pipelineName})
                  </span>
                </span>
                <span className="font-semibold">
                  {st.count} leads ({st.probability}% prob)
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${Math.max(st.count > 0 ? 8 : 0, widthPct)}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </ChartFrame>
  )
}

export const PerformanceBarChart: React.FC<{
  rows: Array<{ name: string; approvedPoints: number; completionRate: number }>
  isLoading?: boolean
  error?: string | null
}> = ({ rows, isLoading, error }) => {
  const maxPts = Math.max(1, ...rows.map((r) => r.approvedPoints))

  return (
    <ChartFrame
      title="Employee Performance Points Comparison"
      description="Approved points only (attendance metrics remain separate)"
      isLoading={isLoading}
      error={error}
      isEmpty={rows.length === 0}
    >
      <div className="space-y-3">
        {rows.map((r) => {
          const widthPct = Math.round((r.approvedPoints / maxPts) * 100)
          return (
            <div key={r.name} className="space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium">{r.name}</span>
                <span className="text-muted-foreground">
                  <strong className="text-foreground">
                    {r.approvedPoints} pts
                  </strong>{" "}
                  · {r.completionRate}% task completion
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-all"
                  style={{
                    width: `${Math.max(r.approvedPoints > 0 ? 6 : 0, widthPct)}%`,
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </ChartFrame>
  )
}

export const CompletionProgressChart: React.FC<{
  projects: Array<{
    projectId: string
    projectName: string
    completionRate: number
    status: string
    isDelayed: boolean
  }>
  isLoading?: boolean
  error?: string | null
}> = ({ projects, isLoading, error }) => {
  return (
    <ChartFrame
      title="Project Task Completion Progress"
      description="Real task completion ratio and schedule status per project"
      isLoading={isLoading}
      error={error}
      isEmpty={projects.length === 0}
    >
      <div className="space-y-3">
        {projects.map((p) => (
          <div key={p.projectId} className="space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium">
                {p.projectName}{" "}
                <span className="text-muted-foreground">({p.status})</span>
              </span>
              <span
                className={
                  p.isDelayed ? "font-semibold text-rose-600" : "font-semibold"
                }
              >
                {p.completionRate}%{p.isDelayed ? " · Delayed" : ""}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={
                  p.isDelayed
                    ? "h-full rounded-full bg-rose-500 transition-all"
                    : "h-full rounded-full bg-emerald-500 transition-all"
                }
                style={{ width: `${p.completionRate}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </ChartFrame>
  )
}
