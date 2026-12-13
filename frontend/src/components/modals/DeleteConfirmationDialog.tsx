import * as React from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { ConfirmationAlert } from "@/components/feedback/ConfirmationAlert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface DeleteConfirmationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  itemName: string;
  description?: string;
  isProtectedRecord?: boolean;
  protectionReason?: string;
  isDeleting?: boolean;
  onConfirmDelete: () => void;
}

/**
 * Prevents unrestricted generic deletion of protected business or financial records.
 */
export const DeleteConfirmationDialog: React.FC<DeleteConfirmationDialogProps> = ({
  open,
  onOpenChange,
  itemName,
  description,
  isProtectedRecord = false,
  protectionReason = "Financial transactions, receipts, and core operational records cannot be deleted through generic delete actions. Use a controlled reversal or archive workflow instead.",
  isDeleting = false,
  onConfirmDelete,
}) => {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isDeleting) {
          onOpenChange(nextOpen);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isProtectedRecord ? "Protected Record Restriction" : `Delete ${itemName}?`}
          </DialogTitle>
          <DialogDescription>
            {description ??
              `Confirm whether you want to remove "${itemName}". This operation may not be reversible.`}
          </DialogDescription>
        </DialogHeader>

        {isProtectedRecord ? (
          <ConfirmationAlert
            tone="warning"
            title="Deletion Blocked by Record Policy"
            description={protectionReason}
          />
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isDeleting}
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
          {isProtectedRecord ? (
            <Button type="button" variant="outline" disabled className="gap-1.5">
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              Delete Disabled
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={onConfirmDelete}
            >
              {isDeleting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Deleting...</span>
                </>
              ) : (
                "Confirm Delete"
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
