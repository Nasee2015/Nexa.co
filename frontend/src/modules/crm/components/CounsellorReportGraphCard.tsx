import * as React from "react";
import { BarChart3, TrendingUp } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components";
import {
  buildCurvedSvgPath,
  cn,
  formatDate,
  type CounsellorPeriodReportMetrics,
  type CounsellorReportGraphBucket,
} from "@/utils";
import type { CounsellorReportPeriod } from "@/types";

export interface CounsellorReportGraphCardProps {
  readonly preset: CounsellorReportPeriod;
  readonly startIso: string;
  readonly endIso: string;
  readonly chartType: "bar" | "line";
  readonly metrics: CounsellorPeriodReportMetrics;
  readonly buckets: readonly CounsellorReportGraphBucket[];
  readonly todaySummary: CounsellorPeriodReportMetrics;
  readonly weekSummary: CounsellorPeriodReportMetrics;
  readonly monthSummary: CounsellorPeriodReportMetrics;
}

type SeriesKey =
  | "all"
  | "assignedLeads"
  | "attemptedCalls"
  | "connectedLeads"
  | "processingLeads"
  | "stuckLeads"
  | "demosBooked"
  | "admissions";

const SERIES_DEFS = [
  {
    key: "assignedLeads" as const,
    label: "Total Assigned Leads",
    shortLabel: "Assigned",
    color: "#64748B",
    dotClass: "bg-slate-500",
  },
  {
    key: "attemptedCalls" as const,
    label: "Attempted Calls",
    shortLabel: "Attempted",
    color: "#4338CA",
    dotClass: "bg-indigo-700",
  },
  {
    key: "connectedLeads" as const,
    label: "Total Connected Leads",
    shortLabel: "Connected",
    color: "#2563EB",
    dotClass: "bg-[#2563EB]",
  },
  {
    key: "processingLeads" as const,
    label: "Processing Stage Data",
    shortLabel: "Processing",
    color: "#0EA5E9",
    dotClass: "bg-[#0EA5E9]",
  },
  {
    key: "stuckLeads" as const,
    label: "Stuck Stage Data",
    shortLabel: "Stuck",
    color: "#0F172A",
    dotClass: "bg-slate-900",
  },
  {
    key: "demosBooked" as const,
    label: "Demo Booked Count",
    shortLabel: "Demos Booked",
    color: "#D97706",
    dotClass: "bg-[#D97706]",
  },
  {
    key: "admissions" as const,
    label: "Total Admissions",
    shortLabel: "Admissions",
    color: "#16A34A",
    dotClass: "bg-[#16A34A]",
  },
] as const;

