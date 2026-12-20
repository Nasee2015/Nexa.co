import * as React from "react";
import { RotateCcw, TrendingUp } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DateFilter,
  EmptyState,
  Label,
  Select,
} from "@/components";
import type {
  CrmAdmissionRecord,
  CrmCallLogRecord,
  CrmDemoBookingRecord,
  CrmEmployeeOption,
  CrmFollowupItem,
  CrmLeadRecord,
} from "@/types";
import {
  buildCrmActivitySeries,
  cn,
  collectActivityMonths,
  formatIsoMonthLabel,
  type CrmActivityBucket,
  type CrmActivityMetricMode,
} from "@/utils";

export interface CrmActivityGraphCardProps {
  title?: string;
  description?: string;
  leads: readonly CrmLeadRecord[];
  followups: readonly CrmFollowupItem[];
  callLogs: readonly CrmCallLogRecord[];
  demos: readonly CrmDemoBookingRecord[];
  admissions: readonly CrmAdmissionRecord[];
  employees: readonly CrmEmployeeOption[];
}

const METRIC_SWITCH_OPTIONS: Array<{
  key: CrmActivityMetricMode;
  label: string;
  colorClass: string;
  barColor: string;
}> = [
  {
    key: "all",
    label: "All Activity",
    colorClass: "bg-primary",
    barColor: "#2563EB",
  },
  {
    key: "demo",
    label: "Demo",
    colorClass: "bg-sky-500",
    barColor: "#0EA5E9",
  },
  {
    key: "admission",
    label: "Admission",
    colorClass: "bg-success",
    barColor: "#16A34A",
  },
  {
    key: "call_connected",
    label: "Call Connected",
    colorClass: "bg-primary",
    barColor: "#2563EB",
  },
  {
    key: "followup",
    label: "Follow-up",
    colorClass: "bg-warning",
    barColor: "#D97706",
  },
];

const SERIES_META = [
  {
    key: "callConnected" as const,
    mode: "call_connected" as const,
    label: "Call Connected",
    color: "#2563EB",
    dotClass: "bg-[#2563EB]",
  },
  {
    key: "demo" as const,
    mode: "demo" as const,
    label: "Demo",
    color: "#0EA5E9",
    dotClass: "bg-[#0EA5E9]",
  },
  {
    key: "admission" as const,
    mode: "admission" as const,
    label: "Admission",
    color: "#16A34A",
    dotClass: "bg-[#16A34A]",
  },
  {
    key: "followup" as const,
    mode: "followup" as const,
    label: "Follow-up",
    color: "#D97706",
    dotClass: "bg-[#D97706]",
  },
];

function getBucketSeriesValue(
  bucket: CrmActivityBucket,
  mode: Exclude<CrmActivityMetricMode, "all">,
): number {
  if (mode === "demo") return bucket.demo;
  if (mode === "admission") return bucket.admission;
  if (mode === "call_connected") return bucket.callConnected;
  return bucket.followup;
}

