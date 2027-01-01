import * as React from "react";
import { TrendingUp, Users } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components";
import type {
  CrmAdmissionRecord,
  CrmCallLogRecord,
  CrmDemoBookingRecord,
  CrmLeadRecord,
} from "@/types";
import {
  buildCeoOverviewCurvedSeries,
  buildCurvedSvgPath,
  cn,
  formatCeoPeriodSummary,
  formatDate,
  type CeoOverviewGraphMetricKey,
  type CeoPeriodPreset,
} from "@/utils";

export interface CeoOverviewCurvedGraphCardProps {
  readonly preset: CeoPeriodPreset;
  readonly bounds: { readonly startIso: string; readonly endIso: string };
  readonly selectedStaffIds: readonly string[];
  readonly activeStaff: ReadonlyArray<{ readonly userId: string; readonly fullName: string }>;
  readonly leads: readonly CrmLeadRecord[];
  readonly assignments: ReadonlyArray<{ leadId: string; assignedTo: string; assignedAt: string }>;
  readonly callLogs: readonly CrmCallLogRecord[];
  readonly demos: readonly CrmDemoBookingRecord[];
  readonly admissions: readonly CrmAdmissionRecord[];
}

const OVERVIEW_SERIES = [
  {
    key: "assignedLeads" as const,
    label: "Assigned Leads",
    color: "#2563EB",
    dotClass: "bg-[#2563EB]",
  },
  {
    key: "attemptedCalls" as const,
    label: "Attempted Calls",
    color: "#9333EA",
    dotClass: "bg-purple-600",
  },
  {
    key: "callConnected" as const,
    label: "Call Connected",
    color: "#0EA5E9",
    dotClass: "bg-[#0EA5E9]",
  },
  {
    key: "demoConverted" as const,
    label: "Demo Converted",
    color: "#D97706",
    dotClass: "bg-[#D97706]",
  },
  {
    key: "processingStageCount" as const,
    label: "Processing Stage",
    color: "#6366F1",
    dotClass: "bg-indigo-500",
  },
  {
    key: "deadStageCount" as const,
    label: "Dead Stage",
    color: "#DC2626",
    dotClass: "bg-[#DC2626]",
  },
  {
    key: "admissions" as const,
    label: "Admissions",
    color: "#16A34A",
    dotClass: "bg-[#16A34A]",
  },
];

const STAFF_LINE_COLORS = [
  "#2563EB",
  "#16A34A",
  "#D97706",
  "#9333EA",
  "#0EA5E9",
  "#DC2626",
  "#0D9488",
  "#DB2777",
];

