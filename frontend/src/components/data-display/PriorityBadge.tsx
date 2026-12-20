import * as React from "react";
import { Badge, type BadgeProps } from "@/components/ui/badge";

export type PriorityLevel =
  | "hot"
  | "warm"
  | "normal"
  | "cold"
  | "dead"
  | "low"
  | "medium"
  | "high"
  | "urgent";

const PRIORITY_VARIANT_MAP: Record<PriorityLevel, BadgeProps["variant"]> = {
  hot: "destructive",
  warm: "warning",
  normal: "info",
  cold: "secondary",
  dead: "outline",
  low: "secondary",
  medium: "info",
  high: "warning",
  urgent: "destructive",
};

const UPPER_LABELS = new Set(["hot", "warm", "normal", "cold", "dead"]);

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
  const label = UPPER_LABELS.has(normalized)
    ? normalized.toUpperCase()
    : priority.trim().replace(/\b\w/g, (ch) => ch.toUpperCase());

  return (
    <Badge variant={variant} className={className} {...props}>
      {label}
    </Badge>
  );
};
