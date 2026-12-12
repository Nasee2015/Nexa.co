import * as React from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export interface DetailsFieldItem {
  label: string
  value: React.ReactNode
  fullWidth?: boolean
}

export interface DetailsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  subtitle?: string
  badge?: React.ReactNode
  avatar?: React.ReactNode
  fields?: DetailsFieldItem[]
  children?: React.ReactNode
  footerActions?: React.ReactNode
  closeLabel?: string
  className?: string
}

export const DetailsDialog: React.FC<DetailsDialogProps> = ({
  open,
  onOpenChange,
  title,
  subtitle,
  badge,
  avatar,
  fields,
  children,
  footerActions,
  closeLabel = "Close",
  className,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "sm:max-w-[620px] max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden",
          className
        )}
      >
        <DialogHeader className="border-b border-border px-6 py-4">
          <div className="flex items-start gap-3 pr-6">
            {avatar && <div className="shrink-0">{avatar}</div>}
            <div className="flex-1 min-w-0 space-y-1 text-left">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="truncate">{title}</DialogTitle>
                {badge}
              </div>
              {subtitle && (
                <DialogDescription className="truncate">
                  {subtitle}
                </DialogDescription>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {fields && fields.length > 0 && (
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {fields.map((field, idx) => (
                <div
                  key={`${field.label}-${idx}`}
                  className={cn(
                    "rounded-md border border-border/60 bg-muted/20 p-3",
                    field.fullWidth && "sm:col-span-2"
                  )}
                >
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {field.label}
                  </dt>
                  <dd className="mt-1 text-xs font-medium text-foreground break-words">
                    {field.value ?? (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {children}
        </div>

        <DialogFooter className="border-t border-border bg-muted/20 px-6 py-3.5 gap-2">
          {footerActions}
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {closeLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
