import * as React from "react";
import { cn } from "@/utils";

export interface ProgressIndicatorProps {
  value: number;
  label?: string;
  showPercentage?: boolean;
  className?: string;
}

export const ProgressIndicator: React.FC<ProgressIndicatorProps> = ({
  value,
  label,
  showPercentage = true,
  className,
}) => {
  const clamped = Math.min(100, Math.max(0, Math.round(value)));

  return (
    <div className={cn("w-full space-y-1.5", className)}>
      {label || showPercentage ? (
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-foreground">{label ?? "Progress"}</span>
          {showPercentage ? (
            <span className="font-medium text-muted-foreground">{clamped}%</span>
          ) : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        className="h-2 w-full overflow-hidden rounded-full bg-secondary"
      >
        <div
          className="h-full rounded-full bg-primary transition-all duration-200"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};
