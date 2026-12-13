import * as React from "react";
import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components";

export interface BreakdownMetricRow {
  label: string;
  value: string | number;
  statusText?: string;
}

export interface MetricBreakdownCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  metrics: BreakdownMetricRow[];
  hasDatabaseTables: boolean;
  actionPath?: string;
  actionLabel?: string;
  footerSlot?: React.ReactNode;
}

export const MetricBreakdownCard: React.FC<MetricBreakdownCardProps> = ({
  title,
  description,
  icon: Icon,
  metrics,
  hasDatabaseTables,
  actionPath,
  actionLabel = "Open Module",
  footerSlot,
}) => {
  return (
    <Card className="flex flex-col border-border bg-card shadow-xs">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-secondary text-primary">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <CardTitle className="text-base">{title}</CardTitle>
              <CardDescription className="text-xs">{description}</CardDescription>
            </div>
          </div>
          {actionPath ? (
            <Button asChild variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs">
              <Link to={actionPath}>
                <span>{actionLabel}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-3">
        <div className="divide-y divide-border/80 rounded-lg border border-border bg-secondary/70">
          {metrics.map((metric) => (
            <div
              key={metric.label}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
            >
              <span className="text-xs font-medium text-muted-foreground sm:text-sm">
                {metric.label}
              </span>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground">{metric.value}</span>
                {!hasDatabaseTables || metric.statusText ? (
                  <Badge variant="outline" className="text-[10px]">
                    {metric.statusText ?? "No Data"}
                  </Badge>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        {footerSlot ? <div className="pt-1">{footerSlot}</div> : null}
      </CardContent>
    </Card>
  );
};
