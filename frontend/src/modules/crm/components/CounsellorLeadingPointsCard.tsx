import * as React from "react";
import { Award, Trophy } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  LoadingState,
} from "@/components";
import {
  fetchCounsellorLeadingPointsScoreboard,
  fetchCrmActivityMonths,
} from "@/services";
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
  computeCounsellorOverallScoreboard,
  formatCeoPeriodSummary,
  formatDate,
  getCurrentIstMonthKey,
  getTodayIstIso,
  resolveCeoPeriodBounds,
  type CeoPeriodPreset,
  type CounsellorOverallScoreboardRow,
  type CounsellorRankingCriterion,
} from "@/utils";
import { CeoPeriodFilterControl } from "./CeoPeriodFilterControl";

export interface CounsellorLeadingPointsCardProps {
  readonly companyId?: string | null;
  readonly useCompanyScoreboardRpc?: boolean;
  readonly staffDirectory?: readonly StaffAccountRecord[];
  readonly leads?: readonly CrmLeadRecord[];
  readonly callLogs?: readonly CrmCallLogRecord[];
  readonly demos?: readonly CrmDemoBookingRecord[];
  readonly admissions?: readonly CrmAdmissionRecord[];
}

const CRITERIA_OPTIONS: Array<{
  key: CounsellorRankingCriterion;
  label: string;
  columnHeader: string;
  unitLabel: string;
}> = [
  { key: "call_connected", label: "Call Connect", columnHeader: "Call Connected", unitLabel: "calls" },
  { key: "processing", label: "Getting Processing Stage", columnHeader: "Processing Stage", unitLabel: "leads" },
  { key: "demo", label: "Getting Demo", columnHeader: "Demo Converted", unitLabel: "demos" },
  { key: "admission", label: "Getting Admission", columnHeader: "Admissions", unitLabel: "admissions" },
  { key: "low_dead", label: "Low Dead Stage", columnHeader: "Dead Stage (Lower Better)", unitLabel: "dead" },
  { key: "low_stuck", label: "Low Stuck Stage", columnHeader: "Stuck Stage (Lower Better)", unitLabel: "stuck" },
];

export const CounsellorLeadingPointsCard: React.FC<CounsellorLeadingPointsCardProps> = ({
  companyId = null,
  useCompanyScoreboardRpc = false,
  staffDirectory = [],
  leads = [],
  callLogs = [],
  demos = [],
  admissions = [],
}) => {
  const [todayIst] = React.useState(() => getTodayIstIso());
  const [currentMonthKey] = React.useState(() => getCurrentIstMonthKey());
  const [period, setPeriod] = React.useState<CeoPeriodPreset>("today");
  const [selectedMonth, setSelectedMonth] = React.useState<string>(() => getCurrentIstMonthKey());
  const [selectedYear, setSelectedYear] = React.useState<string>(() => getTodayIstIso().slice(0, 4));
  const [criterion, setCriterion] = React.useState<CounsellorRankingCriterion>("call_connected");
  const [rpcMonths, setRpcMonths] = React.useState<string[]>([]);
  const [rpcRows, setRpcRows] = React.useState<CounsellorOverallScoreboardRow[]>([]);
  const [loadedRpcKey, setLoadedRpcKey] = React.useState<string>("");
  const [rpcError, setRpcError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!useCompanyScoreboardRpc || !companyId) return;
    let cancelled = false;
    fetchCrmActivityMonths(companyId)
      .then((months) => {
        if (!cancelled && months.length > 0) {
          setRpcMonths(months);
        }
      })
      .catch(() => {
        // Ignore; local options still include current IST month & year
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, useCompanyScoreboardRpc]);

  const localPeriodOptions = React.useMemo(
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

  const periodOptions = React.useMemo(() => {
    if (!useCompanyScoreboardRpc || rpcMonths.length === 0) {
      return localPeriodOptions;
    }
    const monthSet = new Set([...localPeriodOptions.monthOptions, ...rpcMonths]);
    const monthOptions = Array.from(monthSet).sort((a, b) => b.localeCompare(a));
    const yearSet = new Set([...localPeriodOptions.yearOptions]);
    for (const m of monthOptions) {
      yearSet.add(m.slice(0, 4));
    }
    const yearOptions = Array.from(yearSet).sort((a, b) => b.localeCompare(a));
    return { monthOptions, yearOptions };
  }, [localPeriodOptions, rpcMonths, useCompanyScoreboardRpc]);

  const bounds = React.useMemo(
    () => resolveCeoPeriodBounds(period, todayIst, selectedMonth, selectedYear),
    [period, selectedMonth, selectedYear, todayIst],
  );

  const activeRpcKey =
    useCompanyScoreboardRpc && companyId
      ? `${companyId}:${bounds.startIso}:${bounds.endIso}:${criterion}`
      : "";
  const isRpcLoading = Boolean(activeRpcKey && loadedRpcKey !== activeRpcKey);

  React.useEffect(() => {
    if (!useCompanyScoreboardRpc || !companyId || !activeRpcKey) return;
    let cancelled = false;
    fetchCounsellorLeadingPointsScoreboard(companyId, bounds.startIso, bounds.endIso, criterion)
      .then((fetched) => {
        if (!cancelled) {
          setRpcRows(fetched);
          setRpcError(null);
          setLoadedRpcKey(activeRpcKey);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRpcError(err instanceof Error ? err.message : "Failed to load scoreboard.");
          setLoadedRpcKey(activeRpcKey);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeRpcKey, bounds.endIso, bounds.startIso, companyId, criterion, useCompanyScoreboardRpc]);

  const activeMeta =
    CRITERIA_OPTIONS.find((c) => c.key === criterion) ?? CRITERIA_OPTIONS[0];

  const localRows = React.useMemo(
    () =>
      useCompanyScoreboardRpc
        ? []
        : computeCounsellorOverallScoreboard({
            startIso: bounds.startIso,
            endIso: bounds.endIso,
            criterion,
            staffDirectory,
            leads,
            callLogs,
            demos,
            admissions,
          }),
    [
      admissions,
      bounds.endIso,
      bounds.startIso,
      callLogs,
      criterion,
      demos,
      leads,
      staffDirectory,
      useCompanyScoreboardRpc,
    ],
  );

  const rows = useCompanyScoreboardRpc ? rpcRows : localRows;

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
              Ranked by <strong className="text-foreground">{activeMeta.label}</strong> ({formatCeoPeriodSummary(period, bounds, formatDate)}).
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
            ariaLabel="Leading points period"
            compact
          />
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
        {isRpcLoading ? (
          <LoadingState label="Loading ranking..." rows={4} />
        ) : rpcError && useCompanyScoreboardRpc ? (
          <EmptyState
            title="Unable to Load Ranking"
            description={rpcError}
            className="py-6"
          />
        ) : rows.length === 0 ? (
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
                  <th className="py-2 pl-2 pr-3 text-right font-medium">{activeMeta.columnHeader}</th>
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
                    <td className="py-2.5 pl-2 pr-3 text-right">
                      <Badge variant="info" className="font-bold tabular-nums">
                        {row.criterionValue} {activeMeta.unitLabel}
                      </Badge>
                    </td>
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
