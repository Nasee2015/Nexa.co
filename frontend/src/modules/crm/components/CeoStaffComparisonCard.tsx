import * as React from "react";
import { BarChart3, Users } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  EmptyState,
} from "@/components";
import type {
  CrmAdmissionRecord,
  CrmCallLogRecord,
  CrmDemoBookingRecord,
  CrmLeadRecord,
  StaffAccountRecord,
} from "@/types";
import {
  buildCeoPeriodOptions,
  cn,
  computeCeoStaffComparisonRows,
  formatCeoPeriodSummary,
  formatDate,
  getCurrentIstMonthKey,
  getTodayIstIso,
  resolveCeoPeriodBounds,
  type CeoPeriodPreset,
} from "@/utils";
import { CeoPeriodFilterControl } from "./CeoPeriodFilterControl";

export interface CeoStaffComparisonCardProps {
  readonly staffDirectory: readonly StaffAccountRecord[];
  readonly leads: readonly CrmLeadRecord[];
  readonly callLogs: readonly CrmCallLogRecord[];
  readonly demos: readonly CrmDemoBookingRecord[];
  readonly admissions: readonly CrmAdmissionRecord[];
}

type StageMetricKey =
  | "all"
  | "callConnected"
  | "demoConverted"
  | "processingStageCount"
  | "deadStageCount"
  | "admissions";

const STAGE_SERIES = [
  {
    key: "callConnected" as const,
    label: "Call Connected",
    color: "#2563EB",
    dotClass: "bg-[#2563EB]",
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
    color: "#0EA5E9",
    dotClass: "bg-[#0EA5E9]",
  },
  {
    key: "deadStageCount" as const,
    label: "Dead Stage Data",
    color: "#DC2626",
    dotClass: "bg-[#DC2626]",
  },
  {
    key: "admissions" as const,
    label: "Admissions",
    color: "#16A34A",
    dotClass: "bg-[#16A34A]",
  },
] as const;

