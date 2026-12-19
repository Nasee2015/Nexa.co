import * as React from "react";
import {
  DatePickerField,
  RecordFormModal,
  SelectField,
  TextareaField,
  TextInputField,
} from "@/components";
import { toast } from "@/hooks";
import { completeWaytoneFollowup, scheduleWaytoneFollowup } from "@/services";
import type { CrmEmployeeOption, CrmFollowupItem, CrmFollowupType } from "@/types";
import { normalizeErrorMessage, validateRequired } from "@/utils";

export interface ScheduleFollowupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string | null;
  leadId: string;
  leadName: string;
  defaultAssigneeId: string | null;
  employees: readonly CrmEmployeeOption[];
  onSaved: () => void;
}

const ScheduleFollowupFormInstance: React.FC<ScheduleFollowupModalProps> = ({
  open,
  onOpenChange,
  companyId,
  leadId,
  leadName,
  defaultAssigneeId,
  employees,
  onSaved,
}) => {
  const [scheduledDate, setScheduledDate] = React.useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [scheduledTime, setScheduledTime] = React.useState("10:30 AM");
  const [followupType, setFollowupType] = React.useState<CrmFollowupType>("Call");
  const [assignedTo, setAssignedTo] = React.useState(defaultAssigneeId ?? "");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async () => {
    if (isSubmitting) return;
    const reqErr = validateRequired("Follow-up Date")(scheduledDate);
    if (reqErr) {
      setError(reqErr);
      toast.error(reqErr);
      return;
    }
    if (!companyId) {
      const msg = "Company workspace is not connected to Supabase.";
      setError(msg);
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await scheduleWaytoneFollowup({
        companyId,
        leadId,
        assignedTo: assignedTo || null,
        scheduledDate,
        scheduledTime,
        followupType,
        notes,
      });
      toast.success("Follow-up scheduled");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      const msg = normalizeErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <RecordFormModal
      open={open}
      onOpenChange={onOpenChange}
      mode="add"
      title={`Schedule Follow-up — ${leadName}`}
      submitLabel="Schedule Follow-up"
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={() => {
        void handleSubmit();
      }}
    >
      <DatePickerField
        id="followup-date-input"
        label="Follow-up Date"
        required
        value={scheduledDate}
        onChange={setScheduledDate}
      />
      <TextInputField
        id="followup-time-input"
        label="Follow-up Time"
        value={scheduledTime}
        onChange={setScheduledTime}
        placeholder="e.g., 10:30 AM"
      />
      <SelectField
        id="followup-type-input"
        label="Follow-up Type"
        value={followupType}
        onChange={(val) => setFollowupType(val as CrmFollowupType)}
        options={[
          { value: "Call", label: "Call" },
          { value: "WhatsApp", label: "WhatsApp" },
          { value: "Meeting", label: "Meeting" },
          { value: "Other", label: "Other" },
        ]}
      />
      <SelectField
        id="followup-assignee-input"
        label="Assigned Employee"
        value={assignedTo}
        onChange={setAssignedTo}
        options={employees.map((e) => ({ value: e.userId, label: e.fullName }))}
        placeholder="Select employee..."
      />
      <TextareaField
        id="followup-notes-input"
        label="Notes"
        value={notes}
        onChange={setNotes}
        placeholder="Discussion agenda or reminder notes..."
      />
    </RecordFormModal>
  );
};

export const ScheduleFollowupModal: React.FC<ScheduleFollowupModalProps> = (props) =>
  props.open ? (
    <ScheduleFollowupFormInstance key={props.leadId} {...props} />
  ) : null;

export interface CompleteFollowupModalProps {
  followup: CrmFollowupItem | null;
  companyId: string | null;
  onOpenChange: (open: boolean) => void;
  onCompleted: () => void;
}

const CompleteFollowupFormInstance: React.FC<{
  followup: CrmFollowupItem;
  companyId: string | null;
  onOpenChange: (open: boolean) => void;
  onCompleted: () => void;
}> = ({ followup, companyId, onOpenChange, onCompleted }) => {
  const [outcome, setOutcome] = React.useState("");
  const [notes, setNotes] = React.useState(followup.notes ?? "");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async () => {
    if (isSubmitting) return;
    if (!outcome.trim()) {
      const msg = "Outcome summary is required before marking follow-up completed.";
      setError(msg);
      toast.error(msg);
      return;
    }
    if (!companyId) {
      const msg = "Company workspace is not connected to Supabase.";
      setError(msg);
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await completeWaytoneFollowup(companyId, followup.id, outcome, notes);
      toast.success("Follow-up marked completed");
      onOpenChange(false);
      onCompleted();
    } catch (err) {
      const msg = normalizeErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <RecordFormModal
      open
      onOpenChange={onOpenChange}
      mode="edit"
      title={`Complete Follow-up — ${followup.leadName}`}
      submitLabel="Mark Completed"
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={() => {
        void handleSubmit();
      }}
    >
      <TextInputField
        id="followup-outcome-input"
        label="Outcome"
        required
        value={outcome}
        onChange={setOutcome}
        placeholder="e.g., Interested in weekend batch, demo requested"
      />
      <TextareaField
        id="followup-complete-notes"
        label="Follow-up Notes"
        value={notes}
        onChange={setNotes}
      />
    </RecordFormModal>
  );
};

export const CompleteFollowupModal: React.FC<CompleteFollowupModalProps> = ({
  followup,
  companyId,
  onOpenChange,
  onCompleted,
}) =>
  followup ? (
    <CompleteFollowupFormInstance
      key={followup.id}
      followup={followup}
      companyId={companyId}
      onOpenChange={onOpenChange}
      onCompleted={onCompleted}
    />
  ) : null;
