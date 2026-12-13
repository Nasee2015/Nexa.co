import * as React from "react";
import { CalendarDays, RefreshCw } from "lucide-react";
import { Badge, Button, Card, CardContent } from "@/components";

export interface WelcomeBannerProps {
  hasDatabaseTables: boolean;
  statusMessage: string;
  isLoading: boolean;
  onRefresh: () => void;
}

function formatCurrentDate(): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date());
}

export const WelcomeBanner: React.FC<WelcomeBannerProps> = ({
  hasDatabaseTables,
  statusMessage,
  isLoading,
  onRefresh,
}) => {
  const [formattedDate] = React.useState<string>(() => formatCurrentDate());

  return (
    <Card className="overflow-hidden border-border bg-secondary/70 shadow-none">
      <CardContent className="flex flex-col gap-4 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={hasDatabaseTables ? "success" : "info"}>
              {hasDatabaseTables ? "Live Database Connected" : "Empty State Ready"}
            </Badge>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{formattedDate}</span>
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Good Morning, Nasim!
          </h1>
          <p className="text-sm font-medium text-foreground/90">
            Welcome to Waytone CRM.
          </p>
          <p className="text-sm text-muted-foreground">
            Manage leads, staff assignments, call follow-ups, demo tracking, and team performance.
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 lg:items-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isLoading}
            className="gap-1.5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh Overview
          </Button>
          <p className="max-w-xs text-xs text-muted-foreground lg:text-right">
            {statusMessage}
          </p>
        </div>
      </CardContent>
    </Card>
  );
};