export const CeoStaffComparisonCard: React.FC<CeoStaffComparisonCardProps> = ({
  staffDirectory,
  leads,
  callLogs,
  demos,
  admissions,
}) => {
  const [todayIst] = React.useState(() => getTodayIstIso());
  const [currentMonthKey] = React.useState(() => getCurrentIstMonthKey());
  const [period, setPeriod] = React.useState<CeoPeriodPreset>("today");
  const [selectedMonth, setSelectedMonth] = React.useState<string>(() => getCurrentIstMonthKey());
  const [selectedYear, setSelectedYear] = React.useState<string>(() => getTodayIstIso().slice(0, 4));
  const [stageMetric, setStageMetric] = React.useState<StageMetricKey>("all");

  const activeStaff = React.useMemo(
    () =>
      staffDirectory
        .filter((s) => s.accountStatus === "active" && s.role !== "ceo")
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [staffDirectory],
  );

  const [manualSelectedIds, setManualSelectedIds] = React.useState<string[] | null>(null);

  const selectedStaffIds = React.useMemo(() => {
    const validIdSet = new Set(activeStaff.map((s) => s.userId));
    if (manualSelectedIds !== null) {
      return manualSelectedIds.filter((id) => validIdSet.has(id));
    }
    const counsellors = activeStaff.filter((s) => s.role === "academic_counsellor");
    const initialPool = counsellors.length >= 2 ? counsellors : activeStaff;
    return initialPool.slice(0, 4).map((s) => s.userId);
  }, [activeStaff, manualSelectedIds]);

  const toggleStaff = (userId: string) => {
    const current = selectedStaffIds;
    if (current.includes(userId)) {
      setManualSelectedIds(current.filter((id) => id !== userId));
    } else {
      setManualSelectedIds([...current, userId]);
    }
  };

  const periodOptions = React.useMemo(
    () =>
      buildCeoPeriodOptions({
        todayIso: todayIst,
        currentMonthKey,
        leads,
        callLogs,
        demos,
        admissions,
      }),
    [admissions, callLogs, currentMonthKey, demos, leads, todayIst],
  );

  const bounds = React.useMemo(
    () => resolveCeoPeriodBounds(period, todayIst, selectedMonth, selectedYear),
    [period, selectedMonth, selectedYear, todayIst],
  );

  const selectedStaffObjects = React.useMemo(
    () => activeStaff.filter((s) => selectedStaffIds.includes(s.userId)),
    [activeStaff, selectedStaffIds],
  );

  const comparisonRows = React.useMemo(
    () =>
      computeCeoStaffComparisonRows({
        startIso: bounds.startIso,
        endIso: bounds.endIso,
        staffList: selectedStaffObjects,
        leads,
        callLogs,
        demos,
        admissions,
      }),
    [admissions, bounds.endIso, bounds.startIso, callLogs, demos, leads, selectedStaffObjects],
  );

  const visibleSeries = React.useMemo(
    () =>
      stageMetric === "all"
        ? [...STAGE_SERIES]
        : STAGE_SERIES.filter((s) => s.key === stageMetric),
    [stageMetric],
  );

  const maxYValue = React.useMemo(() => {
    let peak = 1;
    for (const row of comparisonRows) {
      for (const s of visibleSeries) {
        if (row[s.key] > peak) peak = row[s.key];
      }
    }
    return peak;
  }, [comparisonRows, visibleSeries]);

  return (
    <Card className="border-border bg-white shadow-2xs">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
              Staff Performance &amp; Comparison Graph
            </CardTitle>
            <CardDescription className="text-xs">
              View any single staff report or compare 2+ staff across Call Connected, Demo Converted, Processing Stage, Dead Stage &amp; Admissions ({formatCeoPeriodSummary(period, bounds, formatDate)}).
            </CardDescription>
          </div>

          <CeoPeriodFilterControl
            period={period}
            onPeriodChange={setPeriod}
            selectedMonth={selectedMonth}
            onMonthChange={setSelectedMonth}
            monthOptions={periodOptions.monthOptions}
            selectedYear={selectedYear}
            onYearChange={setSelectedYear}
            yearOptions={periodOptions.yearOptions}
            ariaLabel="Staff comparison period"
          />
        </div>

        {/* Multi-select 1+ staff chips */}
        <div className="space-y-1.5 rounded-lg border border-border bg-secondary/30 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Select Staff ({selectedStaffIds.length} selected)
            </span>
            {activeStaff.length >= 1 ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setManualSelectedIds(activeStaff.map((s) => s.userId))}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  Select All
                </button>
                {activeStaff.length >= 2 ? (
                  <>
                    <span className="text-muted-foreground">·</span>
                    <button
                      type="button"
                      onClick={() => setManualSelectedIds(activeStaff.slice(0, 2).map((s) => s.userId))}
                      className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline"
                    >
                      Top 2
                    </button>
                  </>
                ) : null}
                <span className="text-muted-foreground">·</span>
                <button
                  type="button"
                  onClick={() => setManualSelectedIds([])}
                  className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline"
                >
                  Clear
                </button>
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {activeStaff.map((staff) => {
              const checked = selectedStaffIds.includes(staff.userId);
              return (
                <label
                  key={staff.userId}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                    checked
                      ? "border-primary bg-blue-50 text-primary"
                      : "border-border bg-white text-foreground hover:bg-secondary/60",
                  )}
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggleStaff(staff.userId)}
                  />
                  <span>{staff.fullName}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Stage Filter Switcher */}
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={stageMetric === "all" ? "default" : "outline"}
            onClick={() => setStageMetric("all")}
            className="h-7 px-2.5 text-[11px]"
          >
            All Stages
          </Button>
          {STAGE_SERIES.map((s) => {
            const active = stageMetric === s.key;
            return (
              <Button
                key={s.key}
                type="button"
                size="sm"
                variant={active ? "default" : "outline"}
                onClick={() => setStageMetric(s.key)}
                className="h-7 gap-1.5 px-2.5 text-[11px]"
              >
                <span
                  className={cn("h-2 w-2 rounded-full", active ? "bg-white" : s.dotClass)}
                />
                {s.label}
              </Button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {comparisonRows.length === 0 ? (
          <EmptyState
            title="Select 1 or More Staff"
            description="Check any staff member above to view their individual report, or select multiple staff to compare side by side."
            className="py-6"
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-lg border border-border bg-secondary/20 p-3">
              {comparisonRows.length === 1
                ? (() => {
                    const row = comparisonRows[0];
                    const seriesCount = visibleSeries.length;
                    const svgWidth = 600;
                    const svgHeight = 230;
                    const padLeft = 36;
                    const padRight = 24;
                    const padTop = 28;
                    const padBottom = 42;
                    const plotWidth = svgWidth - padLeft - padRight;
                    const plotHeight = svgHeight - padTop - padBottom;
                    const slotW = plotWidth / Math.max(1, seriesCount);
                    const barW = Math.min(68, slotW * 0.54);
                    const ticks = [maxYValue, Math.ceil(maxYValue / 2), 0];
                    const getY = (val: number) =>
                      padTop + plotHeight - (val / maxYValue) * plotHeight;

                    return (
                      <div className="space-y-1.5">
                        <p className="px-1 text-xs font-semibold text-foreground">
                          Single Staff Report — {row.fullName}
                        </p>
                        <svg
                          role="img"
                          aria-label={`Staff Report Graph for ${row.fullName}`}
                          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                          className="h-56 w-full min-w-[440px] select-none"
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
                          {visibleSeries.map((s, idx) => {
                            const val = row[s.key];
                            const centerX = padLeft + idx * slotW + slotW / 2;
                            const xPos = centerX - barW / 2;
                            const yPos = getY(val);
                            const barHeight = Math.max(2, padTop + plotHeight - yPos);
                            return (
                              <g key={s.key}>
                                <rect
                                  x={xPos}
                                  y={yPos}
                                  width={barW}
                                  height={barHeight}
                                  rx={6}
                                  fill={s.color}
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
                                  fill="#334155"
                                  fontSize="11"
                                  fontWeight="600"
                                >
                                  {s.label}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      </div>
                    );
                  })()
                : (() => {
                    const groupCount = comparisonRows.length;
                    const seriesCount = visibleSeries.length;
                    const groupWidth = Math.max(90, seriesCount * 22 + 34);
                    const padLeft = 36;
                    const padRight = 20;
                    const padTop = 26;
                    const padBottom = 40;
                    const svgWidth = Math.max(520, padLeft + padRight + groupCount * groupWidth);
                    const svgHeight = 230;
                    const plotHeight = svgHeight - padTop - padBottom;
                    const barWidth = Math.min(28, (groupWidth - 24) / Math.max(1, seriesCount) - 3);
                    const ticks = [maxYValue, Math.ceil(maxYValue / 2), 0];
                    const getY = (val: number) =>
                      padTop + plotHeight - (val / maxYValue) * plotHeight;

                    return (
                      <svg
                        role="img"
                        aria-label="CEO Staff Comparison Grouped Bar Graph"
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

                        {comparisonRows.map((row, gIdx) => {
                          const groupStart = padLeft + gIdx * groupWidth;
                          const groupCenter = groupStart + groupWidth / 2;
                          const barsTotalWidth = seriesCount * barWidth + (seriesCount - 1) * 3;
                          const firstBarX = groupCenter - barsTotalWidth / 2;
                          return (
                            <g key={row.userId}>
                              {visibleSeries.map((s, sIdx) => {
                                const val = row[s.key];
                                const xPos = firstBarX + sIdx * (barWidth + 3);
                                const yPos = getY(val);
                                const barHeight = Math.max(2, padTop + plotHeight - yPos);
                                return (
                                  <g key={`${row.userId}-${s.key}`}>
                                    <rect
                                      x={xPos}
                                      y={yPos}
                                      width={barWidth}
                                      height={barHeight}
                                      rx={4}
                                      fill={s.color}
                                    />
                                    {val > 0 || visibleSeries.length === 1 ? (
                                      <text
                                        x={xPos + barWidth / 2}
                                        y={Math.max(12, yPos - 5)}
                                        textAnchor="middle"
                                        fill="#1E293B"
                                        fontSize="10"
                                        fontWeight="700"
                                      >
                                        {val}
                                      </text>
                                    ) : null}
                                  </g>
                                );
                              })}
                              <text
                                x={groupCenter}
                                y={svgHeight - 14}
                                textAnchor="middle"
                                fill="#334155"
                                fontSize="11"
                                fontWeight="600"
                              >
                                {row.fullName.length > 14
                                  ? `${row.fullName.slice(0, 13)}…`
                                  : row.fullName}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    );
                  })()}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Staff Name</th>
                    <th className="py-2 px-3 text-right font-medium">Call Connected</th>
                    <th className="py-2 px-3 text-right font-medium">Demo Converted</th>
                    <th className="py-2 px-3 text-right font-medium">Processing Stage</th>
                    <th className="py-2 px-3 text-right font-medium">Dead Stage</th>
                    <th className="py-2 pl-3 text-right font-medium">Admissions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {comparisonRows.map((r) => (
                    <tr key={r.userId}>
                      <td className="py-2 pr-3 font-semibold text-foreground">{r.fullName}</td>
                      <td className="py-2 px-3 text-right font-bold text-primary tabular-nums">
                        {r.callConnected}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-amber-700 tabular-nums">
                        {r.demoConverted}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-sky-700 tabular-nums">
                        {r.processingStageCount}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-destructive tabular-nums">
                        {r.deadStageCount}
                      </td>
                      <td className="py-2 pl-3 text-right font-bold text-emerald-700 tabular-nums">
                        {r.admissions}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};
