import * as React from "react";
import { TrendingUp } from "lucide-react";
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
  CrmFollowupItem,
  CrmLeadRecord,
  MarketingDateFilterPreset,
} from "@/types";
import {
  buildCurvedSvgPath,
  buildMarketingPeriodSeries,
  cn,
  formatDate,
  type MarketingPerformancePeriod,
} from "@/utils";

export interface MarketingOverviewCurvedGraphCardProps {
  readonly startIso: string;
  readonly endIso: string;
  readonly preset: MarketingDateFilterPreset;
  readonly staffLabel: string;
  readonly selectedStaffId: string;
  readonly leads: readonly CrmLeadRecord[];
  readonly callLogs: readonly CrmCallLogRecord[];
  readonly followups: readonly CrmFollowupItem[];
  readonly demos: readonly CrmDemoBookingRecord[];
  readonly admissions: readonly CrmAdmissionRecord[];
}

type OverviewGraphMetricKey =
  | "all"
  | "connectedCalls"
  | "followups"
  | "demos"
  | "admissions"
  | "lostLeads";

const SERIES_OPTIONS = [
  {
    key: "connectedCalls" as const,
    label: "Connected Calls",
    color: "#2563EB",
    dotClass: "bg-[#2563EB]",
  },
  {
    key: "followups" as const,
    label: "Follow-ups",
    color: "#0EA5E9",
    dotClass: "bg-[#0EA5E9]",
  },
  {
    key: "demos" as const,
    label: "Demo Bookings",
    color: "#D97706",
    dotClass: "bg-[#D97706]",
  },
  {
    key: "admissions" as const,
    label: "Admissions",
    color: "#16A34A",
    dotClass: "bg-[#16A34A]",
  },
  {
    key: "lostLeads" as const,
    label: "Lost Leads",
    color: "#DC2626",
    dotClass: "bg-[#DC2626]",
  },
];

function mapDatePresetToGraphPreset(
  preset: MarketingDateFilterPreset,
  startIso: string,
  endIso: string,
): MarketingPerformancePeriod {
  if (preset === "today" || preset === "yesterday" || startIso === endIso) return "today";
  if (preset === "this_week") return "week";
  if (preset === "this_month") return "month";
  return "custom";
}

export const MarketingOverviewCurvedGraphCard: React.FC<
  MarketingOverviewCurvedGraphCardProps
> = ({
  startIso,
  endIso,
  preset,
  staffLabel,
  selectedStaffId,
  leads,
  callLogs,
  followups,
  demos,
  admissions,
}) => {
  const [selectedMetric, setSelectedMetric] =
    React.useState<OverviewGraphMetricKey>("all");
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const scopedAdmissions = React.useMemo(() => {
    if (selectedStaffId === "all") return admissions;
    const scopedLeadIds = new Set(leads.map((l) => l.id));
    return admissions.filter(
      (a) => scopedLeadIds.has(a.leadId) || a.counsellorId === selectedStaffId,
    );
  }, [admissions, leads, selectedStaffId]);

  const series = React.useMemo(
    () =>
      buildMarketingPeriodSeries({
        preset: mapDatePresetToGraphPreset(preset, startIso, endIso),
        startIso,
        endIso,
        leads,
        callLogs,
        followups,
        demos,
        admissions: scopedAdmissions,
      }),
    [preset, startIso, endIso, leads, callLogs, followups, demos, scopedAdmissions],
  );

  const visibleSeries = React.useMemo(
    () =>
      selectedMetric === "all"
        ? SERIES_OPTIONS
        : SERIES_OPTIONS.filter((item) => item.key === selectedMetric),
    [selectedMetric],
  );

  const maxYValue = React.useMemo(() => {
    let peak = 0;
    for (const bucket of series.buckets) {
      for (const s of visibleSeries) {
        if (bucket[s.key] > peak) peak = bucket[s.key];
      }
    }
    return Math.max(4, peak);
  }, [series.buckets, visibleSeries]);

  const hasAnyActivity = React.useMemo(
    () => series.buckets.some((b) => visibleSeries.some((s) => b[s.key] > 0)),
    [series.buckets, visibleSeries],
  );

  const gradientId = React.useId();

  return (
    <Card className="border-border bg-white shadow-2xs">
      <CardHeader className="space-y-2 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
              Overview Curved Line Graph
            </CardTitle>
            <CardDescription className="text-xs">
              {formatDate(startIso)} – {formatDate(endIso)} · {staffLabel} (
              {series.granularity === "hour_slot"
                ? "Time slots"
                : series.granularity === "month"
                  ? "Monthly buckets"
                  : "Daily trend"}
              )
            </CardDescription>
          </div>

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
              All Lines
            </button>
            {SERIES_OPTIONS.map((item) => {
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
        </div>
      </CardHeader>

      <CardContent>
        {!hasAnyActivity ? (
          <EmptyState
            title="No Trend Activity in Selected Range"
            description="Connected calls, follow-ups, demo bookings, admissions, and lost leads for this period will display here as smooth curves."
            className="py-6"
          />
        ) : (
          <div className="space-y-2.5 rounded-lg border border-border bg-secondary/25 p-3">
            {hoveredIdx !== null && series.buckets[hoveredIdx] ? (
              <div className="flex flex-wrap items-center gap-2.5 rounded-md border border-border bg-white px-2.5 py-1.5 text-xs">
                <span className="font-semibold text-foreground">
                  {series.buckets[hoveredIdx].label}:
                </span>
                {visibleSeries.map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-1">
                    <span className={cn("h-2 w-2 rounded-full", s.dotClass)} />
                    <span className="text-muted-foreground">{s.label}:</span>
                    <strong className="text-foreground tabular-nums">
                      {series.buckets[hoveredIdx][s.key]}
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
                    aria-label="Marketing Overview Curved Line Graph"
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    className="h-56 w-full min-w-[480px] select-none"
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <defs>
                      {visibleSeries.map((s) => (
                        <linearGradient
                          key={s.key}
                          id={`${gradientId}-${s.key}`}
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop offset="0%" stopColor={s.color} stopOpacity={0.2} />
                          <stop offset="100%" stopColor={s.color} stopOpacity={0.0} />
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

                    {visibleSeries.map((s) => {
                      const coords = series.buckets.map((b, idx) => ({
                        x: getX(idx),
                        y: getY(b[s.key]),
                        val: b[s.key],
                        label: b.label,
                      }));
                      const linePath = buildCurvedSvgPath(coords, padTop, baseY);
                      const areaPath =
                        visibleSeries.length === 1 && coords.length >= 2
                          ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${baseY.toFixed(2)} L ${coords[0].x.toFixed(2)} ${baseY.toFixed(2)} Z`
                          : null;

                      return (
                        <g key={s.key}>
                          {areaPath ? (
                            <path d={areaPath} fill={`url(#${gradientId}-${s.key})`} />
                          ) : null}
                          {coords.length >= 2 ? (
                            <path
                              fill="none"
                              stroke={s.color}
                              strokeWidth={2.5}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d={linePath}
                            />
                          ) : null}
                          {coords.map((pt, idx) => (
                            <circle
                              key={`${s.key}-${idx}`}
                              cx={pt.x}
                              cy={pt.y}
                              r={hoveredIdx === idx ? 5 : 3.2}
                              fill={pt.val > 0 ? s.color : "#FFFFFF"}
                              stroke={s.color}
                              strokeWidth={2}
                            >
                              <title>{`${pt.label} · ${s.label}: ${pt.val}`}</title>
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
      </CardContent>
    </Card>
  );
};
