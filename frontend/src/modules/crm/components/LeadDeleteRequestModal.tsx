import * as React from "react";
import { ShieldAlert, Trash2 } from "lucide-react";
import {
  Button,
  ConfirmationAlert,
  ErrorMessage,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  TextareaField,
} from "@/components";
import { toast } from "@/hooks";
import { ceoPermanentlyDeleteLead, requestLeadDeletion } from "@/services";
import type { CrmLeadRecord, WaytoneAuthRole } from "@/types";
import { formatPhoneNumber, normalizeErrorMessage } from "@/utils";

export interface LeadDeleteRequestModalProps {
  lead: CrmLeadRecord | null;
  companyId: string | null;
  userRole: WaytoneAuthRole | undefined;
  onOpenChange: (open: boolean) => void;
  onCompleted: () => void;
}

const LeadDeleteModalBody: React.FC<{
  lead: CrmLeadRecord;
  companyId: string | null;
  isCeo: boolean;
  onClose: () => void;
  onCompleted: () => void;
}> = ({ lead, companyId, isCeo, onClose, onCompleted }) => {
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const displayName = lead.studentName?.trim() || lead.parentName?.trim() || lead.leadName;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!companyId) {
      setError("Database workspace is not connected.");
      return;
    }
    if (!isCeo && !reason.trim()) {
      setError("Please enter a reason so CEO can review your deletion request.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      if (isCeo) {
        await ceoPermanentlyDeleteLead({
          companyId,
          leadId: lead.id,
          reason: reason.trim() || "Permanently removed by CEO",
        });
        toast.success(`"${displayName}" permanently removed from database.`);
      } else {
        await requestLeadDeletion({
          companyId,
          leadId: lead.id,
          reason: reason.trim(),
        });
        toast.success("Delete request sent to CEO for approval.");
      }
      onCompleted();
      onClose();
    } catch (err) {
      const msg = normalizeErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal open onOpenChange={(next) => !isSubmitting && !next && onClose()}>
      <ModalContent className="sm:max-w-md">
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2 text-base">
              <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
              {isCeo ? `Permanently Delete "${displayName}"?` : `Request Delete — ${displayName}`}
            </ModalTitle>
            <ModalDescription className="text-xs">
              {formatPhoneNumber(lead.primaryPhone)} · Stage: {lead.stageName}
            </ModalDescription>
          </ModalHeader>

          {error ? <ErrorMessage message={error} /> : null}

          <ConfirmationAlert
            tone={isCeo ? "warning" : "info"}
            title={isCeo ? "Permanent Removal" : "CEO Approval Required"}
            description={
              isCeo
                ? "Approving or deleting permanently removes this lead and its follow-ups/interactions from the database while keeping an audit log."
                : "Marketing Head and Academic Counsellors submit deletion requests here. The lead stays active until the CEO approves and permanently removes it."
            }
          />

          <TextareaField
            id="lead-delete-reason"
            label={isCeo ? "Deletion Audit Note (Optional)" : "Reason for Deletion"}
            required={!isCeo}
            rows={3}
            value={reason}
            onChange={(val) => {
              setReason(val);
              if (error) setError(null);
            }}
            placeholder={
              isCeo
                ? "Optional note recorded in delete audit log..."
                : "e.g. Duplicate entry, wrong number, fake enquiry..."
            }
          />

          <ModalFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              disabled={isSubmitting}
              className="gap-1.5"
            >
              {isCeo ? (
                <>
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  {isSubmitting ? "Deleting..." : "Permanently Delete"}
                </>
              ) : (
                <span>{isSubmitting ? "Submitting..." : "Send Delete Request to CEO"}</span>
              )}
            </Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
};

export const LeadDeleteRequestModal: React.FC<LeadDeleteRequestModalProps> = ({
  lead,
  companyId,
  userRole,
  onOpenChange,
  onCompleted,
}) =>
  lead ? (
    <LeadDeleteModalBody
      key={lead.id}
      lead={lead}
      companyId={companyId}
      isCeo={userRole === "ceo"}
      onClose={() => onOpenChange(false)}
      onCompleted={onCompleted}
    />
  ) : null;
