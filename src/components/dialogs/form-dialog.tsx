import * as React from "react"
import { Loader2 } from "lucide-react"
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

const DIALOG_SIZES = {
  sm: "sm:max-w-[425px]",
  md: "sm:max-w-[540px]",
  lg: "sm:max-w-[680px]",
  xl: "sm:max-w-[820px]",
} as const

export interface FormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  submitLabel?: string
  cancelLabel?: string
  isSubmitting?: boolean
  size?: keyof typeof DIALOG_SIZES
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void
  children: React.ReactNode
  footerExtra?: React.ReactNode
}

export const FormDialog: React.FC<FormDialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  submitLabel = "Save",
  cancelLabel = "Cancel",
  isSubmitting = false,
  size = "lg",
  onSubmit,
  children,
  footerExtra,
}) => {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden",
          DIALOG_SIZES[size]
        )}
      >
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <form
          onSubmit={onSubmit}
          noValidate
          className="flex flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {children}
          </div>

          <DialogFooter className="border-t border-border bg-muted/20 px-6 py-3.5 sm:items-center sm:justify-between">
            <div className="text-xs text-muted-foreground">{footerExtra}</div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                {cancelLabel}
              </Button>
              <Button type="submit" disabled={isSubmitting} className="gap-1.5">
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitLabel}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
