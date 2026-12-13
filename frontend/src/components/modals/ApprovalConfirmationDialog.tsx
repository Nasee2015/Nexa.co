import * as React from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export interface ApprovalConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  requireNotes?: boolean;
  notesLabel?: string;
  confirmLabel?: string;
  isSubmitting?: boolean;
  onApprove: (notes: string) => void;
}

export const ApprovalConfirmationDialog: React.FC<ApprovalConfirmationDialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  requireNotes = false,
  notesLabel = "Approval Note",
  confirmLabel = "Approve",
  isSubmitting = false,
  onApprove,
}) => {
  const [notes, setNotes] = React.useState("");
  const [validationError, setValidationError] = React.useState<string | null>(null);

  const handleConfirm = () => {
    if (isSubmitting) {
      return;
    }
    if (requireNotes && !notes.trim()) {
      setValidationError(`${notesLabel} is required before approval.`);
      return;
    }
    setValidationError(null);
    onApprove(notes.trim());
    setNotes("");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) {
          onOpenChange(nextOpen);
          if (!nextOpen) {
            setValidationError(null);
          }
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="approval-notes-input">
            {notesLabel}
            {requireNotes ? <span className="ml-1 text-destructive">*</span> : null}
          </Label>
          <Textarea
            id="approval-notes-input"
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              if (validationError) {
                setValidationError(null);
              }
            }}
            placeholder="Optional review note..."
            rows={3}
            error={Boolean(validationError)}
          />
          {validationError ? (
            <p className="text-xs text-destructive">{validationError}</p>
          ) : null}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" disabled={isSubmitting} onClick={handleConfirm}>
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Approving...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>{confirmLabel}</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
