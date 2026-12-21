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
  computeCounsellorOverallScoreboard,
  formatDate,
  getTodayIstIso,
  resolveCeoPeriodBounds,
  type CeoPeriodPreset,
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

export const CounsellorLeadingPointsCard: React.FC<CounsellorLeadingPointsCardProps> = ({
  staffDirectory,
  leads,
  callLogs,
  demos,
  admissions,
}) => {
  const [todayIst] = React.useState(() => getTodayIstIso());
  const [period, setPeriod] = React.useState<CeoPeriodPreset>("today");

  const bounds = React.useMemo(
    () => resolveCeoPeriodBounds(period, todayIst),
    [period, todayIst],
  );

  const rows = React.useMemo(
    () =>
      computeCounsellorOverallScoreboard({
        startIso: bounds.startIso,
        endIso: bounds.endIso,
        staffDirectory,
        leads,
        callLogs,
        demos,
        admissions,
      }),
    [admissions, bounds.endIso, bounds.startIso, callLogs, demos, leads, staffDirectory],
  );

  return (
    <Card className="border-border bg-white shadow-2xs">
      <CardHeader className="space-y-2.5 pb-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4 text-primary" aria-hidden="true" />
              Academic Counsellor Leading Points
              <Badge variant="info" className="text-[10px]">
                Overall Scoreboard
              </Badge>
            </CardTitle>
            <CardDescription className="text-xs">
              Overall score across Call Connect, Processing Stage, Demo, Admission &amp; low Stuck/Dead stages ({formatDate(bounds.startIso)} – {formatDate(bounds.endIso)}).
            </CardDescription>
          </div>

          <div
            role="group"
            aria-label="Counsellor leading points period"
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
        </div>

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-border bg-secondary/40 px-2.5 py-1.5 text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground">Overall Scoring:</span>
          <span className="text-primary font-medium">+1 Call Connect</span>
          <span>·</span>
          <span className="text-sky-700 font-medium">+2 Processing</span>
          <span>·</span>
          <span className="text-amber-700 font-medium">+5 Demo</span>
          <span>·</span>
          <span className="text-emerald-700 font-medium">+10 Admission</span>
          <span>·</span>
          <span className="text-slate-800 font-medium">-1 Stuck</span>
          <span>·</span>
          <span className="text-destructive font-medium">-1 Dead</span>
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
          <div className="divide-y divide-border rounded-lg border border-border bg-secondary/20">
            {rows.map((row) => (
              <div
                key={row.userId}
                className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={
                      row.rank === 1
                        ? "flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white"
                        : "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-white text-xs font-bold text-foreground"
                    }
                  >
                    {row.rank === 1 ? <Trophy className="h-3.5 w-3.5" aria-hidden="true" /> : row.rank}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <p className="truncate text-sm font-semibold text-foreground">{row.fullName}</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 font-medium text-primary tabular-nums">
                        Conn: {row.callConnected}
                      </span>
                      <span className="rounded bg-sky-50 px-1.5 py-0.5 font-medium text-sky-700 tabular-nums">
                        Proc: {row.processingStageCount}
                      </span>
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700 tabular-nums">
                        Demo: {row.demoConverted}
                      </span>
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700 tabular-nums">
                        Adm: {row.admissions}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-800 tabular-nums">
                        Stuck: {row.stuckStageCount}
                      </span>
                      <span className="rounded bg-red-50 px-1.5 py-0.5 font-medium text-destructive tabular-nums">
                        Dead: {row.deadStageCount}
                      </span>
                    </div>
                  </div>
                </div>
                <Badge variant="info" className="self-start shrink-0 text-xs font-bold tabular-nums sm:self-center">
                  {row.score} pts
                </Badge>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
