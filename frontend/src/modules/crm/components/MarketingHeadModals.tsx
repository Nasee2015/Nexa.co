import * as React from "react";
import { Check, PhoneCall, Users } from "lucide-react";
import {
  Badge,
  Button,
  Checkbox,
  DatePickerField,
  ErrorMessage,
  Label,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  RecordFormModal,
  SelectField,
  StatusBadge,
  TextareaField,
  TextInputField,
} from "@/components";
import type { StaffComparisonRow } from "@/hooks";
import { assignLeadToMultipleCounsellors, createCrmWorkAssignment } from "@/services";
import type {
  CrmCallLogRecord,
  CrmFollowupItem,
  CrmLeadCounsellorRecord,
  CrmLeadRecord,
  StaffAccountRecord,
} from "@/types";
import { formatDate, formatDateTime, formatPhoneNumber, normalizeErrorMessage } from "@/utils";

/* -------------------------------------------------------------------------- */
/* 1. Multi-Counsellor Lead Assignment Modal                                  */
/* -------------------------------------------------------------------------- */
export interface MultiCounsellorAssignModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string | null;
  lead: CrmLeadRecord | null;
  existingCounsellors: readonly CrmLeadCounsellorRecord[];
  availableStaff: readonly StaffAccountRecord[];
  onSuccess: () => void;
}

const MultiCounsellorAssignFormBody: React.FC<{
  companyId: string | null;
  lead: CrmLeadRecord;
  existingCounsellors: readonly CrmLeadCounsellorRecord[];
  availableStaff: readonly StaffAccountRecord[];
  onClose: () => void;
  onSuccess: () => void;
}> = ({ companyId, lead, existingCounsellors, availableStaff, onClose, onSuccess }) => {
  const initialPrimary =
    existingCounsellors.find((c) => c.assignmentRole === "Primary")?.counsellorUserId ??
    lead.assignedTo ??
    "";
  const initialSupporting = existingCounsellors
    .filter((c) => c.assignmentRole === "Supporting" && c.counsellorUserId !== initialPrimary)
    .map((c) => c.counsellorUserId);

  const [primaryId, setPrimaryId] = React.useState(initialPrimary);
  const [supportingIds, setSupportingIds] = React.useState<string[]>(initialSupporting);
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const toggleSupporting = (userId: string) => {
    setSupportingIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || !companyId) return;
    if (!primaryId) {
      setError("Please select a Primary Counsellor.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await assignLeadToMultipleCounsellors({
        companyId,
        leadId: lead.id,
        primaryUserId: primaryId,
        supportingUserIds: supportingIds.filter((id) => id !== primaryId),
        reason: reason.trim() || "Team lead assignment updated",
      });
      onClose();
      onSuccess();
    } catch (err) {
      setError(normalizeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <RecordFormModal
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      mode="edit"
      title={`Assign Lead — ${lead.leadName}`}
      description="Assign one Primary Counsellor and optional Supporting Counsellors from your authorized sales team."
      submitLabel="Save Assignment"
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={handleSubmit}
      sizeClassName="sm:max-w-xl"
    >
      <div className="space-y-4">
        <SelectField
          label="Primary Counsellor"
          required
          value={primaryId}
          onChange={(val) => {
            setPrimaryId(val);
            setSupportingIds((prev) => prev.filter((id) => id !== val));
          }}
          placeholder="Select primary counsellor"
          options={availableStaff.map((s) => ({
            value: s.userId,
            label: `${s.fullName} (${s.roleName})`,
          }))}
        />

        <div className="space-y-2">
          <Label>Supporting Counsellors (Multi-Assign)</Label>
          {availableStaff.filter((s) => s.userId !== primaryId).length === 0 ? (
            <p className="rounded-md border border-border bg-secondary/50 p-3 text-xs text-muted-foreground">
              No additional counsellors available in your team to add as supporting staff.
            </p>
          ) : (
            <div className="grid max-h-48 gap-2 overflow-y-auto rounded-md border border-border bg-secondary/40 p-3 sm:grid-cols-2">
              {availableStaff
                .filter((s) => s.userId !== primaryId)
                .map((staff) => {
                  const checked = supportingIds.includes(staff.userId);
                  return (
                    <label
                      key={staff.userId}
                      className="flex cursor-pointer items-center gap-2 rounded-md border border-border/70 bg-card px-2.5 py-2 text-xs font-medium text-foreground hover:border-primary/40"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleSupporting(staff.userId)}
                      />
                      <span className="truncate">{staff.fullName}</span>
                    </label>
                  );
                })}
            </div>
          )}
        </div>

        <TextInputField
          label="Assignment Note / Reason"
          value={reason}
          onChange={setReason}
          placeholder="e.g. Weekend demo follow-up collaboration"
        />
      </div>
    </RecordFormModal>
  );
};

