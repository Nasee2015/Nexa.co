import * as React from "react";
import { BarChart3, RotateCcw } from "lucide-react";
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
              <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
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

        {/* Bar Chart Surface */}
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
            <div className="overflow-x-auto pb-1">
              <div
                aria-label="CRM Activity Bar Chart"
                className="relative flex min-w-[320px] items-end gap-4 pt-6"
              >
                {/* Y-Axis Guides */}
                <div className="pointer-events-none absolute inset-x-0 bottom-7 top-6 flex flex-col justify-between">
                  {[maxBarValue, Math.ceil(maxBarValue / 2), 0].map((tick, idx) => (
                    <div key={`${idx}-${tick}`} className="flex items-center gap-2">
                      <span className="w-6 shrink-0 text-right text-[10px] font-medium text-muted-foreground">
                        {tick}
                      </span>
                      <div className="h-px flex-1 border-t border-dashed border-border/80" />
                    </div>
                  ))}
                </div>

                {/* Plot Columns */}
                <div className="relative z-10 flex flex-1 items-end justify-around gap-3 pl-8">
                  {series.buckets.map((bucket) => (
                    <div
                      key={bucket.key}
                      className="flex min-w-[56px] flex-1 flex-col items-center gap-2"
                    >
                      <div className="flex h-44 w-full items-end justify-center gap-1.5 px-1">
                        {visibleSeries.map((s) => {
                          const val = bucket[s.key];
                          const heightPct = val > 0 ? Math.max(8, Math.round((val / maxBarValue) * 100)) : 0;
                          return (
                            <div
                              key={s.key}
                              title={`${bucket.label} — ${s.label}: ${val}`}
                              className="flex h-full flex-col items-center justify-end"
                              style={{ width: metricMode === "all" ? "14px" : "28px" }}
                            >
                              {val > 0 ? (
                                <span className="mb-1 text-[10px] font-semibold text-foreground">
                                  {val}
                                </span>
                              ) : null}
                              <div
                                className="w-full rounded-t-sm transition-all"
                                style={{
                                  height: val > 0 ? `${heightPct}%` : "2px",
                                  backgroundColor: val > 0 ? s.color : "hsl(var(--border))",
                                  opacity: val > 0 ? 1 : 0.45,
                                }}
                              />
                            </div>
                          );
                        })}
                      </div>
                      <span className="truncate text-[11px] font-medium text-muted-foreground">
                        {bucket.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Chart Legend */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
              <div className="flex flex-wrap items-center gap-3">
                {visibleSeries.map((s) => (
                  <span key={s.key} className="inline-flex items-center gap-1.5">
                    <span className={cn("h-2.5 w-2.5 rounded-xs", s.dotClass)} />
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
