import * as React from "react";
import { Loader2 } from "lucide-react";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface RecordFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "add" | "edit";
  title?: string;
  description?: string;
  submitLabel?: string;
  cancelLabel?: string;
  isSubmitting?: boolean;
  errorMessage?: string | null;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  children: React.ReactNode;
  sizeClassName?: string;
}

export const RecordFormModal: React.FC<RecordFormModalProps> = ({
  open,
  onOpenChange,
  mode,
  title,
  description,
  submitLabel,
  cancelLabel = "Cancel",
  isSubmitting = false,
  errorMessage = null,
  onSubmit,
  children,
  sizeClassName = "sm:max-w-lg md:max-w-2xl",
}) => {
  const resolvedTitle = title ?? (mode === "add" ? "Add Record" : "Edit Record");
  const resolvedSubmitLabel =
    submitLabel ?? (mode === "add" ? "Create Record" : "Save Changes");

  const handleSafeSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }
    onSubmit(event);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <DialogContent className={`${sizeClassName} flex max-h-[90vh] flex-col overflow-hidden`}>
        <form onSubmit={handleSafeSubmit} noValidate className="flex min-h-0 flex-1 flex-col gap-4">
          <DialogHeader className="shrink-0">
            <DialogTitle>{resolvedTitle}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>

          {errorMessage ? <ErrorMessage message={errorMessage} className="shrink-0" /> : null}

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">{children}</div>

          <div className="shrink-0 space-y-2 border-t border-border pt-3">
            {errorMessage ? <ErrorMessage message={errorMessage} /> : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => onOpenChange(false)}
              >
                {cancelLabel}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Saving...</span>
                  </>
                ) : (
                  resolvedSubmitLabel
                )}
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
