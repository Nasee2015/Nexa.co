import * as React from "react";
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  Layers,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Card, CardContent } from "@/components";
import type { DashboardOverviewMetrics } from "@/types";

export interface OverviewKpiGridProps {
  metrics: DashboardOverviewMetrics;
  hasDatabaseTables: boolean;
}

interface KpiCardDescriptor {
  key: string;
  label: string;
  displayValue: string;
  statusCaption: string;
  icon: LucideIcon;
}

export const OverviewKpiGrid: React.FC<OverviewKpiGridProps> = ({
  metrics,
  hasDatabaseTables,
}) => {
  const noDataLabel = hasDatabaseTables ? "Live CRM count" : "No Data";

  const cards: KpiCardDescriptor[] = [
    {
      key: "totalLeads",
      label: "Total Leads",
      displayValue: String(metrics.totalLeads),
      statusCaption: metrics.totalLeads === 0 && !hasDatabaseTables ? "No Data" : noDataLabel,
      icon: Users,
    },
    {
      key: "newEnquiries",
      label: "New Enquiries",
      displayValue: String(metrics.newEnquiries),
      statusCaption: metrics.newEnquiries === 0 && !hasDatabaseTables ? "No Data" : noDataLabel,
      icon: Layers,
    },
    {
      key: "activeFollowups",
      label: "Follow-ups",
      displayValue: String(metrics.activeFollowups),
      statusCaption: metrics.activeFollowups === 0 && !hasDatabaseTables ? "No Data" : noDataLabel,
      icon: Clock,
    },
    {
      key: "demoBookings",
      label: "Demo Bookings",
      displayValue: String(metrics.demoBookings),
      statusCaption: metrics.demoBookings === 0 && !hasDatabaseTables ? "No Data" : noDataLabel,
      icon: CalendarCheck,
    },
    {
      key: "admissionsConverted",
      label: "Converted Leads",
      displayValue: String(metrics.admissionsConverted),
      statusCaption:
        metrics.admissionsConverted === 0 && !hasDatabaseTables ? "No Data" : noDataLabel,
      icon: CheckCircle2,
    },
    {
      key: "conversionRate",
      label: "Conversion Rate",
      displayValue: `${metrics.conversionRate}%`,
      statusCaption: hasDatabaseTables ? "CRM pipeline ratio" : "No Data",
      icon: TrendingUp,
    },
  ];

  return (
    <section
      aria-label="CRM Key Performance Overview"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <Card key={card.key} className="border-border bg-card shadow-xs">
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-xs font-medium text-muted-foreground">
                    {card.label}
                  </p>
                  <p className="text-2xl font-bold tracking-tight text-foreground">
                    {card.displayValue}
                  </p>
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {card.statusCaption}
                  </p>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-secondary text-primary">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
};
