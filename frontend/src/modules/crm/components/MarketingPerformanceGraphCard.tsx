import * as React from "react";
import { Calendar, TrendingUp } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
} from "@/components";
import type {
  CrmAdmissionRecord,
  CrmCallLogRecord,
  CrmDemoBookingRecord,
  CrmFollowupItem,
  CrmLeadRecord,
} from "@/types";
import {
  buildMarketingPeriodSeries,
  cn,
  formatDate,
  getIstDateOffsetIso,
  getIstMonthStartIso,
  getTodayIstIso,
  type MarketingPerformancePeriod,
} from "@/utils";

export interface MarketingPerformanceGraphCardProps {
  readonly leads: readonly CrmLeadRecord[];
  readonly callLogs: readonly CrmCallLogRecord[];
  readonly followups: readonly CrmFollowupItem[];
  readonly demos: readonly CrmDemoBookingRecord[];
  readonly admissions: readonly CrmAdmissionRecord[];
  readonly conversionRate?: number;
  readonly demoConversionRate?: number;
  readonly followupCompletionRate?: number;
}

type PerfMetricKey =
  | "all"
  | "totalCalls"
  | "connectedCalls"
  | "followups"
  | "demos"
  | "admissions";

const PERIOD_OPTIONS: Array<{ key: MarketingPerformancePeriod; label: string }> = [
  { key: "today", label: "Today" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "custom", label: "Custom" },
];

const SERIES_META = [
  { key: "totalCalls" as const, label: "Total Calls", color: "#64748B", dotClass: "bg-slate-500" },
  { key: "connectedCalls" as const, label: "Connected Calls", color: "#2563EB", dotClass: "bg-[#2563EB]" },
  { key: "followups" as const, label: "Follow-ups", color: "#D97706", dotClass: "bg-[#D97706]" },
  { key: "demos" as const, label: "Demos", color: "#0EA5E9", dotClass: "bg-[#0EA5E9]" },
  { key: "admissions" as const, label: "Admissions", color: "#16A34A", dotClass: "bg-[#16A34A]" },
];

