import * as React from "react";
import { Award, Trophy } from "lucide-react";
import {
  Badge,
  Button,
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
  StaffAccountRecord,
} from "@/types";
import {
  cn,
  collectActivityMonths,
  computeCounsellorOverallScoreboard,
  formatDate,
  formatIsoMonthLabel,
  getCurrentIstMonthKey,
  getTodayIstIso,
  resolveCeoPeriodBounds,
  type CeoPeriodPreset,
  type CounsellorRankingCriterion,
} from "@/utils";

export interface CounsellorLeadingPointsCardProps {
  readonly staffDirectory: readonly StaffAccountRecord[];
  readonly leads: readonly CrmLeadRecord[];
  readonly callLogs: readonly CrmCallLogRecord[];
  readonly demos: readonly CrmDemoBookingRecord[];
  readonly admissions: readonly CrmAdmissionRecord[];
}

const PERIOD_TABS: Array<{ key: CeoPeriodPreset; label: string }> = [
  { key: "today", label: "Today" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "year", label: "Year" },
];

const CRITERIA_OPTIONS: Array<{
  key: CounsellorRankingCriterion;
  label: string;
  columnHeader: string;
  unitLabel: string;
}> = [
  { key: "overall", label: "Overall Scoreboard", columnHeader: "Overall Score", unitLabel: "pts" },
  { key: "call_connected", label: "Call Connect", columnHeader: "Call Connected", unitLabel: "calls" },
  { key: "processing", label: "Getting Processing Stage", columnHeader: "Processing Stage", unitLabel: "leads" },
  { key: "demo", label: "Getting Demo", columnHeader: "Demo Converted", unitLabel: "demos" },
  { key: "admission", label: "Getting Admission", columnHeader: "Admissions", unitLabel: "admissions" },
  { key: "low_dead", label: "Low Dead Stage", columnHeader: "Dead Stage (Lower Better)", unitLabel: "dead" },
  { key: "low_stuck", label: "Low Stuck Stage", columnHeader: "Stuck Stage (Lower Better)", unitLabel: "stuck" },
];

export const CounsellorLeadingPointsCard: React.FC<CounsellorLeadingPointsCardProps> = ({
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
  const [criterion, setCriterion] = React.useState<CounsellorRankingCriterion>("overall");

  const monthOptions = React.useMemo(() => {
    const discovered = collectActivityMonths({
      leads,
      followups: [],
      callLogs,
      demos,
      admissions,
    });
    const set = new Set([currentMonthKey, ...discovered]);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [admissions, callLogs, currentMonthKey, demos, leads]);

  const yearOptions = React.useMemo(() => {
    const set = new Set([todayIst.slice(0, 4)]);
    for (const m of monthOptions) {
      set.add(m.slice(0, 4));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [monthOptions, todayIst]);

  const bounds = React.useMemo(
    () => resolveCeoPeriodBounds(period, todayIst, selectedMonth, selectedYear),
    [period, selectedMonth, selectedYear, todayIst],
  );

  const activeMeta =
    CRITERIA_OPTIONS.find((c) => c.key === criterion) ?? CRITERIA_OPTIONS[0];

  const rows = React.useMemo(
    () =>
      computeCounsellorOverallScoreboard({
        startIso: bounds.startIso,
        endIso: bounds.endIso,
        criterion,
        staffDirectory,
        leads,
        callLogs,
        demos,
        admissions,
      }),
    [admissions, bounds.endIso, bounds.startIso, callLogs, criterion, demos, leads, staffDirectory],
  );

  return (
    <Card className="border-border bg-white shadow-2xs">
      <CardHeader className="space-y-2.5 pb-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4 text-primary" aria-hidden="true" />
              Academic Counsellor Leading Points
            </CardTitle>
            <CardDescription className="text-xs">
              Ranked by <strong className="text-foreground">{activeMeta.label}</strong> ({formatDate(bounds.startIso)} – {formatDate(bounds.endIso)}).
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div
              role="group"
              aria-label="Leading points period"
              className="flex flex-wrap items-center gap-1"
            >
              {PERIOD_TABS.map((t) => (
                <Button
                  key={t.key}
                  type="button"
                  size="sm"
                  variant={period === t.key ? "default" : "outline"}
                  onClick={() => setPeriod(t.key)}
                  className="h-7 px-2.5 text-xs"
                >
                  {t.label}
                </Button>
              ))}
            </div>

            {period === "month" ? (
              <select
                aria-label="Select month for scoreboard"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-7 rounded-md border border-border bg-white px-2 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
              >
                {monthOptions.map((m) => (
                  <option key={m} value={m}>
                    {formatIsoMonthLabel(m)}
                  </option>
                ))}
              </select>
            ) : null}

            {period === "year" ? (
              <select
                aria-label="Select year for scoreboard"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="h-7 rounded-md border border-border bg-white px-2 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </div>

        {/* Criteria selector */}
        <div
          role="group"
          aria-label="Ranking criteria filter"
          className="flex flex-wrap items-center gap-1.5"
        >
          {CRITERIA_OPTIONS.map((opt) => {
            const active = criterion === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setCriterion(opt.key)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-secondary/40 text-foreground hover:bg-secondary",
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent>
        {rows.length === 0 ? (
          <EmptyState
            title="No Academic Counsellors Found"
            description="Active Academic Counsellor staff accounts will be ranked here."
            className="py-6"
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-secondary/50 text-muted-foreground">
                  <th className="py-2 pl-3 pr-2 font-medium w-20">Position</th>
                  <th className="py-2 px-2 font-medium">Counsellor</th>
                  <th className="py-2 px-2 text-right font-medium">{activeMeta.columnHeader}</th>
                  {criterion !== "overall" ? (
                    <th className="py-2 pl-2 pr-3 text-right font-medium">Overall Score</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70 bg-white">
                {rows.map((row) => (
                  <tr key={row.userId} className={row.rank === 1 ? "bg-blue-50/40" : undefined}>
                    <td className="py-2.5 pl-3 pr-2">
                      <span
                        className={cn(
                          "inline-flex h-6 min-w-6 items-center justify-center gap-1 rounded-full px-1.5 text-[11px] font-bold tabular-nums",
                          row.rank === 1
                            ? "bg-primary text-white"
                            : "border border-border bg-secondary/50 text-foreground",
                        )}
                      >
                        {row.rank === 1 ? (
                          <Trophy className="h-3 w-3" aria-hidden="true" />
                        ) : null}
                        #{row.rank}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 font-semibold text-foreground">{row.fullName}</td>
                    <td className="py-2.5 px-2 text-right">
                      <Badge variant="info" className="font-bold tabular-nums">
                        {row.criterionValue} {activeMeta.unitLabel}
                      </Badge>
                    </td>
                    {criterion !== "overall" ? (
                      <td className="py-2.5 pl-2 pr-3 text-right font-semibold text-muted-foreground tabular-nums">
                        {row.score} pts
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
