import * as React from "react";
import { PieChart as PieChartIcon } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components";
import type { CrmLeadRecord, CrmLeadSource } from "@/types";
import { computeSourcePieBreakdown } from "@/utils";

export interface SourcePieChartCardProps {
  readonly leads: ReadonlyArray<CrmLeadRecord>;
  readonly sources: ReadonlyArray<CrmLeadSource>;
}

const PIE_RADIUS = 56;
const PIE_CIRCUMFERENCE = 2 * Math.PI * PIE_RADIUS;

export const SourcePieChartCard: React.FC<SourcePieChartCardProps> = ({
  leads,
  sources,
}) => {
  const [selectedSource, setSelectedSource] = React.useState<string>("all");

  const sourceOptions = React.useMemo(() => {
    const names = new Map<string, string>();
    for (const s of sources) {
      const trimmed = s.name.trim();
      if (trimmed) names.set(trimmed.toLowerCase(), trimmed);
    }
    for (const l of leads) {
      const trimmed = l.sourceName.trim();
      if (trimmed && !names.has(trimmed.toLowerCase())) {
        names.set(trimmed.toLowerCase(), trimmed);
      }
    }
    return Array.from(names.values()).sort((a, b) => a.localeCompare(b));
  }, [leads, sources]);

  const breakdown = React.useMemo(
    () => computeSourcePieBreakdown(leads, selectedSource),
    [leads, selectedSource],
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

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <PieChartIcon className="h-4 w-4 text-primary" aria-hidden="true" />
              Source Performance Report
            </CardTitle>
            <CardDescription className="text-xs">
              Select a lead source to inspect Not Started Stage, Processing Stage, Stuck Stage, Dead Stage, and Admission breakdown.
            </CardDescription>
          </div>
          <select
            aria-label="Filter source performance pie chart"
            value={selectedSource}
            onChange={(e) => setSelectedSource(e.target.value)}
            className="h-9 rounded-lg border border-border bg-white px-3 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All Sources ({leads.length})</option>
            {sourceOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </CardHeader>
      <CardContent>
        {breakdown.totalMatchingLeads === 0 ? (
          <EmptyState
            title="No Leads for This Source"
            description="Leads added or imported under this source will render here."
            className="py-6"
          />
        ) : (
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
            <div className="relative flex h-40 w-40 shrink-0 items-center justify-center">
              <svg
                viewBox="0 0 160 160"
                className="h-40 w-40 -rotate-90"
                role="img"
                aria-label="Source Performance Pie Chart"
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
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-bold text-foreground tabular-nums">
                  {breakdown.totalMatchingLeads}
                </span>
                <span className="text-[10px] font-medium text-muted-foreground">Leads</span>
              </div>
            </div>

            <div className="grid w-full flex-1 grid-cols-2 gap-2.5">
              {breakdown.slices.map((slice) => (
                <div
                  key={slice.key}
                  className="flex items-center justify-between rounded-lg border border-border bg-secondary/50 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: slice.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-xs font-medium text-foreground">
                      {slice.label}
                    </span>
                  </div>
                  <div className="ml-2 shrink-0 text-right">
                    <span className="text-sm font-bold text-foreground tabular-nums">
                      {slice.count}
                    </span>
                    <span className="ml-1 text-[11px] text-muted-foreground tabular-nums">
                      ({slice.percentage}%)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
