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
  follow_up: "info",
  followup: "info",
  demo_booked: "warning",
  demo_completed: "warning",
  interest: "success",
  interested: "success",
  admission: "success",
  scheduled: "info",
  not_started: "secondary",
  rescheduled: "warning",
  student_absent: "destructive",
  pending: "warning",
  warning: "warning",
  draft: "secondary",
  inactive: "outline",
  overdue: "destructive",
  rejected: "destructive",
  cancelled: "destructive",
  error: "destructive",
  lost: "destructive",
  wrong_lead: "destructive",
  wrong_data: "destructive",
  not_interested: "destructive",
  switch_off: "secondary",
  switched_off: "secondary",
  call_not_responding: "secondary",
  call_not_attending: "secondary",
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
