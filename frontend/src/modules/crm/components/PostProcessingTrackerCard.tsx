import * as React from "react";
import { ArrowRight, CheckCircle2, Layers, X, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, StatusBadge } from "@/components";
import type { CrmAdmissionRecord, CrmDemoBookingRecord, CrmLeadRecord } from "@/types";
import { cn, computePostProcessingOutcomes, formatPhoneNumber } from "@/utils";

type TrackerBucketKey = "active" | "lost" | "admission";

export interface PostProcessingTrackerCardProps {
  readonly title?: string;
  readonly subtitle?: string;
  readonly leads: readonly CrmLeadRecord[];
  readonly demos?: readonly CrmDemoBookingRecord[];
  readonly admissions?: readonly CrmAdmissionRecord[];
  readonly className?: string;
}

/**
 * Tracks outcomes strictly after a lead has entered any Processing Stage
 * (Follow-up, Demo Booked, Demo Completed, Interest): how many remain active
 * in processing vs converted to Lost vs converted to Admission.
 */
export const PostProcessingTrackerCard: React.FC<PostProcessingTrackerCardProps> = ({
  title = "Post-Processing Conversion Tracker",
  subtitle = "Leads that entered Processing Stage -> Lost vs Admission",
  leads,
  demos = [],
  admissions = [],
  className,
}) => {
  const [selectedBucket, setSelectedBucket] = React.useState<TrackerBucketKey | null>(null);

  const summary = React.useMemo(
    () =>
      computePostProcessingOutcomes({
        leads,
        demos,
        admissions,
      }),
    [admissions, demos, leads],
  );

  const denominator = Math.max(summary.totalEnteredProcessing, 1);
  const activePct = Math.round((summary.stillInProcessing / denominator) * 100);
  const lostPctWidth = Math.round((summary.convertedToLost / denominator) * 100);
  const admissionPctWidth = Math.round((summary.convertedToAdmission / denominator) * 100);

  const bucketList: Array<{
    key: TrackerBucketKey | "total";
    label: string;
    count: number;
    pctText?: string;
    tone: string;
    leads?: readonly CrmLeadRecord[];
  }> = [
    {
      key: "total",
      label: "Entered Processing",
      count: summary.totalEnteredProcessing,
      tone: "text-foreground",
    },
    {
      key: "active",
      label: "Active Processing",
      count: summary.stillInProcessing,
      pctText: `${activePct}%`,
      tone: "text-primary",
      leads: summary.activeProcessingLeads,
    },
    {
      key: "lost",
      label: "Converted to Lost",
      count: summary.convertedToLost,
      pctText: `${summary.lostRate}%`,
      tone: "text-rose-600",
      leads: summary.lostLeads,
    },
    {
      key: "admission",
      label: "Converted to Admission",
      count: summary.convertedToAdmission,
      pctText: `${summary.admissionRate}%`,
      tone: "text-emerald-600",
      leads: summary.admissionLeads,
    },
  ];

  const activeDetails =
    selectedBucket === "active"
      ? { label: "Active Processing Leads", rows: summary.activeProcessingLeads }
      : selectedBucket === "lost"
        ? { label: "Post-Processing Lost Leads", rows: summary.lostLeads }
        : selectedBucket === "admission"
          ? { label: "Post-Processing Admissions", rows: summary.admissionLeads }
          : null;

  return (
    <Card className={cn("border-border bg-card shadow-xs", className)}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-1.5 text-sm font-bold text-foreground">
              <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
              {title}
            </CardTitle>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{subtitle}</p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px]">
            <Badge variant="outline" className="border-rose-200 bg-rose-50 text-rose-700">
              Lost: {summary.convertedToLost} ({summary.lostRate}%)
            </Badge>
            <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
              Admission: {summary.convertedToAdmission} ({summary.admissionRate}%)
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-2.5 pt-0">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {bucketList.map((item) => {
            const clickable = item.key !== "total";
            const isSelected = selectedBucket === item.key;
            if (!clickable) {
              return (
                <div
                  key={item.key}
                  className="rounded-lg border border-border bg-secondary/40 px-2.5 py-2"
                >
                  <p className="truncate text-[10px] font-medium text-muted-foreground">
                    {item.label}
                  </p>
                  <p className={cn("mt-0.5 text-lg font-bold leading-tight tabular-nums", item.tone)}>
                    {item.count}
                  </p>
                </div>
              );
            }
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setSelectedBucket((prev) =>
                    prev === item.key ? null : (item.key as TrackerBucketKey),
                  )
                }
                className={cn(
                  "rounded-lg border px-2.5 py-2 text-left transition-colors",
                  isSelected
                    ? "border-primary bg-blue-50/70 ring-1 ring-primary"
                    : "border-border bg-card hover:border-primary/40 hover:bg-secondary/40",
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="truncate text-[10px] font-medium text-muted-foreground">
                    {item.label}
                  </p>
                  {item.pctText ? (
                    <span className="text-[10px] font-semibold text-muted-foreground tabular-nums">
                      {item.pctText}
                    </span>
                  ) : null}
                </div>
                <p className={cn("mt-0.5 text-lg font-bold leading-tight tabular-nums", item.tone)}>
                  {item.count}
                </p>
              </button>
            );
          })}
        </div>

        {summary.totalEnteredProcessing > 0 ? (
          <div className="space-y-1">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-secondary">
              {admissionPctWidth > 0 ? (
                <div
                  className="bg-emerald-500 transition-all"
                  style={{ width: `${admissionPctWidth}%` }}
                  title={`Admission: ${summary.convertedToAdmission} (${summary.admissionRate}%)`}
                />
              ) : null}
              {activePct > 0 ? (
                <div
                  className="bg-primary transition-all"
                  style={{ width: `${activePct}%` }}
                  title={`Active Processing: ${summary.stillInProcessing} (${activePct}%)`}
                />
              ) : null}
              {lostPctWidth > 0 ? (
                <div
                  className="bg-rose-500 transition-all"
                  style={{ width: `${lostPctWidth}%` }}
                  title={`Lost: ${summary.convertedToLost} (${summary.lostRate}%)`}
                />
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[10px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                Admission ({summary.convertedToAdmission})
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                Active Processing ({summary.stillInProcessing})
              </span>
              <span className="inline-flex items-center gap-1">
                <XCircle className="h-3 w-3 text-rose-600" aria-hidden="true" />
                Lost ({summary.convertedToLost})
              </span>
            </div>
          </div>
        ) : null}

        {activeDetails ? (
          <div className="space-y-1.5 rounded-lg border border-primary/25 bg-secondary/20 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-foreground">
                {activeDetails.label} ({activeDetails.rows.length})
              </h4>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedBucket(null)}
                className="h-6 gap-1 px-2 text-[11px] text-muted-foreground"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                Close
              </Button>
            </div>
            {activeDetails.rows.length === 0 ? (
              <p className="py-2 text-center text-xs text-muted-foreground">
                No leads in this bucket yet.
              </p>
            ) : (
              <div className="grid max-h-60 gap-1.5 overflow-y-auto sm:grid-cols-2">
                {activeDetails.rows.map((lead) => (
                  <Link
                    key={lead.id}
                    to={`/crm/leads/${lead.id}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs transition-colors hover:border-primary/40 hover:bg-secondary/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {lead.studentName || lead.parentName || lead.leadName}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground">
                        {formatPhoneNumber(lead.primaryPhone)} · {lead.sourceName || "Direct"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <StatusBadge status={lead.stageName || lead.status} />
                      <ArrowRight className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};
