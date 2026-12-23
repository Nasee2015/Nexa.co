import * as React from "react";
import { Filter, Layers, PieChart as PieChartIcon } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components";
import type {
  CrmCallLogRecord,
  CrmDemoBookingRecord,
  CrmLeadRecord,
  CrmLeadSource,
} from "@/types";
import { cn, computeSourcePieBreakdown, extractAvailableLeadSources } from "@/utils";

export interface SourcePieChartCardProps {
  readonly leads: ReadonlyArray<CrmLeadRecord>;
  readonly sources?: ReadonlyArray<CrmLeadSource>;
  readonly callLogs?: ReadonlyArray<CrmCallLogRecord>;
  readonly demos?: ReadonlyArray<CrmDemoBookingRecord>;
}

const PIE_RADIUS = 56;
const PIE_CIRCUMFERENCE = 2 * Math.PI * PIE_RADIUS;

export const SourcePieChartCard: React.FC<SourcePieChartCardProps> = ({
  leads,
  callLogs = [],
  demos = [],
}) => {
  const [viewMode, setViewMode] = React.useState<"funnel" | "source">("funnel");
  const [selectedSource, setSelectedSource] = React.useState<string>("");

  const availableSources = React.useMemo(
    () => extractAvailableLeadSources(leads),
    [leads],
  );

  const effectiveSource = React.useMemo(() => {
    if (viewMode === "funnel") return "all";
    const stillValid = availableSources.some(
      (s) => s.name.toLowerCase() === selectedSource.trim().toLowerCase(),
    );
    if (stillValid && selectedSource) return selectedSource;
    return availableSources[0]?.name ?? "";
  }, [availableSources, selectedSource, viewMode]);

  const breakdown = React.useMemo(
    () =>
      computeSourcePieBreakdown(
        leads,
        viewMode === "funnel" ? "all" : effectiveSource,
        callLogs,
        demos,
      ),
    [callLogs, demos, effectiveSource, leads, viewMode],
  );

  const segments = React.useMemo(() => {
    const activeSlices = breakdown.slices.filter((s) => s.count > 0);
    return activeSlices.reduce<
      Array<{
        readonly key: string;
        readonly label: string;
        readonly count: number;
        readonly percentage: number;
        readonly color: string;
        readonly dashLength: number;
        readonly offset: number;
      }>
    >((acc, slice) => {
      const priorLength = acc.reduce((sum, item) => sum + item.dashLength, 0);
      const dashLength =
        breakdown.categorizedTotal > 0
          ? (slice.count / breakdown.categorizedTotal) * PIE_CIRCUMFERENCE
          : 0;
      return [
        ...acc,
        {
          ...slice,
          dashLength,
          offset: -priorLength,
        },
      ];
    }, []);
  }, [breakdown]);

  const metricRows = React.useMemo(() => {
    const total = breakdown.totalMatchingLeads;
    const pct = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
    return [
      {
        key: "total_leads",
        label: "Total Leads",
        count: total,
        percentage: null as number | null,
        color: "#0F172A",
      },
      {
        key: "unassigned_leads",
        label: "Unassigned Leads",
        count: breakdown.unassignedLeads,
        percentage: null as number | null,
        color: "#94A3B8",
      },
      {
        key: "assigned_leads",
        label: "Assigned Leads",
        count: breakdown.assignedLeads,
        percentage: breakdown.assignedPercentage,
        color: "#2563EB",
      },
      {
        key: "calls_connected",
        label: "Calls Connected",
        count: breakdown.callsConnected,
        percentage: breakdown.callsConnectedPercentage,
        color: "#0EA5E9",
      },
      {
        key: "processing_stage",
        label: "Processing Stage",
        count: breakdown.processingStageCount,
        percentage: pct(breakdown.processingStageCount),
        color: "#6366F1",
      },
      {
        key: "demo_stage",
        label: "Demo Stage",
        count: breakdown.demoConverted,
        percentage: breakdown.demoConvertedPercentage,
        color: "#D97706",
      },
      {
        key: "dead_stage",
        label: "Dead Stage",
        count: breakdown.deadStageCount,
        percentage: pct(breakdown.deadStageCount),
        color: "#DC2626",
      },
      {
        key: "admission_won",
        label: "Admission (Won)",
        count: breakdown.admissionWonCount,
        percentage: pct(breakdown.admissionWonCount),
        color: "#16A34A",
      },
    ];
  }, [breakdown]);

  const emptyMessage =
    viewMode === "source" && availableSources.length === 0
      ? "No available lead sources with leads found yet."
      : "Leads added or imported will populate the funnel breakdown.";

  return (
    <Card>
      <CardHeader className="space-y-2.5 pb-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <PieChartIcon className="h-4 w-4 text-primary" aria-hidden="true" />
              Source Performance Report
            </CardTitle>
            <CardDescription className="text-xs">
              Switch between Total Lead Funnel or inspect each available lead source individually.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={viewMode === "funnel" ? "default" : "outline"}
              onClick={() => setViewMode("funnel")}
              className="h-8 gap-1.5 px-2.5 text-xs"
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Total Lead Funnel ({leads.length})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={viewMode === "source" ? "default" : "outline"}
              onClick={() => setViewMode("source")}
              className="h-8 gap-1.5 px-2.5 text-xs"
            >
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              By Source ({availableSources.length})
            </Button>
          </div>
        </div>

        {viewMode === "source" ? (
          availableSources.length === 0 ? null : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/30 p-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {availableSources.map((src) => {
                  const active =
                    src.name.toLowerCase() === effectiveSource.trim().toLowerCase();
                  return (
                    <button
                      key={src.name}
                      type="button"
                      onClick={() => setSelectedSource(src.name)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                        active
                          ? "border-primary bg-primary text-white"
                          : "border-border bg-white text-foreground hover:bg-secondary/60",
                      )}
                    >
                      <span>{src.name}</span>
                      <span
                        className={cn(
                          "tabular-nums text-[11px]",
                          active ? "text-white/90" : "text-muted-foreground",
                        )}
                      >
                        ({src.count})
                      </span>
                    </button>
                  );
                })}
              </div>
              <select
                aria-label="Select available lead source"
                value={effectiveSource}
                onChange={(e) => setSelectedSource(e.target.value)}
                className="h-8 rounded-lg border border-border bg-white px-2.5 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
              >
                {availableSources.map((src) => (
                  <option key={src.name} value={src.name}>
                    {src.name} ({src.count})
                  </option>
                ))}
              </select>
            </div>
          )
        ) : null}
      </CardHeader>

      <CardContent>
        {breakdown.totalMatchingLeads === 0 || (viewMode === "source" && !effectiveSource) ? (
          <EmptyState
            title={viewMode === "source" ? "No Available Lead Source Data" : "No Leads in Funnel"}
            description={emptyMessage}
            className="py-6"
          />
        ) : (
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
              <svg
                viewBox="0 0 160 160"
                className="h-40 w-40 -rotate-90"
                role="img"
                aria-label={
                  viewMode === "funnel"
                    ? "Total Lead Funnel Chart"
                    : `Source Performance Chart for ${effectiveSource}`
                }
              >
                <circle
                  cx="80"
                  cy="80"
                  r={PIE_RADIUS}
                  fill="none"
                  stroke="#E2E8F0"
                  strokeWidth="26"
                />
                {segments.map((seg) => (
                  <circle
                    key={seg.key}
                    cx="80"
                    cy="80"
                    r={PIE_RADIUS}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="26"
                    strokeDasharray={`${seg.dashLength} ${PIE_CIRCUMFERENCE}`}
                    strokeDashoffset={seg.offset}
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                <span className="text-xl font-bold text-foreground tabular-nums">
                  {breakdown.totalMatchingLeads}
                </span>
                <span className="truncate text-[10px] font-medium text-muted-foreground">
                  {viewMode === "funnel" ? "Total Leads" : effectiveSource}
                </span>
              </div>
            </div>

            <div className="grid w-full flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
              {metricRows.map((row) => (
                <div
                  key={row.key}
                  className="rounded-lg border border-border bg-secondary/40 px-3 py-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: row.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium text-foreground">
                        {row.label}
                      </span>
                    </div>
                    <div className="ml-2 shrink-0 text-right">
                      <span className="text-sm font-bold text-foreground tabular-nums">
                        {row.count}
                      </span>
                      {row.percentage !== null ? (
                        <span className="ml-1 text-[11px] text-muted-foreground tabular-nums">
                          ({row.percentage}%)
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {row.percentage !== null ? (
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.max(row.count > 0 ? 4 : 0, row.percentage)}%`,
                          backgroundColor: row.color,
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
