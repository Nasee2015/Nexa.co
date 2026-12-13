import * as React from "react";
import { cn } from "@/utils";

export interface FormSectionProps {
  title: string;
  description?: string;
  columns?: 1 | 2 | 3;
  children: React.ReactNode;
  className?: string;
}

const GRID_CLASS_BY_COLS: Record<NonNullable<FormSectionProps["columns"]>, string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
};

export const FormSection: React.FC<FormSectionProps> = ({
  title,
  description,
  columns = 2,
  children,
  className,
}) => {
  return (
    <fieldset className={cn("space-y-3 rounded-lg border border-border bg-card p-4", className)}>
      <div className="border-b border-border/80 pb-2">
        <legend className="text-sm font-semibold text-foreground">{title}</legend>
        {description ? (
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className={cn("grid gap-4", GRID_CLASS_BY_COLS[columns])}>{children}</div>
    </fieldset>
  );
};
