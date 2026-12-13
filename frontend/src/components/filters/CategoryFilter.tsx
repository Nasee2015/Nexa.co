import * as React from "react";
import { Label } from "@/components/ui/label";
import { Select, type SelectOption } from "@/components/ui/select";
import { cn } from "@/utils";

export interface CategoryFilterProps {
  id?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  allLabel?: string;
  className?: string;
}

export const CategoryFilter: React.FC<CategoryFilterProps> = ({
  id,
  label = "Category",
  value,
  onChange,
  options,
  allLabel = "All Categories",
  className,
}) => {
  return (
    <div className={cn("space-y-1", className)}>
      <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      <Select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        options={[{ value: "all", label: allLabel }, ...options]}
      />
    </div>
  );
};