export const CrmActivityGraphCard: React.FC<CrmActivityGraphCardProps> = ({
  title = "Performance Activity Graph",
  description = "Switch between Demo, Admission, Call Connected, and Follow-up activity with Employee, Date, and Month filters.",
  leads,
  followups,
  callLogs,
  demos,
  admissions,
  employees,
}) => {
  const [metricMode, setMetricMode] = React.useState<CrmActivityMetricMode>("all");
  const [employeeId, setEmployeeId] = React.useState("all");
  const [monthFilter, setMonthFilter] = React.useState("all");
  const [dateFilter, setDateFilter] = React.useState("");

  const availableMonths = React.useMemo(
    () => collectActivityMonths({ leads, followups, callLogs, demos, admissions }),
    [admissions, callLogs, demos, followups, leads],
  );

  const series = React.useMemo(
    () =>
      buildCrmActivitySeries({
        leads,
        followups,
        callLogs,
        demos,
        admissions,
        employeeId,
        monthFilter,
        dateFilter,
      }),
    [admissions, callLogs, dateFilter, demos, employeeId, followups, leads, monthFilter],
  );

  const employeeOptions = React.useMemo(
    () =>
      [...employees]
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
        .map((emp) => ({ value: emp.userId, label: emp.fullName })),
    [employees],
  );

  const monthOptions = React.useMemo(
    () => [
      { value: "all", label: "All Months" },
      ...availableMonths.map((m) => ({ value: m, label: formatIsoMonthLabel(m) })),
    ],
    [availableMonths],
  );

  const maxBarValue = React.useMemo(() => {
    let maxVal = 0;
    for (const b of series.buckets) {
      if (metricMode === "all") {
        maxVal = Math.max(maxVal, b.callConnected, b.demo, b.admission, b.followup);
      } else {
        maxVal = Math.max(maxVal, getBucketSeriesValue(b, metricMode));
      }
    }
    return Math.max(1, maxVal);
  }, [metricMode, series.buckets]);

  const [hoveredBucketIdx, setHoveredBucketIdx] = React.useState<number | null>(null);

  const hasActiveFilters =
    employeeId !== "all" || monthFilter !== "all" || dateFilter !== "";

  const visibleSeries =
    metricMode === "all"
      ? SERIES_META
      : SERIES_META.filter((item) => item.mode === metricMode);

  const hasVisibleData = React.useMemo(() => {
    if (series.buckets.length === 0) return false;
    if (metricMode === "all") {
      return (
        series.totals.callConnected > 0 ||
        series.totals.demo > 0 ||
        series.totals.admission > 0 ||
        series.totals.followup > 0
      );
    }
    return series.buckets.some((b) => getBucketSeriesValue(b, metricMode) > 0);
  }, [metricMode, series.buckets, series.totals]);

  const resetFilters = () => {
    setEmployeeId("all");
    setMonthFilter("all");
    setDateFilter("");
  };

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>{title}</span>
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </div>

          {/* Graph Switching Option */}
          <div
            role="group"
            aria-label="Graph metric switch"
            className="flex flex-wrap items-center gap-1.5"
          >
            {METRIC_SWITCH_OPTIONS.map((opt) => {
              const active = metricMode === opt.key;
              return (
                <Button
                  key={opt.key}
                  type="button"
                  size="sm"
                  variant={active ? "default" : "outline"}
                  onClick={() => setMetricMode(opt.key)}
                  aria-pressed={active}
                  className="h-8 text-xs"
                >
                  {opt.label}
                </Button>
              );
            })}
          </div>
        </div>

        {/* Employee, Month, and Date Filters */}
        <div className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border border-border bg-secondary/40 p-3 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
          <div className="min-w-0 space-y-1">
            <Label htmlFor="crm-graph-employee" className="text-xs font-medium text-muted-foreground">
              Employee
            </Label>
            <Select
              id="crm-graph-employee"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              options={[{ value: "all", label: "All Employees" }, ...employeeOptions]}
              className="bg-background"
            />
          </div>

          <div className="min-w-0 space-y-1">
            <Label htmlFor="crm-graph-month" className="text-xs font-medium text-muted-foreground">
              Month
            </Label>
            <Select
              id="crm-graph-month"
              value={monthFilter}
              onChange={(e) => {
                setMonthFilter(e.target.value);
                if (dateFilter) setDateFilter("");
              }}
              options={monthOptions}
              className="bg-background"
            />
          </div>

          <DateFilter
            id="crm-graph-date"
            label="Date"
            value={dateFilter}
            onChange={(val) => {
              setDateFilter(val);
              if (val) {
                setMonthFilter(val.slice(0, 7));
              }
            }}
          />

          <div className="flex items-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasActiveFilters}
              onClick={resetFilters}
              className="h-9 w-full gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Filters
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Metric Summary Strip */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {SERIES_META.map((item) => {
            const count = series.totals[item.key];
            const isSelected = metricMode === item.mode;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setMetricMode((prev) => (prev === item.mode ? "all" : item.mode))
                }
                className={cn(
                  "flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors",
                  isSelected
                    ? "border-primary bg-secondary"
                    : "border-border bg-background hover:bg-secondary/50",
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={cn("h-2 w-2 shrink-0 rounded-full", item.dotClass)} />
                    <span className="truncate text-xs font-medium text-muted-foreground">
                      {item.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-lg font-bold text-foreground">{count}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Line Chart Surface */}
        {!hasVisibleData ? (
          <EmptyState
            title="No Activity Data for Selected Filters"
            description="Adjust Employee, Month, or Date filters or log calls, demos, follow-ups, and admissions to populate the chart."
            action={
              hasActiveFilters ? (
                <Button type="button" size="sm" variant="outline" onClick={resetFilters}>
                  Reset Filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-3 sm:p-4">
            {hoveredBucketIdx !== null && series.buckets[hoveredBucketIdx] ? (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs">
                <span className="font-semibold text-foreground">
                  {series.buckets[hoveredBucketIdx].label}:
                </span>
                {visibleSeries.map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-1">
                    <span className={cn("h-2 w-2 rounded-full", s.dotClass)} />
                    <span className="text-muted-foreground">{s.label}:</span>
                    <strong className="text-foreground tabular-nums">
                      {series.buckets[hoveredBucketIdx][s.key]}
                    </strong>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="overflow-x-auto pb-1">
              {(() => {
                const count = series.buckets.length;
                const svgWidth = Math.max(460, count * 76);
                const svgHeight = 220;
                const padLeft = 36;
                const padRight = 20;
                const padTop = 22;
                const padBottom = 34;
                const plotWidth = svgWidth - padLeft - padRight;
                const plotHeight = svgHeight - padTop - padBottom;

                const getX = (idx: number): number => {
                  if (count <= 1) return padLeft + plotWidth / 2;
                  return padLeft + (idx / (count - 1)) * plotWidth;
                };
                const getY = (val: number): number => {
                  return padTop + plotHeight - (val / maxBarValue) * plotHeight;
                };

                const ticks = [maxBarValue, Math.ceil(maxBarValue / 2), 0];

                return (
                  <svg
                    role="img"
                    aria-label="CRM Activity Line Chart"
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    className="h-56 w-full min-w-[420px] select-none"
                    onMouseLeave={() => setHoveredBucketIdx(null)}
                  >
                    {/* Horizontal Y-Axis Gridlines */}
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

                    {/* Vertical Hover Guide */}
                    {hoveredBucketIdx !== null && hoveredBucketIdx < count ? (
                      <line
                        x1={getX(hoveredBucketIdx)}
                        x2={getX(hoveredBucketIdx)}
                        y1={padTop}
                        y2={padTop + plotHeight}
                        stroke="#94A3B8"
                        strokeDasharray="3 3"
                        strokeWidth={1}
                      />
                    ) : null}

                    {/* Series Polylines & Area Tint (in single-series mode) */}
                    {visibleSeries.map((s) => {
                      const coords = series.buckets.map((b, idx) => ({
                        x: getX(idx),
                        y: getY(b[s.key]),
                        val: b[s.key],
                        label: b.label,
                      }));
                      const pointsStr = coords.map((c) => `${c.x},${c.y}`).join(" ");
                      const areaPath =
                        metricMode !== "all" && coords.length > 1
                          ? `M ${coords[0].x},${padTop + plotHeight} L ${coords
                              .map((c) => `${c.x},${c.y}`)
                              .join(" L ")} L ${coords[coords.length - 1].x},${padTop + plotHeight} Z`
                          : null;

                      return (
                        <g key={s.key}>
                          {areaPath ? (
                            <path d={areaPath} fill={s.color} fillOpacity={0.09} />
                          ) : null}
                          {coords.length > 1 ? (
                            <polyline
                              fill="none"
                              stroke={s.color}
                              strokeWidth={2.5}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={pointsStr}
                            />
                          ) : null}
                          {coords.map((pt, pIdx) => (
                            <g key={`${s.key}-${pIdx}`}>
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={hoveredBucketIdx === pIdx ? 5.5 : 4}
                                fill="#FFFFFF"
                                stroke={s.color}
                                strokeWidth={2.5}
                              >
                                <title>{`${pt.label} — ${s.label}: ${pt.val}`}</title>
                              </circle>
                              {pt.val > 0 && (metricMode !== "all" || hoveredBucketIdx === pIdx || count <= 8) ? (
                                <text
                                  x={pt.x}
                                  y={pt.y - 9}
                                  textAnchor="middle"
                                  fill="#1E293B"
                                  fontSize="10"
                                  fontWeight="600"
                                >
                                  {pt.val}
                                </text>
                              ) : null}
                            </g>
                          ))}
                        </g>
                      );
                    })}

                    {/* X-Axis Labels & Hover Hit Columns */}
                    {series.buckets.map((bucket, idx) => {
                      const cx = getX(idx);
                      const hitWidth = count <= 1 ? plotWidth : plotWidth / count;
                      return (
                        <g key={bucket.key}>
                          <text
                            x={cx}
                            y={svgHeight - 10}
                            textAnchor="middle"
                            fill="#64748B"
                            fontSize="10.5"
                          >
                            {bucket.label}
                          </text>
                          <rect
                            x={cx - hitWidth / 2}
                            y={padTop}
                            width={Math.max(24, hitWidth)}
                            height={plotHeight + 24}
                            fill="transparent"
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredBucketIdx(idx)}
                            onClick={() => setHoveredBucketIdx(idx)}
                          />
                        </g>
                      );
                    })}
                  </svg>
                );
              })()}
            </div>

            {/* Chart Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-3">
                {visibleSeries.map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-1.5">
                    <span className="relative inline-flex w-4 items-center justify-center">
                      <span className={cn("h-0.5 w-4 rounded-full", s.dotClass)} />
                      <span className={cn("absolute h-2 w-2 rounded-full border border-white", s.dotClass)} />
                    </span>
                    <span>{s.label}</span>
                  </span>
                ))}
              </div>
              <span>
                Grouped by {series.granularity === "month" ? "Month" : "Date"}
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
