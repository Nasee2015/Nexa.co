import * as React from "react";
import { Badge, type BadgeProps } from "@/components/ui/badge";

export type PriorityLevel = "low" | "medium" | "high" | "urgent";

const PRIORITY_VARIANT_MAP: Record<PriorityLevel, BadgeProps["variant"]> = {
  low: "secondary",
  medium: "info",
  high: "warning",
  urgent: "destructive",
};

export interface PriorityBadgeProps extends Omit<BadgeProps, "variant"> {
  priority: PriorityLevel | string;
}

export const PriorityBadge: React.FC<PriorityBadgeProps> = ({
  priority,
  className,
  ...props
}) => {
  const normalized = priority.trim().toLowerCase() as PriorityLevel;
  const variant = PRIORITY_VARIANT_MAP[normalized] ?? "secondary";
  const label = priority.trim().replace(/\b\w/g, (ch) => ch.toUpperCase());

  return (
    <Badge variant={variant} className={className} {...props}>
      {label}
    </Badge>
  );
};
