import * as React from "react";
import { IndianRupee, PhoneCall, Sparkles, Wallet } from "lucide-react";
import { Badge, Card, CardContent } from "@/components";
import {
  cn,
  formatCurrencyINR,
  formatIsoMonthLabel,
  type CounsellorMonthlyRevenueSummary,
} from "@/utils";

export interface CounsellorRevenueBoxProps {
  readonly summary: CounsellorMonthlyRevenueSummary;
  readonly selectedMonth: string;
  readonly monthOptions: readonly string[];
  readonly onMonthChange: (monthKey: string) => void;
  readonly className?: string;
}

/**
 * Compact Monthly Revenue & Call Connect Incentive Box for Academic Counsellors.
 * Formula:
 *   - 1 Call Connect in a Day = 2 points (INR 2)
 *   - 1 Admission = 10% commission on Admission Paid Fees
 */
export const CounsellorRevenueBox: React.FC<CounsellorRevenueBoxProps> = ({
  summary,
  selectedMonth,
  monthOptions,
  onMonthChange,
  className,
}) => {
  return (
    <Card className={cn("border-primary/25 bg-card shadow-2xs", className)}>
      <CardContent className="space-y-2 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-primary/20 bg-blue-50 text-primary">
              <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-xs font-bold text-foreground sm:text-sm">Revenue Box</h3>
                <Badge variant="outline" className="border-primary/30 bg-blue-50/70 px-1.5 py-0 text-[10px] font-semibold text-primary">
                  {summary.monthLabel}
                </Badge>
              </div>
              <p className="truncate text-[10px] text-muted-foreground">
                1 Call Connect = 2 pts · Admission = 10% Paid Fees Commission
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="counsellor-revenue-month" className="sr-only">
              Select Revenue Month
            </label>
            <select
              id="counsellor-revenue-month"
              value={selectedMonth}
              onChange={(e) => onMonthChange(e.target.value)}
              className="h-7 rounded-md border border-input bg-white px-2 text-xs font-medium text-foreground shadow-2xs focus:border-primary focus:outline-none"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {formatIsoMonthLabel(m)}
                </option>
              ))}
            </select>
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-right">
              <p className="text-[9px] font-semibold uppercase tracking-wide text-emerald-700">
                Month Revenue
              </p>
              <p className="text-sm font-bold leading-tight text-emerald-800 tabular-nums sm:text-base">
                {formatCurrencyINR(summary.totalMonthRevenue)}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
          <div className="rounded-lg border border-border bg-secondary/40 px-2.5 py-1.5">
            <div className="flex items-center justify-between gap-1 text-[10px] font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <PhoneCall className="h-3 w-3 text-primary" aria-hidden="true" />
                Today Call Connect
              </span>
              <span className="font-semibold text-primary tabular-nums">1 call = 2 pts</span>
            </div>
            <p className="mt-0.5 text-sm font-bold text-foreground tabular-nums">
              {summary.todayCallConnectPoints} pts{" "}
              <span className="text-[11px] font-medium text-muted-foreground">
                ({summary.todayConnectedCalls} calls)
              </span>
            </p>
          </div>

          <div className="rounded-lg border border-border bg-secondary/40 px-2.5 py-1.5">
            <div className="flex items-center justify-between gap-1 text-[10px] font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-indigo-600" aria-hidden="true" />
                Month Call Connect ({summary.monthLabel})
              </span>
            </div>
            <p className="mt-0.5 text-sm font-bold text-indigo-700 tabular-nums">
              {formatCurrencyINR(summary.monthCallConnectAmount)}{" "}
              <span className="text-[11px] font-medium text-muted-foreground">
                ({summary.monthConnectedCalls} calls · {summary.monthCallConnectPoints} pts)
              </span>
            </p>
          </div>

          <div className="rounded-lg border border-border bg-secondary/40 px-2.5 py-1.5">
            <div className="flex items-center justify-between gap-1 text-[10px] font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <IndianRupee className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                Admission Commission (10%)
              </span>
              <span className="font-semibold text-emerald-700 tabular-nums">
                {summary.monthAdmissionCount} adm
              </span>
            </div>
            <p className="mt-0.5 text-sm font-bold text-emerald-700 tabular-nums">
              {formatCurrencyINR(summary.monthAdmissionCommission)}{" "}
              <span className="text-[11px] font-medium text-muted-foreground">
                on {formatCurrencyINR(summary.monthAdmissionPaidFees)} paid
              </span>
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
