import * as React from "react";
import { Activity } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "@/components";
import type { RecentActivityItem } from "@/types";

export interface RecentActivitiesCardProps {
  activities: RecentActivityItem[];
}

export const RecentActivitiesCard: React.FC<RecentActivitiesCardProps> = ({
  activities,
}) => {
  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-secondary text-primary">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <CardTitle className="text-base">Recent CRM Activities</CardTitle>
              <CardDescription className="text-xs">
                Real-time operational log across Waytone CRM
              </CardDescription>
            </div>
          </div>
          <Badge variant="outline">{activities.length} Events</Badge>
        </div>
      </CardHeader>

      <CardContent>
        {activities.length > 0 ? (
          <ul className="divide-y divide-border/80 rounded-lg border border-border bg-secondary/70">
            {activities.map((item) => (
              <li
                key={item.id}
                className="flex flex-col justify-between gap-1 px-4 py-3 text-sm sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-foreground">{item.title}</p>
                  <p className="text-xs text-muted-foreground">{item.module}</p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {item.timestamp}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<Activity className="h-5 w-5" aria-hidden="true" />}
            title="No recent CRM activities"
            description="No database events exist yet. Verified lead enquiries, call tracking, follow-ups, demo reports, and point credits will appear here automatically."
          />
        )}
      </CardContent>
    </Card>
  );
};
