import * as React from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ResetFiltersButtonProps {
  onReset: () => void;
  disabled?: boolean;
  label?: string;
}

export const ResetFiltersButton: React.FC<ResetFiltersButtonProps> = ({
  onReset,
  disabled = false,
  label = "Reset Filters",
}) => {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={disabled}
      onClick={onReset}
      className="gap-1.5"
    >
      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </Button>
  );
};
