import * as React from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/utils";

export interface DateFilterProps {
  id?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  className?: string;
}

export const DateFilter: React.FC<DateFilterProps> = ({
  id,
  label = "Date",
  value,
  onChange,
  min,
  max,
  className,
}) => {
  return (
    <div className={cn("min-w-0 max-w-full space-y-1 overflow-hidden", className)}>
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 w-full min-w-0 max-w-full bg-background"
      />
    </div>
  );
};