export const CeoOverviewCurvedGraphCard: React.FC<CeoOverviewCurvedGraphCardProps> = ({
  preset,
  bounds,
  selectedStaffIds,
  activeStaff,
  leads,
  assignments,
  callLogs,
  demos,
  admissions,
}) => {
  const [viewMode, setViewMode] = React.useState<"auto" | "metrics" | "compare">("auto");
  const [selectedMetric, setSelectedMetric] = React.useState<"all" | CeoOverviewGraphMetricKey>("all");
  const [compareMetric, setCompareMetric] =
    React.useState<CeoOverviewGraphMetricKey>("callConnected");
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const effectiveMode: "metrics" | "compare" =
    viewMode === "auto"
      ? selectedStaffIds.length >= 2
        ? "compare"
        : "metrics"
      : viewMode;

  const comparedStaffList = React.useMemo(() => {
    if (selectedStaffIds.length > 0) {
      return activeStaff.filter((s) => selectedStaffIds.includes(s.userId));
    }
    return activeStaff.slice(0, 6);
  }, [activeStaff, selectedStaffIds]);

  const series = React.useMemo(
    () =>
      buildCeoOverviewCurvedSeries({
        preset,
        startIso: bounds.startIso,
        endIso: bounds.endIso,
        staffIds: selectedStaffIds,
        comparisonStaffIds: comparedStaffList.map((s) => s.userId),
        leads,
        assignments,
        callLogs,
        demos,
        admissions,
      }),
    [
      admissions,
      assignments,
      bounds.endIso,
      bounds.startIso,
      callLogs,
      comparedStaffList,
      demos,
      leads,
      preset,
      selectedStaffIds,
    ],
  );

  const staffComparisonTotals = React.useMemo(
    () =>
      comparedStaffList.map((staff) => {
        const uid = staff.userId;
        const sums = series.buckets.reduce(
          (acc, b) => {
            const st = b.byStaff[uid];
            if (!st) return acc;
            return {
              assignedLeads: acc.assignedLeads + st.assignedLeads,
              attemptedCalls: acc.attemptedCalls + st.attemptedCalls,
              callConnected: acc.callConnected + st.callConnected,
              demoConverted: acc.demoConverted + st.demoConverted,
              processingStageCount: acc.processingStageCount + st.processingStageCount,
              deadStageCount: acc.deadStageCount + st.deadStageCount,
              admissions: acc.admissions + st.admissions,
            };
          },
          {
            assignedLeads: 0,
            attemptedCalls: 0,
            callConnected: 0,
            demoConverted: 0,
            processingStageCount: 0,
            deadStageCount: 0,
            admissions: 0,
          },
        );
        return {
          userId: uid,
          fullName: staff.fullName,
          ...sums,
        };
      }),
    [comparedStaffList, series.buckets],
  );

  const chartLines = React.useMemo(() => {
    if (effectiveMode === "compare") {
      return comparedStaffList.map((staff, idx) => ({
        key: staff.userId,
        label: staff.fullName,
        color: STAFF_LINE_COLORS[idx % STAFF_LINE_COLORS.length],
        getVal: (b: (typeof series.buckets)[number]) =>
          b.byStaff[staff.userId]?.[compareMetric] ?? 0,
        total: staffComparisonTotals.find((r) => r.userId === staff.userId)?.[compareMetric] ?? 0,
      }));
    }

    const visibleMetricDefs =
      selectedMetric === "all"
        ? OVERVIEW_SERIES
        : OVERVIEW_SERIES.filter((m) => m.key === selectedMetric);

    return visibleMetricDefs.map((m) => ({
      key: m.key,
      label: m.label,
      color: m.color,
      getVal: (b: (typeof series.buckets)[number]) => b[m.key],
      total: series.totals[m.key],
    }));
  }, [
    compareMetric,
    comparedStaffList,
    effectiveMode,
    selectedMetric,
    series,
    staffComparisonTotals,
  ]);

  const maxYValue = React.useMemo(() => {
    let peak = 0;
    for (const b of series.buckets) {
      for (const line of chartLines) {
        const val = line.getVal(b);
        if (val > peak) peak = val;
      }
    }
    return Math.max(4, peak);
  }, [chartLines, series.buckets]);

  const hasAnyValue = React.useMemo(
    () => series.buckets.some((b) => chartLines.some((line) => line.getVal(b) > 0)),
    [chartLines, series.buckets],
  );

  const gradientId = React.useId();

  const scopeSummaryLabel =
    selectedStaffIds.length === 0
      ? "All Staff"
      : comparedStaffList.map((s) => s.fullName).join(", ");

  return (
    <Card className="border-border bg-white shadow-2xs">
      <CardHeader className="space-y-2.5 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
              {effectiveMode === "compare"
                ? "Staff Comparison Curved Line Chart"
                : "CEO Overview Curved Line Chart"}
            </CardTitle>
            <CardDescription className="text-xs">
              {formatCeoPeriodSummary(preset, bounds, formatDate)} · {scopeSummaryLabel}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode("metrics")}
              className={cn(
                "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                effectiveMode === "metrics"
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-white text-muted-foreground hover:bg-secondary/60",
              )}
            >
              Stage Metrics
            </button>
            <button
              type="button"
              onClick={() => setViewMode("compare")}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                effectiveMode === "compare"
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-white text-muted-foreground hover:bg-secondary/60",
              )}
            >
              <Users className="h-3 w-3" aria-hidden="true" />
              Compare Staff ({comparedStaffList.length})
            </button>
          </div>
        </div>

        {effectiveMode === "compare" ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">Metric:</span>
            {OVERVIEW_SERIES.map((item) => {
              const active = compareMetric === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setCompareMetric(item.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    active
                      ? "border-primary bg-blue-50 text-primary"
                      : "border-border bg-white text-muted-foreground hover:bg-secondary/60",
                  )}
                >
                  <span className={cn("h-2 w-2 rounded-full", item.dotClass)} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedMetric("all")}
              className={cn(
                "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                selectedMetric === "all"
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-white text-muted-foreground hover:bg-secondary/60",
              )}
            >
              All Metrics
            </button>
            {OVERVIEW_SERIES.map((item) => {
              const active = selectedMetric === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setSelectedMetric((prev) => (prev === item.key ? "all" : item.key))
                  }
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    active
                      ? "border-primary bg-blue-50 text-primary"
                      : "border-border bg-white text-muted-foreground hover:bg-secondary/60",
                  )}
                >
                  <span className={cn("h-2 w-2 rounded-full", item.dotClass)} />
                  <span>{item.label}</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {series.totals[item.key]}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-3">
        {chartLines.length === 0 ? (
          <EmptyState
            title="Select Staff to Compare"
            description="Choose 1 or more active staff members above to view their curved trend comparison."
            className="py-5"
          />
        ) : !hasAnyValue ? (
          <EmptyState
            title="No Activity Recorded in Selected Scope"
            description="Assigned leads, calls, demos, processing/dead stage updates, and admissions will plot here as smooth curves."
            className="py-5"
          />
        ) : (
          <div className="space-y-2.5 rounded-lg border border-border bg-secondary/20 p-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              {chartLines.map((line) => (
                <span key={line.key} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: line.color }}
                  />
                  <span className="font-medium text-foreground">{line.label}:</span>
                  <strong className="text-foreground tabular-nums">{line.total}</strong>
                </span>
              ))}
            </div>

            {hoveredIdx !== null && series.buckets[hoveredIdx] ? (
              <div className="flex flex-wrap items-center gap-2.5 rounded-md border border-border bg-white px-2.5 py-1.5 text-xs">
                <span className="font-semibold text-foreground">
                  {series.buckets[hoveredIdx].label}:
                </span>
                {chartLines.map((line) => (
                  <span key={line.key} className="inline-flex items-center gap-1">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: line.color }}
                    />
                    <span className="text-muted-foreground">{line.label}:</span>
                    <strong className="text-foreground tabular-nums">
                      {line.getVal(series.buckets[hoveredIdx])}
                    </strong>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="overflow-x-auto pb-1">
              {(() => {
                const count = series.buckets.length;
                const svgWidth = Math.max(540, count * 64);
                const svgHeight = 220;
                const padLeft = 36;
                const padRight = 22;
                const padTop = 22;
                const padBottom = 34;
                const plotWidth = svgWidth - padLeft - padRight;
                const plotHeight = svgHeight - padTop - padBottom;
                const baseY = padTop + plotHeight;

                const getX = (idx: number) =>
                  count <= 1
                    ? padLeft + plotWidth / 2
                    : padLeft + (idx / (count - 1)) * plotWidth;
                const getY = (val: number) => baseY - (val / maxYValue) * plotHeight;
                const ticks = [maxYValue, Math.ceil(maxYValue / 2), 0];

                return (
                  <svg
                    role="img"
                    aria-label="CEO Overview Curved Line Comparison Chart"
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    className="h-56 w-full min-w-[480px] select-none"
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <defs>
                      {chartLines.map((line) => (
                        <linearGradient
                          key={line.key}
                          id={`${gradientId}-${line.key}`}
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop offset="0%" stopColor={line.color} stopOpacity={0.18} />
                          <stop offset="100%" stopColor={line.color} stopOpacity={0} />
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
                        y2={baseY}
                        stroke="#94A3B8"
                        strokeDasharray="3 3"
                        strokeWidth={1}
                      />
                    ) : null}

                    {chartLines.map((line) => {
                      const coords = series.buckets.map((b, idx) => ({
                        x: getX(idx),
                        y: getY(line.getVal(b)),
                        val: line.getVal(b),
                        label: b.label,
                      }));
                      const linePath = buildCurvedSvgPath(coords, padTop, baseY);
                      const areaPath =
                        chartLines.length === 1 && coords.length >= 2
                          ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${baseY.toFixed(2)} L ${coords[0].x.toFixed(2)} ${baseY.toFixed(2)} Z`
                          : null;

                      return (
                        <g key={line.key}>
                          {areaPath ? (
                            <path d={areaPath} fill={`url(#${gradientId}-${line.key})`} />
                          ) : null}
                          {coords.length >= 2 ? (
                            <path
                              fill="none"
                              stroke={line.color}
                              strokeWidth={2.5}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d={linePath}
                            />
                          ) : null}
                          {coords.map((pt, idx) => (
                            <circle
                              key={`${line.key}-${idx}`}
                              cx={pt.x}
                              cy={pt.y}
                              r={hoveredIdx === idx ? 5 : 3.2}
                              fill={pt.val > 0 ? line.color : "#FFFFFF"}
                              stroke={line.color}
                              strokeWidth={2}
                            >
                              <title>{`${pt.label} · ${line.label}: ${pt.val}`}</title>
                            </circle>
                          ))}
                        </g>
                      );
                    })}

                    {series.buckets.map((b, idx) => {
                      const xPos = getX(idx);
                      const colW = count <= 1 ? plotWidth : plotWidth / count;
                      const showLabel =
                        count <= 14 ||
                        idx === 0 ||
                        idx === count - 1 ||
                        idx % Math.ceil(count / 8) === 0;
                      return (
                        <g key={b.key}>
                          {showLabel ? (
                            <text
                              x={xPos}
                              y={svgHeight - 10}
                              textAnchor="middle"
                              fill="#64748B"
                              fontSize="10"
                            >
                              {b.label}
                            </text>
                          ) : null}
                          <rect
                            x={xPos - colW / 2}
                            y={padTop}
                            width={Math.max(12, colW)}
                            height={plotHeight}
                            fill="transparent"
                            className="cursor-pointer"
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

        {comparedStaffList.length > 0 && staffComparisonTotals.length > 0 ? (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-secondary/40 text-[11px] font-semibold text-muted-foreground">
                  <th className="px-3 py-2">Staff</th>
                  <th className="px-2.5 py-2 text-right">Assigned</th>
                  <th className="px-2.5 py-2 text-right">Attempted</th>
                  <th className="px-2.5 py-2 text-right">Calls Connected</th>
                  <th className="px-2.5 py-2 text-right">Demo Converted</th>
                  <th className="px-2.5 py-2 text-right">Processing</th>
                  <th className="px-2.5 py-2 text-right">Dead Stage</th>
                  <th className="px-2.5 py-2 text-right">Admission</th>
                </tr>
              </thead>
              <tbody>
                {staffComparisonTotals.map((row, idx) => (
                  <tr
                    key={row.userId}
                    className="border-b border-border/60 last:border-0 hover:bg-secondary/20"
                  >
                    <td className="px-3 py-1.5 font-semibold text-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{
                            backgroundColor:
                              STAFF_LINE_COLORS[idx % STAFF_LINE_COLORS.length],
                          }}
                        />
                        {row.fullName}
                      </span>
                    </td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums">
                      {row.assignedLeads}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-medium text-purple-700 tabular-nums">
                      {row.attemptedCalls}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-medium text-primary tabular-nums">
                      {row.callConnected}
                    </td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums">
                      {row.demoConverted}
                    </td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums">
                      {row.processingStageCount}
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-red-600 tabular-nums">
                      {row.deadStageCount}
                    </td>
                    <td className="px-2.5 py-1.5 text-right font-bold text-emerald-700 tabular-nums">
                      {row.admissions}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};