export const MultiCounsellorAssignModal: React.FC<MultiCounsellorAssignModalProps> = ({
  open,
  onOpenChange,
  companyId,
  lead,
  existingCounsellors,
  availableStaff,
  onSuccess,
}) => {
  if (!open || !lead) return null;

  return (
    <MultiCounsellorAssignFormBody
      key={lead.id}
      companyId={companyId}
      lead={lead}
      existingCounsellors={existingCounsellors}
      availableStaff={availableStaff}
      onClose={() => onOpenChange(false)}
      onSuccess={onSuccess}
    />
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Work Assignment Creation Modal                                          */
/* -------------------------------------------------------------------------- */
export interface WorkAssignmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string | null;
  leads: readonly CrmLeadRecord[];
  availableStaff: readonly StaffAccountRecord[];
  onSuccess: () => void;
}

export const WorkAssignmentModal: React.FC<WorkAssignmentModalProps> = ({
  open,
  onOpenChange,
  companyId,
  leads,
  availableStaff,
  onSuccess,
}) => {
  const [title, setTitle] = React.useState("");
  const [instructions, setInstructions] = React.useState("");
  const [priority, setPriority] = React.useState<"Low" | "Medium" | "High" | "Urgent">("Medium");
  const [dueDate, setDueDate] = React.useState("");
  const [leadId, setLeadId] = React.useState("");
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const toggleMember = (userId: string) => {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const resetAndClose = () => {
    setTitle("");
    setInstructions("");
    setPriority("Medium");
    setDueDate("");
    setLeadId("");
    setSelectedIds([]);
    setError(null);
    onOpenChange(false);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || !companyId) return;
    if (!title.trim()) {
      setError("Work assignment title is required.");
      return;
    }
    if (selectedIds.length === 0) {
      setError("Select one or more counsellors to assign this task.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await createCrmWorkAssignment({
        companyId,
        title: title.trim(),
        instructions: instructions.trim(),
        priority,
        dueDate: dueDate ? `${dueDate}T18:00:00Z` : null,
        leadId: leadId || null,
        assigneeUserIds: selectedIds,
      });
      resetAndClose();
      onSuccess();
    } catch (err) {
      setError(normalizeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <RecordFormModal
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) resetAndClose();
        else onOpenChange(true);
      }}
      mode="add"
      title="Create Work Assignment"
      description="Assign team tasks to one or multiple counsellors with priority, due date, and instructions."
      submitLabel="Create Assignment"
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={handleSubmit}
      sizeClassName="sm:max-w-xl"
    >
      <div className="space-y-4">
        {error ? <ErrorMessage message={error} /> : null}

        <TextInputField
          label="Task Title"
          required
          value={title}
          onChange={setTitle}
          placeholder="e.g. Call all pending weekend demo leads before 5 PM"
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label="Priority"
            required
            value={priority}
            onChange={(val) => setPriority(val as "Low" | "Medium" | "High" | "Urgent")}
            options={[
              { value: "Low", label: "Low" },
              { value: "Medium", label: "Medium" },
              { value: "High", label: "High" },
              { value: "Urgent", label: "Urgent" },
            ]}
          />
          <DatePickerField label="Due Date" value={dueDate} onChange={setDueDate} />
        </div>

        <SelectField
          label="Related Lead (Optional)"
          value={leadId}
          onChange={setLeadId}
          placeholder="General team task (no specific lead)"
          options={leads.slice(0, 60).map((l) => ({
            value: l.id,
            label: `${l.leadName} (${formatPhoneNumber(l.primaryPhone)})`,
          }))}
        />

        <div className="space-y-2">
          <Label>
            Assign Counsellors <span className="text-destructive">*</span>
          </Label>
          {availableStaff.length === 0 ? (
            <p className="rounded-md border border-border bg-secondary/50 p-3 text-xs text-muted-foreground">
              No counsellors found in your authorized team.
            </p>
          ) : (
            <div className="grid max-h-44 gap-2 overflow-y-auto rounded-md border border-border bg-secondary/40 p-3 sm:grid-cols-2">
              {availableStaff.map((staff) => {
                const checked = selectedIds.includes(staff.userId);
                return (
                  <label
                    key={staff.userId}
                    className="flex cursor-pointer items-center gap-2 rounded-md border border-border/70 bg-card px-2.5 py-2 text-xs font-medium text-foreground hover:border-primary/40"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleMember(staff.userId)}
                    />
                    <span className="truncate">{staff.fullName}</span>
                    {checked ? <Check className="ml-auto h-3.5 w-3.5 text-primary" /> : null}
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <TextareaField
          label="Instructions"
          rows={3}
          value={instructions}
          onChange={setInstructions}
          placeholder="Provide clear call script notes, target count, or expected deliverables..."
        />
      </div>
    </RecordFormModal>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Individual Counsellor Performance Drill-down Modal                      */
/* -------------------------------------------------------------------------- */
export interface CounsellorDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staff: StaffComparisonRow | null;
  leads: readonly CrmLeadRecord[];
  calls: readonly CrmCallLogRecord[];
  followups: readonly CrmFollowupItem[];
}

export const CounsellorDetailModal: React.FC<CounsellorDetailModalProps> = ({
  open,
  onOpenChange,
  staff,
  leads,
  calls,
  followups,
}) => {
  if (!staff) return null;

  const staffLeads = leads.filter((l) => l.assignedTo === staff.userId);
  const staffCalls = calls.filter((c) => c.employeeId === staff.userId);
  const staffFollowups = followups.filter(
    (f) => f.assignedTo === staff.userId && f.status === "Scheduled",
  );

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="sm:max-w-2xl">
        <ModalHeader>
          <ModalTitle>{staff.staffName} — Performance Detail</ModalTitle>
          <ModalDescription>{staff.email || "Individual Sales Counsellor Activity"}</ModalDescription>
        </ModalHeader>

        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-border bg-secondary/60 p-3">
              <p className="text-[11px] text-muted-foreground">Assigned Leads</p>
              <p className="text-lg font-bold text-foreground">{staff.assignedLeads}</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/60 p-3">
              <p className="text-[11px] text-muted-foreground">Connected / Calls</p>
              <p className="text-lg font-bold text-foreground">
                {staff.connectedCalls}/{staff.totalCalls}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/60 p-3">
              <p className="text-[11px] text-muted-foreground">Conversion Rate</p>
              <p className="text-lg font-bold text-primary">{staff.conversionRate}%</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/60 p-3">
              <p className="text-[11px] text-muted-foreground">Total Points</p>
              <p className="text-lg font-bold text-foreground">{staff.totalPoints}</p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <PhoneCall className="h-3.5 w-3.5 text-primary" />
                Recent Call History ({staffCalls.length})
              </h4>
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-border bg-secondary/30 p-2.5">
                {staffCalls.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No calls logged in selected period.</p>
                ) : (
                  staffCalls.slice(0, 12).map((call) => (
                    <div key={call.id} className="rounded border border-border/70 bg-card p-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={call.outcome === "Connected" ? "success" : "secondary"}>
                          {call.outcome || "Call"}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground">
                          {formatDateTime(call.interactionDate)}
                        </span>
                      </div>
                      {call.notes ? <p className="mt-1 text-muted-foreground">{call.notes}</p> : null}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Users className="h-3.5 w-3.5 text-primary" />
                Pending Follow-ups ({staffFollowups.length}) & Leads ({staffLeads.length})
              </h4>
              <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-lg border border-border bg-secondary/30 p-2.5">
                {staffFollowups.length === 0 && staffLeads.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No assigned leads or pending follow-ups.</p>
                ) : (
                  <>
                    {staffFollowups.slice(0, 6).map((f) => (
                      <div key={f.id} className="rounded border border-border/70 bg-card p-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-foreground">{f.leadName}</span>
                          <StatusBadge status={f.status} />
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {f.followupType} · {formatDate(f.followupDate)}
                        </p>
                      </div>
                    ))}
                    {staffLeads.slice(0, 6).map((l) => (
                      <div key={l.id} className="rounded border border-border/70 bg-card p-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-foreground">{l.leadName}</span>
                          <Badge variant="outline">{l.stageName}</Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {formatPhoneNumber(l.primaryPhone)}
                        </p>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        <ModalFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
