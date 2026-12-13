import * as React from "react";
import {
  Clock,
  CreditCard,
  GraduationCap,
  Layers,
  UserCheck,
  UserPlus,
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
  const noDataLabel = hasDatabaseTables ? "Live database count" : "No Data";

  const cards: KpiCardDescriptor[] = [
    {
      key: "totalStudents",
      label: "Total Students",
      displayValue: String(metrics.totalStudents),
      statusCaption: metrics.totalStudents === 0 && !hasDatabaseTables ? "No Data" : noDataLabel,
      icon: GraduationCap,
    },
    {
      key: "newAdmissions",
      label: "New Admissions",
      displayValue: String(metrics.newAdmissions),
      statusCaption: metrics.newAdmissions === 0 && !hasDatabaseTables ? "No Data" : noDataLabel,
      icon: UserPlus,
    },
    {
      key: "activeBatches",
      label: "Active Batches",
      displayValue: String(metrics.activeBatches),
      statusCaption: metrics.activeBatches === 0 && !hasDatabaseTables ? "No Data" : noDataLabel,
      icon: Layers,
    },
    {
      key: "totalMentors",
      label: "Total Mentors",
      displayValue: String(metrics.totalMentors),
      statusCaption: metrics.totalMentors === 0 && !hasDatabaseTables ? "No Data" : noDataLabel,
      icon: UserCheck,
    },
    {
      key: "todaysAttendance",
      label: "Today's Attendance",
      displayValue:
        metrics.todaysAttendancePercentage === null
          ? "0%"
          : `${metrics.todaysAttendancePercentage}%`,
      statusCaption:
        metrics.todaysAttendancePercentage === null ? "No Data" : "Recorded today",
      icon: Clock,
    },
    {
      key: "pendingFees",
      label: "Pending Fees",
      displayValue:
        metrics.pendingFeesAmount === null
          ? "0"
          : metrics.pendingFeesAmount.toLocaleString("en-IN"),
      statusCaption:
        metrics.pendingFeesAmount === null ? "No Data" : "Awaiting collection",
      icon: CreditCard,
    },
  ];

  return (
    <section aria-label="Key Performance Overview" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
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
                </div>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-secondary text-primary">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <p className="mt-2.5 text-[11px] font-medium text-muted-foreground">
                {card.statusCaption}
              </p>
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
};
