import * as React from "react";
import { BarChart3, TrendingUp } from "lucide-react";
import type { CrmAdmissionRecord, CrmLeadRecord } from "@/types";
import {
  buildMarketingCampaignPeriodChartSeries,
  cn,
  formatCurrencyINR,
  getTodayIstIso,
  type ComputedMarketingCampaignRow,
  type MarketingCampaignReportChartPeriod,
} from "@/utils";

export interface MarketingCampaignChartPanelProps {
  readonly rows: readonly ComputedMarketingCampaignRow[];
  readonly selectedCampaignId: string;
  readonly onCampaignChange?: (campaignId: string) => void;
  readonly showCampaignSelector?: boolean;
  readonly leads: readonly CrmLeadRecord[];
  readonly admissions: readonly CrmAdmissionRecord[];
  readonly title?: string;
}

type GraphMetricKey = "dataCollected" | "amountSpent" | "leadCost" | "roas";

const PERIOD_OPTIONS: Array<{ key: MarketingCampaignReportChartPeriod; label: string }> = [
  { key: "today", label: "Today" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "all_time", label: "All Time" },
];

/** Convert screen points into a smooth SVG cubic Bezier curved path (Catmull-Rom spline). */
function buildCurvedSvgPath(pts: ReadonlyArray<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  if (pts.length === 2) {
    const midX = (pts[0].x + pts[1].x) / 2;
    return `M ${pts[0].x} ${pts[0].y} C ${midX} ${pts[0].y}, ${midX} ${pts[1].y}, ${pts[1].x} ${pts[1].y}`;
  }

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i === 0 ? 0 : i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export const MarketingCampaignChartPanel: React.FC<MarketingCampaignChartPanelProps> = ({
  rows,
  selectedCampaignId,
  onCampaignChange,
  showCampaignSelector = false,
  leads,
  admissions,
  title = "Campaign Performance Report Graph",
}) => {
  const [todayIso] = React.useState(() => getTodayIstIso());
  const [period, setPeriod] = React.useState<MarketingCampaignReportChartPeriod>("week");
  const [selectedAimId, setSelectedAimId] = React.useState<string>("all");
  const [metric, setMetric] = React.useState<GraphMetricKey>("dataCollected");
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);

  const activeCampaignRow = React.useMemo(
    () =>
      selectedCampaignId !== "all"
        ? rows.find((r) => r.campaign.id === selectedCampaignId) ?? rows[0] ?? null
        : rows.length === 1
          ? rows[0]
          : null,
    [rows, selectedCampaignId],
  );

  const aimSelectOptions = React.useMemo(() => {
    const items: Array<{ id: string; label: string }> = [{ id: "all", label: "All AIMs" }];
    if (activeCampaignRow) {
      activeCampaignRow.allAims.forEach((a, idx) => {
        const srcTag = a.sourceName ? ` · ${a.sourceName}` : "";
        items.push({
          id: a.id,
          label: `AIM #${idx + 1}: ${a.aimDisplay.cardMetricLabel}${srcTag}`,
        });
      });
    }
    return items;
  }, [activeCampaignRow]);

  const effectiveAimId = aimSelectOptions.some((o) => o.id === selectedAimId)
    ? selectedAimId
    : "all";

  const selectedAimMeta = React.useMemo(() => {
    if (!activeCampaignRow || effectiveAimId === "all") return null;
    return activeCampaignRow.allAims.find((a) => a.id === effectiveAimId) ?? null;
  }, [activeCampaignRow, effectiveAimId]);

  const series = React.useMemo(
    () =>
      buildMarketingCampaignPeriodChartSeries({
        rows,
        selectedCampaignId,
        selectedAimId: effectiveAimId,
        period,
        todayIso,
        leads,
        admissions,
      }),
    [admissions, effectiveAimId, leads, period, rows, selectedCampaignId, todayIso],
  );

  const primaryLabel = selectedAimMeta
    ? selectedAimMeta.aimDisplay.cardMetricLabel
    : activeCampaignRow
      ? activeCampaignRow.aimDisplay.cardMetricLabel
      : "Result / Collected";

  const metricTabs: Array<{
    key: GraphMetricKey;
    label: string;
    color: string;
    formatVal: (v: number) => string;
  }> = [
    {
      key: "dataCollected",
      label: primaryLabel,
      color: "#2563EB",
      formatVal: (v) => String(Math.round(v)),
    },
    {
      key: "amountSpent",
      label: "Amount Spent (₹)",
      color: "#0EA5E9",
      formatVal: (v) => formatCurrencyINR(v),
    },
    {
      key: "leadCost",
      label: "Cost / Unit (₹)",
      color: "#D97706",
      formatVal: (v) => (v > 0 ? formatCurrencyINR(v) : "₹0"),
    },
    {
      key: "roas",
      label: "ROAS (x)",
      color: "#16A34A",
      formatVal: (v) => `${v.toFixed(2)}x`,
    },
  ];

  const activeMetric = metricTabs.find((m) => m.key === metric) ?? metricTabs[0];
  const points = series.points;
  const maxVal = React.useMemo(() => {
    let peak = 1;
    for (const pt of points) {
      if (pt[metric] > peak) peak = pt[metric];
    }
    return peak;
  }, [metric, points]);

  return (
    <div className="space-y-3 rounded-xl border border-border bg-secondary/20 p-3">
      {/* Header: Title + Campaign Selector + Period Tabs */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <BarChart3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            {title}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {series.chartType === "bar"
              ? "Today Bar Chart view."
              : `Curved Line Chart (${period === "week" ? "7 Days" : period === "month" ? "This Month" : "All Time"}).`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showCampaignSelector && onCampaignChange ? (
            <select
              aria-label="Select campaign for graph"
              value={selectedCampaignId}
              onChange={(e) => {
                onCampaignChange(e.target.value);
                setSelectedAimId("all");
              }}
              className="h-8 rounded-lg border border-border bg-white px-2.5 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
            >
              <option value="all">All Filtered Campaigns</option>
              {rows.map((r) => (
                <option key={r.campaign.id} value={r.campaign.id}>
                  {r.campaign.campaignName} ({r.campaign.status})
                </option>
              ))}
            </select>
          ) : null}

          <div
            role="group"
            aria-label="Campaign graph period"
            className="flex flex-wrap items-center gap-1"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setPeriod(opt.key);
                  setHoveredIdx(null);
                }}
                className={cn(
                  "h-7 rounded-md border px-2.5 text-[11px] font-semibold transition-colors",
                  period === opt.key
                    ? "border-primary bg-primary text-white"
                    : "border-border bg-white text-foreground hover:bg-secondary",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Select AIM Option + Metric Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {aimSelectOptions.length > 1 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">Select AIM:</span>
            <select
              aria-label="Select AIM for campaign graph"
              value={effectiveAimId}
              onChange={(e) => {
                setSelectedAimId(e.target.value);
                setHoveredIdx(null);
              }}
              className="h-7 rounded-md border border-border bg-white px-2 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
            >
              {aimSelectOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        ) : <div />}

        <div className="flex flex-wrap items-center gap-1.5">
          {metricTabs.map((m) => {
            const active = metric === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setMetric(m.key)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-white"
                    : "border-border bg-white text-foreground hover:bg-secondary",
                )}
              >
                <TrendingUp className="h-3 w-3" aria-hidden="true" />
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart Area: Today = Bar Chart | Week, Month, All Time = Curved Line Chart */}
      {points.length === 0 ? (
        <p className="rounded-lg border border-border bg-white py-6 text-center text-xs text-muted-foreground">
          No report updates or linked leads recorded in this period yet.
        </p>
      ) : series.chartType === "bar" ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-white p-3">
          {(() => {
            const count = points.length;
            const svgWidth = Math.max(360, count * 90);
            const svgHeight = 200;
            const padLeft = 40;
            const padRight = 20;
            const padTop = 26;
            const padBottom = 34;
            const plotWidth = svgWidth - padLeft - padRight;
            const plotHeight = svgHeight - padTop - padBottom;
            const slotWidth = plotWidth / Math.max(1, count);
            const barWidth = Math.min(54, Math.max(24, slotWidth * 0.52));
            const getY = (val: number) =>
              padTop + plotHeight - (val / maxVal) * plotHeight;
            const ticks = [maxVal, Math.ceil(maxVal / 2), 0];

            return (
              <svg
                role="img"
                aria-label="Campaign Today Bar Chart"
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="h-48 w-full min-w-[340px] select-none"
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
                        strokeDasharray="3 3"
                      />
                      <text
                        x={padLeft - 6}
                        y={yPos + 4}
                        textAnchor="end"
                        fill="#64748B"
                        fontSize="10"
                      >
                        {metric === "roas" ? `${tick}x` : Math.round(tick)}
                      </text>
                    </g>
                  );
                })}
                {points.map((pt, idx) => {
                  const val = pt[metric];
                  const cx = padLeft + idx * slotWidth + slotWidth / 2;
                  const yPos = getY(val);
                  const barHeight = Math.max(3, padTop + plotHeight - yPos);
                  return (
                    <g key={pt.key}>
                      <rect
                        x={cx - barWidth / 2}
                        y={yPos}
                        width={barWidth}
                        height={barHeight}
                        rx={6}
                        fill={val > 0 ? activeMetric.color : "#CBD5E1"}
                      />
                      <text
                        x={cx}
                        y={Math.max(14, yPos - 6)}
                        textAnchor="middle"
                        fill="#0F172A"
                        fontSize="11"
                        fontWeight="700"
                      >
                        {activeMetric.formatVal(val)}
                      </text>
                      <text
                        x={cx}
                        y={svgHeight - 12}
                        textAnchor="middle"
                        fill="#475569"
                        fontSize="10"
                        fontWeight="600"
                      >
                        {pt.label.length > 14 ? `${pt.label.slice(0, 12)}…` : pt.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            );
          })()}
        </div>
      ) : (
        <div className="space-y-2 rounded-lg border border-border bg-white p-3">
          {hoveredIdx !== null && points[hoveredIdx] ? (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-secondary/40 px-2.5 py-1 text-xs">
              <span className="font-semibold text-foreground">{points[hoveredIdx].label}</span>
              <span className="font-bold text-primary tabular-nums">
                {activeMetric.label}: {activeMetric.formatVal(points[hoveredIdx][metric])}
              </span>
              <span className="text-muted-foreground tabular-nums">
                Spent: {formatCurrencyINR(points[hoveredIdx].amountSpent)}
              </span>
            </div>
          ) : null}

          <div className="overflow-x-auto pb-1">
            {(() => {
              const count = points.length;
              const svgWidth = Math.max(500, count * 52);
              const svgHeight = 205;
              const padLeft = 40;
              const padRight = 22;
              const padTop = 26;
              const padBottom = 34;
              const plotWidth = svgWidth - padLeft - padRight;
              const plotHeight = svgHeight - padTop - padBottom;
              const baselineY = padTop + plotHeight;

              const coords = points.map((pt, idx) => ({
                x: count <= 1 ? padLeft + plotWidth / 2 : padLeft + (idx / (count - 1)) * plotWidth,
                y: padTop + plotHeight - (pt[metric] / maxVal) * plotHeight,
                pt,
                idx,
              }));

              const curvePath = buildCurvedSvgPath(coords);
              const areaPath =
                coords.length > 0
                  ? `${curvePath} L ${coords[coords.length - 1].x.toFixed(2)} ${baselineY} L ${coords[0].x.toFixed(2)} ${baselineY} Z`
                  : "";
              const ticks = [maxVal, Math.ceil(maxVal / 2), 0];
              const labelEvery = count > 14 ? Math.ceil(count / 10) : count > 8 ? 2 : 1;

              return (
                <svg
                  role="img"
                  aria-label="Campaign Curved Line Chart"
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  className="h-52 w-full min-w-[440px] select-none"
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  {ticks.map((tick, tIdx) => {
                    const yPos = padTop + plotHeight - (tick / maxVal) * plotHeight;
                    return (
                      <g key={`${tIdx}-${tick}`}>
                        <line
                          x1={padLeft}
                          x2={svgWidth - padRight}
                          y1={yPos}
                          y2={yPos}
                          stroke="#E2E8F0"
                          strokeDasharray="3 3"
                        />
                        <text
                          x={padLeft - 6}
                          y={yPos + 4}
                          textAnchor="end"
                          fill="#64748B"
                          fontSize="10"
                        >
                          {metric === "roas" ? `${tick}x` : Math.round(tick)}
                        </text>
                      </g>
                    );
                  })}

                  {areaPath ? (
                    <path d={areaPath} fill={activeMetric.color} fillOpacity={0.1} />
                  ) : null}

                  {curvePath ? (
                    <path
                      d={curvePath}
                      fill="none"
                      stroke={activeMetric.color}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                    />
                  ) : null}

                  {coords.map(({ x, y, pt, idx }) => {
                    const showLabel =
                      idx % labelEvery === 0 || idx === count - 1;
                    const val = pt[metric];
                    return (
                      <g
                        key={pt.key}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={x}
                          cy={y}
                          r={hoveredIdx === idx ? 5 : 3.5}
                          fill="#FFFFFF"
                          stroke={activeMetric.color}
                          strokeWidth={2}
                        />
                        {val > 0 ? (
                          <text
                            x={x}
                            y={Math.max(13, y - 8)}
                            textAnchor="middle"
                            fill="#0F172A"
                            fontSize="9.5"
                            fontWeight="700"
                          >
                            {activeMetric.formatVal(val)}
                          </text>
                        ) : null}
                        {showLabel ? (
                          <text
                            x={x}
                            y={svgHeight - 10}
                            textAnchor="middle"
                            fill="#64748B"
                            fontSize="9.5"
                          >
                            {pt.label}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