export const CounsellorReportGraphCard: React.FC<CounsellorReportGraphCardProps> = ({
  preset,
  startIso,
  endIso,
  chartType,
  metrics,
  buckets,
  todaySummary,
  weekSummary,
  monthSummary,
}) => {
  const [selectedMetric, setSelectedMetric] = React.useState<SeriesKey>("all");
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const visibleSeries = React.useMemo(
    () =>
      selectedMetric === "all"
        ? [...SERIES_DEFS]
        : SERIES_DEFS.filter((s) => s.key === selectedMetric),
    [selectedMetric],
  );

  const hasAnyMetricValue =
    metrics.assignedLeads > 0 ||
    metrics.attemptedCalls > 0 ||
    metrics.connectedLeads > 0 ||
    metrics.processingLeads > 0 ||
    metrics.stuckLeads > 0 ||
    metrics.demosBooked > 0 ||
    metrics.admissions > 0;

  const maxLineValue = React.useMemo(() => {
    let peak = 1;
    for (const b of buckets) {
      for (const s of visibleSeries) {
        if (b[s.key] > peak) peak = b[s.key];
      }
    }
    return peak;
  }, [buckets, visibleSeries]);

  const maxBarValue = React.useMemo(() => {
    let peak = 1;
    for (const s of visibleSeries) {
      if (metrics[s.key] > peak) peak = metrics[s.key];
    }
    return peak;
  }, [metrics, visibleSeries]);

  const activeSeriesName =
    selectedMetric === "all"
      ? "All Metrics"
      : SERIES_DEFS.find((s) => s.key === selectedMetric)?.label ?? "Selected Metric";

  const chartSubtitle =
    preset === "day"
      ? `Today Bar Chart (${formatDate(startIso)}) — ${activeSeriesName}.`
      : preset === "week"
        ? `Weekdays Line Chart (${formatDate(startIso)} – ${formatDate(endIso)}) — ${activeSeriesName}.`
        : preset === "month"
          ? `Monthly Line Chart (${formatDate(startIso)} – ${formatDate(endIso)}) — ${activeSeriesName}.`
          : `Trend Line Chart (${preset === "total" && startIso === "1970-01-01" ? "All Time" : `${formatDate(startIso)} – ${formatDate(endIso)}`}) — ${activeSeriesName}.`;

  return (
    <div className="space-y-3">
      <Card className="border-border bg-white shadow-2xs">
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                {chartType === "bar" ? (
                  <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
                ) : (
                  <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
                )}
                {preset === "day"
                  ? "Today Performance Bar Chart"
                  : preset === "week"
                    ? "Weekly Weekday Comparison Line Chart"
                    : preset === "month"
                      ? "Monthly Performance Line Chart"
                      : "Counsellor Performance Line Chart"}
              </CardTitle>
              <CardDescription className="text-xs">{chartSubtitle}</CardDescription>
            </div>
            <div className="rounded-lg border border-primary/20 bg-blue-50/70 px-3 py-1.5 text-right">
              <p className="text-[11px] font-medium text-muted-foreground">
                Processing → Admission Conv %
              </p>
              <p className="text-lg font-bold text-primary tabular-nums">
                {metrics.conversionRate}%{" "}
                <span className="text-[11px] font-normal text-muted-foreground">
                  ({metrics.admissions}/{metrics.processingStageBase})
                </span>
              </p>
            </div>
          </div>

          {/* 7 Metric Summary Cards (clickable to isolate a graph) */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {SERIES_DEFS.map((item) => {
              const active = selectedMetric === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setSelectedMetric((prev) => (prev === item.key ? "all" : item.key))
                  }
                  className={cn(
                    "rounded-lg border px-3 py-2 text-left transition-colors",
                    active
                      ? "border-primary bg-blue-50"
                      : "border-border bg-secondary/40 hover:bg-secondary/70",
                  )}
                >
                  <div className="flex items-center gap-1.5">
                    <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", item.dotClass)} />
                    <span className="truncate text-[11px] font-medium text-muted-foreground">
                      {item.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xl font-bold text-foreground tabular-nums">
                    {metrics[item.key]}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Explicit Separate Graph Selector for Week / Month / Day */}
          <div
            role="group"
            aria-label="Select graph to view separately"
            className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-secondary/30 px-2.5 py-2"
          >
            <span className="mr-1 text-[11px] font-semibold text-muted-foreground">
              Select Graph:
            </span>
            <Button
              type="button"
              size="sm"
              variant={selectedMetric === "all" ? "default" : "outline"}
              onClick={() => setSelectedMetric("all")}
              className="h-7 px-2.5 text-[11px]"
            >
              All Metrics
            </Button>
            {SERIES_DEFS.map((item) => {
              const active = selectedMetric === item.key;
              return (
                <Button
                  key={item.key}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  onClick={() => setSelectedMetric(item.key)}
                  className="h-7 gap-1.5 px-2.5 text-[11px]"
                >
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      active ? "bg-white" : item.dotClass,
                    )}
                  />
                  {item.shortLabel}
                </Button>
              );
            })}
          </div>
        </CardHeader>

        <CardContent>
          {!hasAnyMetricValue ? (
            <EmptyState
              title="No Report Activity in Selected Period"
              description="Assigned leads, connected leads, processing, stuck, demos booked, and admissions will display on the graph."
              className="py-6"
            />
          ) : chartType === "bar" ? (
            /* DAY REPORT: BAR CHART */
            <div className="rounded-lg border border-border bg-secondary/20 p-4">
              <div className="overflow-x-auto pb-1">
                {(() => {
                  const svgWidth = 640;
                  const svgHeight = 230;
                  const padLeft = 36;
                  const padRight = 24;
                  const padTop = 28;
                  const padBottom = 42;
                  const plotWidth = svgWidth - padLeft - padRight;
                  const plotHeight = svgHeight - padTop - padBottom;
                  const barSlot = plotWidth / Math.max(1, visibleSeries.length);
                  const barWidth = Math.min(72, barSlot * 0.56);
                  const ticks = [maxBarValue, Math.ceil(maxBarValue / 2), 0];

                  const getY = (val: number) =>
                    padTop + plotHeight - (val / maxBarValue) * plotHeight;

                  return (
                    <svg
                      role="img"
                      aria-label="Day Report Bar Chart"
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      className="h-56 w-full min-w-[460px] select-none"
                    >
                      {ticks.map((tick, tIdx) => {
                        const yPos = getY(tick);
                        return (
                          <g key={`${tIdx}-${tick}`}>
                            <line
                              x1={padLeft}
                              x2={svgWidth - padRight}
                              y1={yPos}
                              y2={yPos}
                              stroke="#E2E8F0"
                              strokeDasharray="4 4"
                              strokeWidth={1}
                            />
                            <text
                              x={padLeft - 8}
                              y={yPos + 3.5}
                              textAnchor="end"
                              fill="#64748B"
                              fontSize="10"
                            >
                              {tick}
                            </text>
                          </g>
                        );
                      })}

                      {visibleSeries.map((item, idx) => {
                        const val = metrics[item.key];
                        const centerX = padLeft + idx * barSlot + barSlot / 2;
                        const xPos = centerX - barWidth / 2;
                        const yPos = getY(val);
                        const barHeight = Math.max(2, padTop + plotHeight - yPos);
                        return (
                          <g key={item.key}>
                            <rect
                              x={xPos}
                              y={yPos}
                              width={barWidth}
                              height={barHeight}
                              rx={6}
                              fill={item.color}
                            />
                            <text
                              x={centerX}
                              y={Math.max(14, yPos - 6)}
                              textAnchor="middle"
                              fill="#1E293B"
                              fontSize="12"
                              fontWeight="700"
                            >
                              {val}
                            </text>
                            <text
                              x={centerX}
                              y={svgHeight - 16}
                              textAnchor="middle"
                              fill="#475569"
                              fontSize="11"
                              fontWeight="600"
                            >
                              {item.shortLabel}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            </div>
          ) : (
            /* WEEK (WEEKDAYS) / MONTH / TOTAL / CUSTOM: LINE CHART */
            <div className="space-y-3 rounded-lg border border-border bg-secondary/20 p-3">
              {hoveredIdx !== null && buckets[hoveredIdx] ? (
                <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-white px-3 py-1.5 text-xs">
                  <span className="font-semibold text-foreground">
                    {buckets[hoveredIdx].label}:
                  </span>
                  {visibleSeries.map((s) => (
                    <span key={s.key} className="inline-flex items-center gap-1">
                      <span className={cn("h-2 w-2 rounded-full", s.dotClass)} />
                      <span className="text-muted-foreground">{s.shortLabel}:</span>
                      <strong className="text-foreground tabular-nums">
                        {buckets[hoveredIdx][s.key]}
                      </strong>
                    </span>
                  ))}
                </div>
              ) : null}

              <div className="overflow-x-auto pb-1">
                {(() => {
                  const count = buckets.length;
                  const svgWidth = Math.max(540, count * 66);
                  const svgHeight = 230;
                  const padLeft = 36;
                  const padRight = 22;
                  const padTop = 24;
                  const padBottom = 36;
                  const plotWidth = svgWidth - padLeft - padRight;
                  const plotHeight = svgHeight - padTop - padBottom;
                  const baseY = padTop + plotHeight;
                  const gradPrefix = `counsellor-curve-${preset}`;

                  const getX = (idx: number) =>
                    count <= 1 ? padLeft + plotWidth / 2 : padLeft + (idx / (count - 1)) * plotWidth;
                  const getY = (val: number) =>
                    padTop + plotHeight - (val / maxLineValue) * plotHeight;
                  const ticks = [maxLineValue, Math.ceil(maxLineValue / 2), 0];

                  return (
                    <svg
                      role="img"
                      aria-label="Counsellor Report Curved Line Chart"
                      viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                      className="h-56 w-full min-w-[460px] select-none"
                      onMouseLeave={() => setHoveredIdx(null)}
                    >
                      <defs>
                        {visibleSeries.map((s) => (
                          <linearGradient
                            key={s.key}
                            id={`${gradPrefix}-${s.key}`}
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
                            <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
                          </linearGradient>
                        ))}
                      </defs>
                      {ticks.map((tick, tIdx) => {
                        const yPos = getY(tick);
                        return (
                          <g key={`${tIdx}-${tick}`}>
                            <line
                              x1={padLeft}
                              x2={svgWidth - padRight}
                              y1={yPos}
                              y2={yPos}
                              stroke="#E2E8F0"
                              strokeDasharray="4 4"
                              strokeWidth={1}
                            />
                            <text
                              x={padLeft - 8}
                              y={yPos + 3.5}
                              textAnchor="end"
                              fill="#64748B"
                              fontSize="10"
                            >
                              {tick}
                            </text>
                          </g>
                        );
                      })}

                      {hoveredIdx !== null && hoveredIdx < count ? (
                        <line
                          x1={getX(hoveredIdx)}
                          x2={getX(hoveredIdx)}
                          y1={padTop}
                          y2={padTop + plotHeight}
                          stroke="#94A3B8"
                          strokeDasharray="3 3"
                          strokeWidth={1}
                        />
                      ) : null}

                      {visibleSeries.map((s) => {
                        const coords = buckets.map((b, idx) => ({
                          x: getX(idx),
                          y: getY(b[s.key]),
                          val: b[s.key],
                          label: b.label,
                        }));
                        const curvePath = buildCurvedSvgPath(coords, padTop, baseY);
                        const areaPath =
                          visibleSeries.length === 1 && coords.length > 1
                            ? `${curvePath} L ${coords[coords.length - 1].x.toFixed(2)} ${baseY.toFixed(2)} L ${coords[0].x.toFixed(2)} ${baseY.toFixed(2)} Z`
                            : null;
                        return (
                          <g key={s.key}>
                            {areaPath ? (
                              <path d={areaPath} fill={`url(#${gradPrefix}-${s.key})`} />
                            ) : null}
                            {coords.length > 1 ? (
                              <path
                                fill="none"
                                stroke={s.color}
                                strokeWidth={2.5}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d={curvePath}
                              />
                            ) : null}
                            {coords.map((c, cIdx) => {
                              const isHovered = hoveredIdx === cIdx;
                              return (
                                <g key={`${s.key}-${cIdx}`}>
                                  <circle
                                    cx={c.x}
                                    cy={c.y}
                                    r={isHovered ? 5 : 3.5}
                                    fill={s.color}
                                    stroke="#FFFFFF"
                                    strokeWidth={1.5}
                                  />
                                  {c.val > 0 && (coords.length <= 12 || isHovered || visibleSeries.length === 1) ? (
                                    <text
                                      x={c.x}
                                      y={Math.max(12, c.y - 8)}
                                      textAnchor="middle"
                                      fill={s.color}
                                      fontSize="10"
                                      fontWeight="700"
                                    >
                                      {c.val}
                                    </text>
                                  ) : null}
                                </g>
                              );
                            })}
                          </g>
                        );
                      })}

                      {buckets.map((b, idx) => {
                        const x = getX(idx);
                        const labelStep = count > 18 ? 3 : count > 10 ? 2 : 1;
                        const showLabel = idx % labelStep === 0 || idx === count - 1;
                        const colW = count > 1 ? plotWidth / (count - 1) : plotWidth;
                        return (
                          <g key={b.key}>
                            {showLabel ? (
                              <text
                                x={x}
                                y={svgHeight - 10}
                                textAnchor="middle"
                                fill={hoveredIdx === idx ? "#1E293B" : "#64748B"}
                                fontSize="10"
                                fontWeight={hoveredIdx === idx ? "700" : "500"}
                              >
                                {b.label}
                              </text>
                            ) : null}
                            <rect
                              x={Math.max(padLeft, x - colW / 2)}
                              y={padTop}
                              width={Math.max(14, colW)}
                              height={plotHeight}
                              fill="transparent"
                              onMouseEnter={() => setHoveredIdx(idx)}
                            />
                          </g>
                        );
                      })}
                    </svg>
                  );
                })()}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Today / Week / Month Comparison Summary Table */}
      <Card className="border-border bg-white shadow-2xs">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">
            Today · Week · Month Summary Comparison
          </CardTitle>
          <CardDescription className="text-xs">
            Conversion % is calculated strictly from Processing Stage leads to Admissions (excludes Enquiries &amp; Stuck leads).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">Metric</th>
                  <th className="py-2 px-3 text-right font-medium">Today</th>
                  <th className="py-2 px-3 text-right font-medium">This Week</th>
                  <th className="py-2 pl-3 text-right font-medium">This Month</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                <tr>
                  <td className="py-2 pr-3 font-medium text-foreground">Total Assigned Leads</td>
                  <td className="py-2 px-3 text-right font-bold tabular-nums">{todaySummary.assignedLeads}</td>
                  <td className="py-2 px-3 text-right font-bold tabular-nums">{weekSummary.assignedLeads}</td>
                  <td className="py-2 pl-3 text-right font-bold tabular-nums">{monthSummary.assignedLeads}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-medium text-indigo-700">Attempted Calls</td>
                  <td className="py-2 px-3 text-right font-bold text-indigo-700 tabular-nums">{todaySummary.attemptedCalls}</td>
                  <td className="py-2 px-3 text-right font-bold text-indigo-700 tabular-nums">{weekSummary.attemptedCalls}</td>
                  <td className="py-2 pl-3 text-right font-bold text-indigo-700 tabular-nums">{monthSummary.attemptedCalls}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-medium text-primary">Total Connected Leads</td>
                  <td className="py-2 px-3 text-right font-bold text-primary tabular-nums">{todaySummary.connectedLeads}</td>
                  <td className="py-2 px-3 text-right font-bold text-primary tabular-nums">{weekSummary.connectedLeads}</td>
                  <td className="py-2 pl-3 text-right font-bold text-primary tabular-nums">{monthSummary.connectedLeads}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-medium text-sky-700">Processing Stage Data</td>
                  <td className="py-2 px-3 text-right font-bold text-sky-700 tabular-nums">{todaySummary.processingLeads}</td>
                  <td className="py-2 px-3 text-right font-bold text-sky-700 tabular-nums">{weekSummary.processingLeads}</td>
                  <td className="py-2 pl-3 text-right font-bold text-sky-700 tabular-nums">{monthSummary.processingLeads}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-medium text-slate-900">Stuck Stage Data</td>
                  <td className="py-2 px-3 text-right font-bold text-slate-900 tabular-nums">{todaySummary.stuckLeads}</td>
                  <td className="py-2 px-3 text-right font-bold text-slate-900 tabular-nums">{weekSummary.stuckLeads}</td>
                  <td className="py-2 pl-3 text-right font-bold text-slate-900 tabular-nums">{monthSummary.stuckLeads}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-medium text-amber-700">Demo Booked Count</td>
                  <td className="py-2 px-3 text-right font-bold text-amber-700 tabular-nums">{todaySummary.demosBooked}</td>
                  <td className="py-2 px-3 text-right font-bold text-amber-700 tabular-nums">{weekSummary.demosBooked}</td>
                  <td className="py-2 pl-3 text-right font-bold text-amber-700 tabular-nums">{monthSummary.demosBooked}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-medium text-emerald-700">Total Admissions</td>
                  <td className="py-2 px-3 text-right font-bold text-emerald-700 tabular-nums">{todaySummary.admissions}</td>
                  <td className="py-2 px-3 text-right font-bold text-emerald-700 tabular-nums">{weekSummary.admissions}</td>
                  <td className="py-2 pl-3 text-right font-bold text-emerald-700 tabular-nums">{monthSummary.admissions}</td>
                </tr>
                <tr>
                  <td className="py-2 pr-3 font-medium text-foreground">
                    Conversion % (Processing → Admission)
                  </td>
                  <td className="py-2 px-3 text-right font-bold tabular-nums">{todaySummary.conversionRate}%</td>
                  <td className="py-2 px-3 text-right font-bold tabular-nums">{weekSummary.conversionRate}%</td>
                  <td className="py-2 pl-3 text-right font-bold tabular-nums">{monthSummary.conversionRate}%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
