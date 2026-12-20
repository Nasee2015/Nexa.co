import * as React from "react";
import { ExternalLink, MessageCircle, RotateCcw } from "lucide-react";
import {
  Button,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  TextareaField,
} from "@/components";
import type { CrmLeadRecord } from "@/types";
import {
  buildWhatsAppFollowupMessage,
  buildWhatsAppFollowupUrl,
  formatPhoneNumber,
} from "@/utils";

export interface WhatsAppFollowupModalProps {
  lead: CrmLeadRecord | null;
  onOpenChange: (open: boolean) => void;
}

const WhatsAppComposerBody: React.FC<{
  lead: CrmLeadRecord;
  onClose: () => void;
}> = ({ lead, onClose }) => {
  const recipientName = lead.studentName?.trim() || lead.parentName?.trim() || "";
  const phoneSource = lead.whatsappNumber?.trim() || lead.primaryPhone;
  const defaultMessage = React.useMemo(
    () => buildWhatsAppFollowupMessage(recipientName),
    [recipientName],
  );
  const [message, setMessage] = React.useState(defaultMessage);

  const waUrl = React.useMemo(
    () => buildWhatsAppFollowupUrl(phoneSource, message),
    [message, phoneSource],
  );

  return (
    <Modal open onOpenChange={(next) => !next && onClose()}>
      <ModalContent className="sm:max-w-md">
        <ModalHeader>
          <ModalTitle className="flex items-center gap-2 text-base">
            <MessageCircle className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            WhatsApp Follow-up
          </ModalTitle>
          <ModalDescription>
            {recipientName || lead.leadName} · {formatPhoneNumber(phoneSource)}
          </ModalDescription>
        </ModalHeader>

        <div className="space-y-3 py-1">
          <TextareaField
            id="wa-followup-message"
            label="Follow-up Message (editable before sending)"
            rows={4}
            value={message}
            onChange={setMessage}
          />
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Pre-filled from central Waytone follow-up template</span>
            <button
              type="button"
              onClick={() => setMessage(defaultMessage)}
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          </div>
          {!waUrl ? (
            <p className="text-xs font-medium text-destructive">
              Valid mobile number unavailable for WhatsApp link.
            </p>
          ) : null}
        </div>

        <ModalFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          {waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open WhatsApp
            </a>
          ) : (
            <Button type="button" size="sm" disabled>
              Open WhatsApp
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export const WhatsAppFollowupModal: React.FC<WhatsAppFollowupModalProps> = ({
  lead,
  onOpenChange,
}) =>
  lead ? (
    <WhatsAppComposerBody
      key={lead.id}
      lead={lead}
      onClose={() => onOpenChange(false)}
    />
  ) : null;
