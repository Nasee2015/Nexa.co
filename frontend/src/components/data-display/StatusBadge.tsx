import * as React from "react";
import { Badge, type BadgeProps } from "@/components/ui/badge";

export type StatusTone =
  | "active"
  | "completed"
  | "approved"
  | "paid"
  | "inactive"
  | "pending"
  | "in_progress"
  | "draft"
  | "warning"
  | "overdue"
  | "rejected"
  | "cancelled"
  | "error";

const STATUS_VARIANT_MAP: Record<string, BadgeProps["variant"]> = {
  active: "success",
  completed: "success",
  approved: "success",
  paid: "success",
  verified: "success",
  ready: "success",
  in_progress: "info",
  contacted: "info",
  scheduled: "info",
  pending: "warning",
  warning: "warning",
  draft: "secondary",
  inactive: "outline",
  overdue: "destructive",
  rejected: "destructive",
  cancelled: "destructive",
  error: "destructive",
  not_connected: "secondary",
  call_not_connected: "secondary",
  busy: "secondary",
};

export interface StatusBadgeProps extends Omit<BadgeProps, "variant"> {
  status: string;
  label?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  className,
  ...props
}) => {
  const normalizedKey = status.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const variant = STATUS_VARIANT_MAP[normalizedKey] ?? "secondary";
  const displayText =
    label ??
    status
      .trim()
      .replace(/[_-]+/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase());

  return (
    <Badge variant={variant} className={className} {...props}>
      {displayText}
    </Badge>
  );
};
