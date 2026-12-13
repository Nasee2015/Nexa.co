import * as React from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ProgressIndicator,
} from "@/components";
import type {
  CrmDashboardMetrics,
  CrmFollowupItem,
  CrmLeadRecord,
  CrmLeadSource,
} from "@/types";
import { SourcePerformanceCard } from "./SourcePerformanceCard";

export interface CrmReportsSectionProps {
  companyId?: string | null;
  leads: readonly CrmLeadRecord[];
  followups: readonly CrmFollowupItem[];
  metrics: CrmDashboardMetrics;
  sources?: readonly CrmLeadSource[];
}

export const CrmReportsSection: React.FC<CrmReportsSectionProps> = ({
  companyId = null,
  leads,
  followups,
  metrics,
  sources = [],
}) => {
  const courseCounts = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const lead of leads) {
      const label = lead.courseInterested || "Unspecified";
      map.set(label, (map.get(label) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [leads]);

  const lossReasons = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const lead of leads) {
      if (lead.status === "Lost" || lead.stageName.toLowerCase() === "lost") {
        const label = lead.lossReasonName || "Unspecified Reason";
        map.set(label, (map.get(label) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [leads]);

  const monthlyTrends = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const lead of leads) {
      const monthKey = (lead.enquiryDate || lead.createdAt || "").slice(0, 7) || "Unknown";
      map.set(monthKey, (map.get(monthKey) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([month, count]) => ({ month, count }))
      .sort((a, b) => a.month.localeCompare(b.month));
  }, [leads]);

  const followupStats = React.useMemo(() => {
    const completed = followups.filter((f) => f.status === "Completed").length;
    const missed = followups.filter((f) => f.status === "Missed").length;
    const scheduled = followups.filter((f) => f.status === "Scheduled").length;
    const rate =
      followups.length > 0 ? Math.round((completed / followups.length) * 100) : 0;
    return { total: followups.length, completed, missed, scheduled, rate };
  }, [followups]);

  return (
    <div className="space-y-4">
      <SourcePerformanceCard
        companyId={companyId}
        leads={leads}
        sources={sources}
      />
      <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Source-wise Enquiries</CardTitle>
          <CardDescription>Enquiry volume across active lead sources.</CardDescription>
        </CardHeader>
        <CardContent>
          {metrics.sourceOverview.length === 0 ? (
            <EmptyState title="No Data" description="Lead source analytics appear when enquiries are saved." />
          ) : (
            <div className="space-y-3">
              {metrics.sourceOverview.map((src) => (
                <ProgressIndicator
                  key={src.sourceName}
                  label={`${src.sourceName} (${src.count})`}
                  value={metrics.totalLeads > 0 ? (src.count / metrics.totalLeads) * 100 : 0}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Course-wise Enquiries</CardTitle>
          <CardDescription>Demand breakdown across Waytone courses.</CardDescription>
        </CardHeader>
        <CardContent>
          {courseCounts.length === 0 ? (
            <EmptyState title="No Data" description="Course enquiry breakdown awaits live leads." />
          ) : (
            <div className="space-y-3">
              {courseCounts.map((item) => (
                <ProgressIndicator
                  key={item.name}
                  label={`${item.name} (${item.count})`}
                  value={metrics.totalLeads > 0 ? (item.count / metrics.totalLeads) * 100 : 0}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Employee-wise Enquiries & Conversion</CardTitle>
          <CardDescription>Total leads handled and admission conversion rate per counsellor.</CardDescription>
        </CardHeader>
        <CardContent>
          {metrics.employeePerformance.length === 0 ? (
            <EmptyState title="No Data" description="Counsellor assignment metrics appear once leads exist." />
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border bg-secondary/60">
              {metrics.employeePerformance.map((emp) => (
                <div key={emp.employeeId} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                  <span className="font-medium text-foreground">{emp.employeeName}</span>
                  <span className="text-xs text-muted-foreground">
                    {emp.convertedLeads}/{emp.totalLeads} converted ({emp.conversionRate}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Follow-up Performance & Lost Reasons</CardTitle>
          <CardDescription>Scheduled vs completed follow-ups and lost enquiry breakdown.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ProgressIndicator
            value={followupStats.rate}
            label={`Follow-up Completion (${followupStats.completed}/${followupStats.total})`}
          />
          {lossReasons.length === 0 ? (
            <EmptyState title="No Lost Lead Reasons Recorded" description="Lost stage entries will break down here." className="py-5" />
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border bg-secondary/60">
              {lossReasons.map((reason) => (
                <div key={reason.name} className="flex items-center justify-between px-3.5 py-2 text-xs">
                  <span className="font-medium text-foreground">{reason.name}</span>
                  <span className="font-semibold text-destructive">{reason.count}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle className="text-base">Monthly Enquiry Trends</CardTitle>
          <CardDescription>Enquiry volume grouped by calendar month.</CardDescription>
        </CardHeader>
        <CardContent>
          {monthlyTrends.length === 0 ? (
            <EmptyState title="No Monthly Enquiry Data" description="Monthly trends populate automatically from live enquiry dates." />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
              {monthlyTrends.map((trend) => (
                <div key={trend.month} className="rounded-lg border border-border bg-secondary/60 p-3">
                  <p className="text-xs text-muted-foreground">{trend.month}</p>
                  <p className="text-xl font-bold text-foreground">{trend.count}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
    </div>
  );
};
