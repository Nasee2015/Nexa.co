import * as React from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/utils";

export interface ConfirmationAlertProps {
  title: string;
  description: string;
  tone?: "info" | "warning" | "success" | "destructive";
  action?: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<ConfirmationAlertProps["tone"]>, string> = {
  info: "border-primary/25 bg-secondary text-foreground",
  warning: "border-warning/30 bg-warning/10 text-foreground",
  success: "border-success/30 bg-success/10 text-foreground",
  destructive: "border-destructive/30 bg-destructive/5 text-foreground",
};

const ICON_CLASSES: Record<NonNullable<ConfirmationAlertProps["tone"]>, string> = {
  info: "text-primary",
  warning: "text-warning",
  success: "text-success",
  destructive: "text-destructive",
};

export const ConfirmationAlert: React.FC<ConfirmationAlertProps> = ({
  title,
  description,
  tone = "info",
  action,
  className,
}) => {
  const Icon =
    tone === "success" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;

  return (
    <div
      role="status"
      className={cn(
        "flex flex-col gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between",
        TONE_CLASSES[tone],
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", ICON_CLASSES[tone])} aria-hidden="true" />
        <div className="space-y-0.5 text-sm">
          <p className="font-semibold">{title}</p>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
};
