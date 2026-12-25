import * as React from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import {
  Button,
  DatePickerField,
  ErrorMessage,
  Input,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  RecordFormModal,
  SelectField,
  TextareaField,
  TextInputField,
} from "@/components";
import { toast } from "@/hooks";
import {
  completeWaytoneFollowup,
  rescheduleLeadFollowupDate,
  scheduleWaytoneFollowup,
} from "@/services";
import type { CrmEmployeeOption, CrmFollowupItem, CrmFollowupType, CrmLeadRecord } from "@/types";
import {
  cn,
  formatDate,
  getIstDateOffsetIso,
  getTodayIstIso,
  normalizeErrorMessage,
  toIstDateIso,
  validateRequired,
} from "@/utils";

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
    () => getTodayIstIso(),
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

export interface RescheduleFollowupCalendarModalProps {
  lead: CrmLeadRecord | null;
  currentFollowupDate?: string | null;
  companyId: string | null;
  defaultAssigneeId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

const WEEKDAY_HEADERS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function parseIsoYearMonth(iso: string): { year: number; monthIdx: number } {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return {
      year: Number(iso.slice(0, 4)),
      monthIdx: Number(iso.slice(5, 7)) - 1,
    };
  }
  const today = getTodayIstIso();
  return {
    year: Number(today.slice(0, 4)),
    monthIdx: Number(today.slice(5, 7)) - 1,
  };
}

const RescheduleCalendarFormInstance: React.FC<{
  lead: CrmLeadRecord;
  currentFollowupDate?: string | null;
  companyId: string | null;
  defaultAssigneeId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({
  lead,
  currentFollowupDate,
  companyId,
  defaultAssigneeId,
  onOpenChange,
  onSaved,
}) => {
  const todayIso = getTodayIstIso();
  const initialDate = toIstDateIso(currentFollowupDate ?? lead.nextFollowupDate) || todayIso;
  const [selectedDate, setSelectedDate] = React.useState(
    initialDate < todayIso ? todayIso : initialDate,
  );
  const [viewMonth, setViewMonth] = React.useState(() =>
    parseIsoYearMonth(initialDate < todayIso ? todayIso : initialDate),
  );
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const displayName = lead.studentName?.trim() || lead.parentName?.trim() || lead.leadName;

  const calendarCells = React.useMemo(() => {
    const firstDayOfWeek = new Date(Date.UTC(viewMonth.year, viewMonth.monthIdx, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewMonth.year, viewMonth.monthIdx + 1, 0)).getUTCDate();
    const cells: Array<{ day: number | null; iso: string }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push({ day: null, iso: "" });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(viewMonth.monthIdx + 1).padStart(2, "0");
      const dStr = String(d).padStart(2, "0");
      cells.push({ day: d, iso: `${viewMonth.year}-${mStr}-${dStr}` });
    }
    return cells;
  }, [viewMonth.monthIdx, viewMonth.year]);

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => {
      let nextMonth = prev.monthIdx + delta;
      let nextYear = prev.year;
      if (nextMonth < 0) {
        nextMonth = 11;
        nextYear -= 1;
      } else if (nextMonth > 11) {
        nextMonth = 0;
        nextYear += 1;
      }
      return { year: nextYear, monthIdx: nextMonth };
    });
  };

  const applyDateSelection = (iso: string) => {
    setSelectedDate(iso);
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      setViewMonth(parseIsoYearMonth(iso));
    }
    if (error) setError(null);
  };

  const handleSave = async () => {
    if (isSubmitting) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(selectedDate)) {
      setError("Please select a valid follow-up date.");
      return;
    }
    if (!companyId) {
      setError("Company workspace is not connected to Supabase.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await rescheduleLeadFollowupDate({
        companyId,
        leadId: lead.id,
        scheduledDate: selectedDate,
        assignedTo: lead.assignedTo || defaultAssigneeId,
        notes: note,
      });
      toast.success(`Follow-up rescheduled to ${formatDate(selectedDate)}`);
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
    <Modal open onOpenChange={onOpenChange}>
      <ModalContent className="sm:max-w-sm">
        <ModalHeader>
          <ModalTitle className="flex items-center gap-1.5 text-base">
            <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
            Reschedule Follow-up Date
          </ModalTitle>
          <ModalDescription className="text-xs">
            {displayName}
            {initialDate ? ` · Current: ${formatDate(initialDate)}` : ""}
          </ModalDescription>
        </ModalHeader>

        <div className="space-y-3 py-1">
          {error ? <ErrorMessage message={error} /> : null}

          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "Today", offset: 0 },
              { label: "Tomorrow", offset: 1 },
              { label: "+3 Days", offset: 3 },
              { label: "+1 Week", offset: 7 },
            ].map((item) => {
              const iso = getIstDateOffsetIso(item.offset);
              const active = selectedDate === iso;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => applyDateSelection(iso)}
                  className={cn(
                    "rounded-md border px-2 py-1 text-xs font-medium transition-colors",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-secondary/50 text-foreground hover:bg-secondary",
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="rounded-lg border border-border bg-card p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="text-xs font-bold text-foreground">
                {MONTH_NAMES[viewMonth.monthIdx]} {viewMonth.year}
              </span>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEKDAY_HEADERS.map((wd) => (
                <span key={wd} className="py-1 text-[10px] font-semibold text-muted-foreground">
                  {wd}
                </span>
              ))}
              {calendarCells.map((cell, idx) =>
                cell.day === null ? (
                  <span key={`empty-${idx}`} />
                ) : (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => applyDateSelection(cell.iso)}
                    className={cn(
                      "flex h-8 w-full items-center justify-center rounded-md text-xs font-medium tabular-nums transition-colors",
                      selectedDate === cell.iso
                        ? "bg-primary font-bold text-primary-foreground shadow-2xs"
                        : cell.iso === todayIso
                          ? "border border-primary/50 bg-blue-50 font-semibold text-primary hover:bg-blue-100"
                          : cell.iso < todayIso
                            ? "text-muted-foreground/60 hover:bg-secondary"
                            : "text-foreground hover:bg-secondary",
                    )}
                  >
                    {cell.day}
                  </button>
                ),
              )}
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              type="date"
              aria-label="Exact follow-up date"
              value={selectedDate}
              onChange={(e) => applyDateSelection(e.target.value)}
              className="h-8 text-xs"
            />
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional note (optional)..."
              className="h-8 text-xs"
            />
          </div>
        </div>

        <ModalFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" size="sm" disabled={isSubmitting} onClick={() => void handleSave()}>
            {isSubmitting ? "Saving..." : `Save (${formatDate(selectedDate)})`}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export const RescheduleFollowupCalendarModal: React.FC<RescheduleFollowupCalendarModalProps> = (
  props,
) =>
  props.lead ? (
    <RescheduleCalendarFormInstance
      key={`${props.lead.id}-${props.currentFollowupDate ?? props.lead.nextFollowupDate ?? ""}`}
      {...props}
      lead={props.lead}
    />
  ) : null;
