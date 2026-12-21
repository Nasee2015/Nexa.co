import * as React from "react";
import { Button } from "@/components";
import { formatIsoMonthLabel, type CeoPeriodPreset } from "@/utils";

const CEO_PERIOD_TABS: Array<{ key: CeoPeriodPreset; label: string }> = [
  { key: "today", label: "Today" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "year", label: "Year" },
  { key: "total", label: "Total" },
];

export interface CeoPeriodFilterControlProps {
  readonly period: CeoPeriodPreset;
  readonly onPeriodChange: (period: CeoPeriodPreset) => void;
  readonly selectedMonth: string;
  readonly onMonthChange: (monthKey: string) => void;
  readonly monthOptions: readonly string[];
  readonly selectedYear: string;
  readonly onYearChange: (year: string) => void;
  readonly yearOptions: readonly string[];
  readonly ariaLabel?: string;
  readonly compact?: boolean;
}

/** Shared Today/Week/Month/Year/Total selector with conditional Month & Year dropdowns. */
export const CeoPeriodFilterControl: React.FC<CeoPeriodFilterControlProps> = ({
  period,
  onPeriodChange,
  selectedMonth,
  onMonthChange,
  monthOptions,
  selectedYear,
  onYearChange,
  yearOptions,
  ariaLabel = "Period filter",
  compact = false,
}) => {
  const heightClass = compact ? "h-7" : "h-8";
  const buttonPaddingClass = compact ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-xs";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div role="group" aria-label={ariaLabel} className="flex flex-wrap items-center gap-1">
        {CEO_PERIOD_TABS.map((tab) => (
          <Button
            key={tab.key}
            type="button"
            size="sm"
            variant={period === tab.key ? "default" : "outline"}
            onClick={() => onPeriodChange(tab.key)}
            className={buttonPaddingClass}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {period === "month" ? (
        <select
          aria-label={`Select month for ${ariaLabel}`}
          value={selectedMonth}
          onChange={(e) => onMonthChange(e.target.value)}
          className={`${heightClass} rounded-md border border-border bg-white px-2 text-xs font-medium text-foreground focus:border-primary focus:outline-none`}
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
          aria-label={`Select year for ${ariaLabel}`}
          value={selectedYear}
          onChange={(e) => onYearChange(e.target.value)}
          className={`${heightClass} rounded-md border border-border bg-white px-2 text-xs font-medium text-foreground focus:border-primary focus:outline-none`}
        >
          {yearOptions.map((yr) => (
            <option key={yr} value={yr}>
              {yr}
            </option>
          ))}
        </select>
      ) : null}
    </div>
  );
};
