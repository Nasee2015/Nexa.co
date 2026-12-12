import * as React from "react"
import { Badge, type BadgeProps } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export type StatusTone =
  | "active"
  | "inactive"
  | "pending"
  | "on_leave"
  | "onboarding"
  | "terminated"
  | "approved"
  | "rejected"
  | "draft"

interface StatusStyleConfig {
  label: string
  variant: NonNullable<BadgeProps["variant"]>
  dotClassName: string
}

const STATUS_CONFIG: Record<StatusTone, StatusStyleConfig> = {
  active: {
    label: "Active",
    variant: "success",
    dotClassName: "bg-emerald-500",
  },
  approved: {
    label: "Approved",
    variant: "success",
    dotClassName: "bg-emerald-500",
  },
  on_leave: {
    label: "On Leave",
    variant: "warning",
    dotClassName: "bg-amber-500",
  },
  pending: {
    label: "Pending",
    variant: "warning",
    dotClassName: "bg-amber-500",
  },
  onboarding: {
    label: "Onboarding",
    variant: "info",
    dotClassName: "bg-sky-500",
  },
  inactive: {
    label: "Inactive",
    variant: "secondary",
    dotClassName: "bg-slate-400",
  },
  draft: {
    label: "Draft",
    variant: "outline",
    dotClassName: "bg-slate-400",
  },
  terminated: {
    label: "Terminated",
    variant: "destructive",
    dotClassName: "bg-red-500",
  },
  rejected: {
    label: "Rejected",
    variant: "destructive",
    dotClassName: "bg-red-500",
  },
}

export interface StatusBadgeProps extends Omit<BadgeProps, "children"> {
  status: StatusTone | string
  label?: string
  showDot?: boolean
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  variant,
  showDot = true,
  className,
  ...props
}) => {
  const normalized = status.toLowerCase().replace(/\s+/g, "_") as StatusTone
  const preset = STATUS_CONFIG[normalized]

  const resolvedVariant = variant ?? preset?.variant ?? "secondary"
  const resolvedLabel = label ?? preset?.label ?? status
  const dotColor = preset?.dotClassName ?? "bg-current"

  return (
    <Badge
      variant={resolvedVariant}
      className={cn("gap-1.5 font-medium", className)}
      {...props}
    >
      {showDot && (
        <span
          className={cn("h-1.5 w-1.5 rounded-full shrink-0", dotColor)}
          aria-hidden="true"
        />
      )}
      <span>{resolvedLabel}</span>
    </Badge>
  )
}
