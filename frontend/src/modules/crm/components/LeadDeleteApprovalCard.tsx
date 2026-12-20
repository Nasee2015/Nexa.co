import * as React from "react";
import { CheckCircle2, History, ShieldAlert, XCircle } from "lucide-react";
import {
  ApprovalConfirmationDialog,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  StatusBadge,
  TextareaField,
} from "@/components";
import { toast } from "@/hooks";
import { approveLeadDeletionRequest, rejectLeadDeletionRequest } from "@/services";
import type { CrmLeadDeleteRequestRecord } from "@/types";
import { formatDateTime, formatPhoneNumber, normalizeErrorMessage } from "@/utils";

export interface LeadDeleteApprovalCardProps {
  companyId: string | null;
  requests: readonly CrmLeadDeleteRequestRecord[];
  onUpdated: () => void;
}

export const LeadDeleteApprovalCard: React.FC<LeadDeleteApprovalCardProps> = ({
  companyId,
  requests,
  onUpdated,
}) => {
  const [showHistory, setShowHistory] = React.useState(false);
  const [approveTarget, setApproveTarget] = React.useState<CrmLeadDeleteRequestRecord | null>(null);
  const [rejectTarget, setRejectTarget] = React.useState<CrmLeadDeleteRequestRecord | null>(null);
  const [rejectNotes, setRejectNotes] = React.useState("");
  const [isProcessing, setIsProcessing] = React.useState(false);

  const pendingRequests = React.useMemo(
    () => requests.filter((r) => r.status === "Pending"),
    [requests],
  );
  const reviewedRequests = React.useMemo(
    () => requests.filter((r) => r.status !== "Pending"),
    [requests],
  );
  const visibleRows = showHistory ? reviewedRequests : pendingRequests;

  const handleApproveConfirm = async (notes: string) => {
    if (!companyId || !approveTarget || isProcessing) return;
    setIsProcessing(true);
    try {
      await approveLeadDeletionRequest({
        companyId,
        requestId: approveTarget.id,
        reviewNotes: notes,
      });
      toast.success(`Approved: "${approveTarget.leadName}" permanently removed.`);
      setApproveTarget(null);
      onUpdated();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRejectConfirm = async () => {
    if (!companyId || !rejectTarget || isProcessing) return;
    setIsProcessing(true);
    try {
      await rejectLeadDeletionRequest({
        companyId,
        requestId: rejectTarget.id,
        reviewNotes: rejectNotes.trim(),
      });
      toast.success(`Rejected delete request for "${rejectTarget.leadName}". Lead retained.`);
      setRejectTarget(null);
      setRejectNotes("");
      onUpdated();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <>
      <Card className={pendingRequests.length > 0 ? "border-destructive/40" : undefined}>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4 text-destructive" aria-hidden="true" />
              Lead Deletion Approvals
              {pendingRequests.length > 0 ? (
                <Badge variant="destructive">{pendingRequests.length} Pending</Badge>
              ) : (
                <Badge variant="secondary">0 Pending</Badge>
              )}
            </CardTitle>
            <CardDescription className="text-xs">
              Marketing Head and Academic Counsellors can request lead removal; permanent database deletion executes only upon CEO approval.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowHistory((prev) => !prev)}
            className="gap-1.5 text-xs"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            {showHistory
              ? `Pending Queue (${pendingRequests.length})`
              : `Audit History (${reviewedRequests.length})`}
          </Button>
        </CardHeader>
        <CardContent>
          {visibleRows.length === 0 ? (
            <EmptyState
              title={showHistory ? "No Deletion History Yet" : "No Pending Lead Delete Requests"}
              description={
                showHistory
                  ? "Approved permanent deletions and rejected requests are logged here."
                  : "When Marketing Head or Academic Counsellors request to delete a lead, it appears here for your approval."
              }
            />
          ) : (
            <div className="space-y-2">
              {visibleRows.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{req.leadName}</span>
                      {req.leadPhone ? (
                        <span className="font-mono text-muted-foreground">
                          {formatPhoneNumber(req.leadPhone)}
                        </span>
                      ) : null}
                      {req.leadStage ? <Badge variant="outline">{req.leadStage}</Badge> : null}
                      <StatusBadge status={req.status} />
                    </div>
                    <p className="text-muted-foreground">
                      Requested by <strong className="text-foreground">{req.requestedByName}</strong> ({req.requesterRole}) ·{" "}
                      {formatDateTime(req.createdAt)}
                    </p>
                    <p className="text-foreground">
                      <span className="text-muted-foreground">Reason:</span> {req.reason}
                    </p>
                    {req.reviewNotes ? (
                      <p className="text-muted-foreground">
                        CEO Note: {req.reviewNotes}
                      </p>
                    ) : null}
                  </div>

                  {req.status === "Pending" ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={isProcessing}
                        onClick={() => setApproveTarget(req)}
                        className="h-8 gap-1 px-2.5 text-xs"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve &amp; Permanently Delete
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isProcessing}
                        onClick={() => {
                          setRejectNotes("");
                          setRejectTarget(req);
                        }}
                        className="h-8 gap-1 px-2.5 text-xs"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </Button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">
                      {req.reviewedAt ? formatDateTime(req.reviewedAt) : "Reviewed"}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ApprovalConfirmationDialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => !open && setApproveTarget(null)}
        title={`Approve Permanent Deletion — ${approveTarget?.leadName ?? ""}`}
        description={`Approving permanently deletes "${approveTarget?.leadName ?? "this lead"}" and its related records from Supabase. This cannot be undone.`}
        notesLabel="CEO Approval Note (Optional)"
        confirmLabel="Approve & Permanently Delete"
        isSubmitting={isProcessing}
        onApprove={(notes) => {
          void handleApproveConfirm(notes);
        }}
      />

      <Modal
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => !isProcessing && !open && setRejectTarget(null)}
      >
        <ModalContent className="sm:max-w-md">
          <ModalHeader>
            <ModalTitle className="text-base">
              Reject Delete Request — {rejectTarget?.leadName ?? ""}
            </ModalTitle>
            <ModalDescription className="text-xs">
              Rejecting keeps the lead active in CRM and notifies the requester.
            </ModalDescription>
          </ModalHeader>
          <TextareaField
            id="ceo-reject-delete-note"
            label="Rejection Reason (Optional)"
            rows={3}
            value={rejectNotes}
            onChange={setRejectNotes}
            placeholder="Explain why the lead should remain active..."
          />
          <ModalFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessing}
              onClick={() => setRejectTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isProcessing}
              onClick={() => void handleRejectConfirm()}
            >
              {isProcessing ? "Saving..." : "Confirm Reject"}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
};
