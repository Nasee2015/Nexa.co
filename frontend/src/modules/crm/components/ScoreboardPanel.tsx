import * as React from "react";
import { Medal, Trophy } from "lucide-react";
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
import type { CrmScoreboardEntry, CrmScoreboardPeriod } from "@/types";
import { cn } from "@/utils";

export interface ScoreboardPanelProps {
  entries: readonly CrmScoreboardEntry[];
  period: CrmScoreboardPeriod;
  onPeriodChange: (period: CrmScoreboardPeriod) => void;
  currentUserId?: string | null;
  isLoading?: boolean;
}

const PERIOD_OPTIONS: Array<{ value: CrmScoreboardPeriod; label: string }> = [
  { value: "live", label: "Live (Today)" },
  { value: "yesterday", label: "Yesterday" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];

export const ScoreboardPanel: React.FC<ScoreboardPanelProps> = ({
  entries,
  period,
  onPeriodChange,
  currentUserId,
  isLoading = false,
}) => {
  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="space-y-2 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Trophy className="h-4 w-4 text-primary" aria-hidden="true" />
              Company Scoreboard
            </CardTitle>
            <CardDescription className="text-xs">
              Live IST performance ranking across active Waytone staff.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-1">
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => onPeriodChange(opt.value)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                  period === opt.value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-secondary",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
          <Badge variant="outline" className="font-normal">
            Demo Booked: +5 pts
          </Badge>
          <Badge variant="outline" className="font-normal">
            Closing After Demo: +5 pts
          </Badge>
          <Badge variant="outline" className="font-normal">
            Direct Admission: +10 pts
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {isLoading ? (
          <LoadingState label="Loading scoreboard..." rows={4} />
        ) : entries.length === 0 ? (
          <EmptyState
            title="No Scoreboard Activity Yet"
            description="Staff points, demos, and admissions for this period will rank here automatically."
          />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-secondary/60 text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">Rank</th>
                  <th className="px-3 py-2 font-semibold">Staff Member</th>
                  <th className="px-3 py-2 font-semibold text-right">Demos</th>
                  <th className="px-3 py-2 font-semibold text-right">Admissions</th>
                  <th className="px-3 py-2 font-semibold text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {entries.map((row) => {
                  const isSelf = Boolean(currentUserId && row.userId === currentUserId);
                  return (
                    <tr
                      key={row.membershipId}
                      className={cn(
                        isSelf ? "bg-primary/5 font-semibold" : "hover:bg-secondary/30",
                      )}
                    >
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          {row.rank <= 3 ? (
                            <Medal
                              className={cn(
                                "h-3.5 w-3.5",
                                row.rank === 1
                                  ? "text-amber-500"
                                  : row.rank === 2
                                    ? "text-slate-400"
                                    : "text-amber-700",
                              )}
                              aria-hidden="true"
                            />
                          ) : null}
                          #{row.rank}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-foreground">{row.fullName}</span>
                          {isSelf ? <Badge variant="default">You</Badge> : null}
                          <span className="text-[11px] text-muted-foreground">{row.roleName}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{row.demosCount}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{row.admissionsCount}</td>
                      <td className="px-3 py-2 text-right font-bold text-primary tabular-nums">
                        {row.totalPoints}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