export const MarketingPerformanceGraphCard: React.FC<MarketingPerformanceGraphCardProps> = ({
  leads,
  callLogs,
  followups,
  demos,
  admissions,
  conversionRate = 0,
  demoConversionRate = 0,
  followupCompletionRate = 0,
}) => {
  const [todayIst] = React.useState(() => getTodayIstIso());
  const [period, setPeriod] = React.useState<MarketingPerformancePeriod>("week");
  const [customStart, setCustomStart] = React.useState(() => getIstDateOffsetIso(-6));
  const [customEnd, setCustomEnd] = React.useState(() => getTodayIstIso());
  const [metricKey, setMetricKey] = React.useState<PerfMetricKey>("all");
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const bounds = React.useMemo(() => {
    if (period === "today") return { startIso: todayIst, endIso: todayIst };
    if (period === "week") return { startIso: getIstDateOffsetIso(-6), endIso: todayIst };
    if (period === "month") return { startIso: getIstMonthStartIso(), endIso: todayIst };
    return {
      startIso: customStart || todayIst,
      endIso: customEnd || todayIst,
    };
  }, [period, customStart, customEnd, todayIst]);

  const series = React.useMemo(
    () =>
      buildMarketingPeriodSeries({
        preset: period,
        startIso: bounds.startIso,
        endIso: bounds.endIso,
        leads,
        callLogs,
        followups,
        demos,
        admissions,
      }),
    [period, bounds.startIso, bounds.endIso, leads, callLogs, followups, demos, admissions],
  );

  const visibleSeries = React.useMemo(
    () =>
      metricKey === "all"
        ? SERIES_META
        : SERIES_META.filter((item) => item.key === metricKey),
    [metricKey],
  );

  const hasAnyValue = React.useMemo(
    () =>
      series.totals.totalCalls > 0 ||
      series.totals.connectedCalls > 0 ||
      series.totals.followups > 0 ||
      series.totals.demos > 0 ||
      series.totals.admissions > 0,
    [series.totals],
  );

  const maxYValue = React.useMemo(() => {
    let peak = 1;
    for (const b of series.buckets) {
      for (const s of visibleSeries) {
        if (b[s.key] > peak) peak = b[s.key];
      }
    }
    return peak;
  }, [series.buckets, visibleSeries]);

  return (
    <Card className="border-border bg-white shadow-2xs">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
              Performance Report Graph
            </CardTitle>
            <CardDescription className="text-xs">
              Team outreach, connected calls, follow-ups, demos, and admissions for{" "}
              {formatDate(bounds.startIso)} – {formatDate(bounds.endIso)}.
            </CardDescription>
          </div>

          <div
            role="group"
            aria-label="Performance report period"
            className="flex flex-wrap items-center gap-1.5"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <Button
                key={opt.key}
                type="button"
                size="sm"
                variant={period === opt.key ? "default" : "outline"}
                onClick={() => setPeriod(opt.key)}
                className="h-8 text-xs"
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        {period === "custom" ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Range (IST):
            </span>
            <Input
              type="date"
              aria-label="Performance report start date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="h-8 w-36 bg-white"
            />
            <span className="text-muted-foreground">to</span>
            <Input
              type="date"
              aria-label="Performance report end date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="h-8 w-36 bg-white"
            />
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-8">
          {SERIES_META.map((item) => {
            const active = metricKey === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setMetricKey((prev) => (prev === item.key ? "all" : item.key))
                }
                className={cn(
                  "rounded-lg border px-2.5 py-2 text-left transition-colors",
                  active
                    ? "border-primary bg-blue-50"
                    : "border-border bg-secondary/40 hover:bg-secondary/70",
                )}
              >
                <div className="flex items-center gap-1.5">
                  <span className={cn("h-2 w-2 rounded-full", item.dotClass)} />
                  <span className="truncate text-[11px] font-medium text-muted-foreground">
                    {item.label}
                  </span>
                </div>
                <p className="mt-0.5 text-base font-bold text-foreground tabular-nums">
                  {series.totals[item.key]}
                </p>
              </button>
            );
          })}
          <div className="rounded-lg border border-border bg-white px-2.5 py-2">
            <p className="truncate text-[11px] font-medium text-muted-foreground">Lead Conv %</p>
            <p className="mt-0.5 text-base font-bold text-foreground tabular-nums">
              {conversionRate}%
            </p>
          </div>
          <div className="rounded-lg border border-border bg-white px-2.5 py-2">
            <p className="truncate text-[11px] font-medium text-muted-foreground">Demo Conv %</p>
            <p className="mt-0.5 text-base font-bold text-foreground tabular-nums">
              {demoConversionRate}%
            </p>
          </div>
          <div className="rounded-lg border border-border bg-white px-2.5 py-2">
            <p className="truncate text-[11px] font-medium text-muted-foreground">Follow-up %</p>
            <p className="mt-0.5 text-base font-bold text-foreground tabular-nums">
              {followupCompletionRate}%
            </p>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        {!hasAnyValue ? (
          <EmptyState
            title="No Activity Recorded in Selected Period"
            description="Calls, follow-ups, demos, and admissions for this period will render on the graph."
            className="py-6"
          />
        ) : (
          <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-3">
            {hoveredIdx !== null && series.buckets[hoveredIdx] ? (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-white px-2.5 py-1.5 text-xs">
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
                const svgWidth = Math.max(520, count * 62);
                const svgHeight = 220;
                const padLeft = 36;
                const padRight = 20;
                const padTop = 22;
                const padBottom = 34;
                const plotWidth = svgWidth - padLeft - padRight;
                const plotHeight = svgHeight - padTop - padBottom;

                const getX = (idx: number) =>
                  count <= 1 ? padLeft + plotWidth / 2 : padLeft + (idx / (count - 1)) * plotWidth;
                const getY = (val: number) =>
                  padTop + plotHeight - (val / maxYValue) * plotHeight;
                const ticks = [maxYValue, Math.ceil(maxYValue / 2), 0];

                return (
                  <svg
                    role="img"
                    aria-label="Marketing Performance Report Line Graph"
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    className="h-56 w-full min-w-[460px] select-none"
                    onMouseLeave={() => setHoveredIdx(null)}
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
                      const coords = series.buckets.map((b, idx) => ({
                        x: getX(idx),
                        y: getY(b[s.key]),
                        val: b[s.key],
                        label: b.label,
                      }));
                      const pointsStr = coords.map((c) => `${c.x},${c.y}`).join(" ");
                      return (
                        <g key={s.key}>
                          {coords.length > 1 ? (
                            <polyline
                              fill="none"
                              stroke={s.color}
                              strokeWidth={2.25}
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
                                r={hoveredIdx === pIdx ? 5 : 3.5}
                                fill="#FFFFFF"
                                stroke={s.color}
                                strokeWidth={2}
                              >
                                <title>{`${pt.label} — ${s.label}: ${pt.val}`}</title>
                              </circle>
                              {pt.val > 0 &&
                              (metricKey !== "all" || hoveredIdx === pIdx || count <= 8) ? (
                                <text
                                  x={pt.x}
                                  y={pt.y - 8}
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

                    {series.buckets.map((bucket, idx) => {
                      const cx = getX(idx);
                      const hitWidth = count <= 1 ? plotWidth : plotWidth / count;
                      const showLabel = count <= 14 || idx % 2 === 0 || idx === count - 1;
                      return (
                        <g key={bucket.key}>
                          {showLabel ? (
                            <text
                              x={cx}
                              y={svgHeight - 10}
                              textAnchor="middle"
                              fill="#64748B"
                              fontSize="10"
                            >
                              {bucket.label}
                            </text>
                          ) : null}
                          <rect
                            x={cx - hitWidth / 2}
                            y={padTop}
                            width={Math.max(20, hitWidth)}
                            height={plotHeight + 24}
                            fill="transparent"
                            className="cursor-pointer"
                            onMouseEnter={() => setHoveredIdx(idx)}
                            onClick={() => setHoveredIdx(idx)}
                          />
                        </g>
                      );
                    })}
                  </svg>
                );
              })()}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-3">
                {visibleSeries.map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-1.5">
                    <span className={cn("h-2 w-2 rounded-full", s.dotClass)} />
                    <span>{s.label}</span>
                  </span>
                ))}
              </div>
              <span>
                {series.granularity === "hour_slot"
                  ? "IST Time Slots (Today)"
                  : series.granularity === "month"
                    ? "Grouped by Month"
                    : "Grouped by Date (IST)"}
              </span>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
