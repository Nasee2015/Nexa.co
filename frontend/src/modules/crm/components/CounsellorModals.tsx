import * as React from "react";
import { AlertCircle, CheckCircle2, Layers, Sparkles } from "lucide-react";
import {
  Button,
  Checkbox,
  DatePickerField,
  ErrorMessage,
  FormSection,
  Label,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  NumberInputField,
  PhoneInputField,
  PriorityBadge,
  RecordFormModal,
  SelectField,
  TextareaField,
  TextInputField,
} from "@/components";
import { toast } from "@/hooks";
import {
  confirmCounsellorAdmission,
  createWaytoneLead,
  grabNextUnassignedLeads,
  resolveSourceSelectionToId,
  scheduleCounsellorDemoBooking,
  submitCounsellorCallReport,
} from "@/services";
import { CUSTOM_SOURCE_VALUE, LeadSourceSelectField } from "./LeadSourceSelectField";
import type {
  CrmAdmissionPaymentMode,
  CrmAvailableUnassignedLead,
  CrmLeadPriority,
  CrmLeadRecord,
  CrmLeadSource,
  CrmPackageOption,
  CrmPipelineStage,
  StaffAccountRecord,
} from "@/types";
import {
  formatCurrencyINR,
  formatDateTime,
  formatPhoneNumber,
  normalizeErrorMessage,
  validateAndNormalizeIndianMobile,
  validateRequired,
} from "@/utils";

/* -------------------------------------------------------------------------- */
/* 1. Grab Next 10 Unassigned Leads Preview & Confirm Modal                   */
/* -------------------------------------------------------------------------- */
export interface GrabNext10ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string | null;
  availableLeads: readonly CrmAvailableUnassignedLead[];
  onGrabbed: () => void;
}

export const GrabNext10Modal: React.FC<GrabNext10ModalProps> = ({
  open,
  onOpenChange,
  companyId,
  availableLeads,
  onGrabbed,
}) => {
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const previewBatch = availableLeads.slice(0, 10);

  const handleConfirm = async () => {
    if (isSubmitting || !companyId) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const assigned = await grabNextUnassignedLeads(companyId, 10);
      toast.success(
        assigned.length > 0
          ? `Successfully grabbed ${assigned.length} unassigned lead(s) in FIFO order.`
          : "No eligible unassigned leads remain in queue.",
      );
      onOpenChange(false);
      onGrabbed();
    } catch (err) {
      const msg = normalizeErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="sm:max-w-2xl">
        <ModalHeader>
          <ModalTitle className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            Grab Next 10 Unassigned Leads (FIFO)
          </ModalTitle>
          <ModalDescription>
            Oldest unassigned eligible leads are locked atomically so two counsellors can never grab the same lead.
          </ModalDescription>
        </ModalHeader>

        <div className="space-y-3 py-2">
          {error ? <ErrorMessage message={error} /> : null}

          {previewBatch.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/50 p-4 text-sm text-muted-foreground">
              <AlertCircle className="h-4 w-4 text-primary" />
              <span>No unassigned leads are currently available to grab.</span>
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto rounded-lg border border-border bg-secondary/30 p-3">
              {previewBatch.map((lead, idx) => (
                <div
                  key={lead.leadId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/80 bg-card px-3 py-2 text-xs"
                >
                  <div>
                    <span className="mr-2 font-semibold text-primary">#{idx + 1}</span>
                    <span className="font-medium text-foreground">{lead.parentName || lead.leadName}</span>
                    <span className="ml-2 text-muted-foreground">({lead.studentName})</span>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {formatPhoneNumber(lead.phone)} · {lead.courseInterested || "General"} ·{" "}
                      {lead.sourceName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <PriorityBadge priority={lead.priority} />
                    <span className="text-[11px] text-muted-foreground">
                      {formatDateTime(lead.createdAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <ModalFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isSubmitting || previewBatch.length === 0}
            onClick={() => void handleConfirm()}
          >
            {isSubmitting
              ? "Assigning..."
              : `Confirm & Grab ${previewBatch.length} Lead${previewBatch.length === 1 ? "" : "s"}`}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Add New Lead Modal (Exact 7 Fields -> Assigned to Logged-in Counsellor) */
/* -------------------------------------------------------------------------- */
export interface CounsellorAddLeadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string | null;
  counsellorUserId: string | null;
  sources: readonly CrmLeadSource[];
  stages: readonly CrmPipelineStage[];
  courses: readonly string[];
  onSaved: () => void;
}

export const CounsellorAddLeadModal: React.FC<CounsellorAddLeadModalProps> = ({
  open,
  onOpenChange,
  companyId,
  counsellorUserId,
  sources,
  stages,
  courses,
  onSaved,
}) => {
  const [parentName, setParentName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [studentName, setStudentName] = React.useState("");
  const [studentClass, setStudentClass] = React.useState("");
  const [courseInterested, setCourseInterested] = React.useState("");
  const [sourceId, setSourceId] = React.useState("");
  const [customSourceName, setCustomSourceName] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const newStage = stages.find((s) => s.name.toLowerCase() === "new enquiry") ?? stages[0];

  const resetAndClose = () => {
    setParentName("");
    setPhone("");
    setStudentName("");
    setStudentClass("");
    setCourseInterested("");
    setSourceId("");
    setCustomSourceName("");
    setNotes("");
    setError(null);
    onOpenChange(false);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    if (!companyId) {
      const msg = "Database CRM workspace is not connected.";
      setError(msg);
      toast.error(msg);
      return;
    }

    const phoneRes = validateAndNormalizeIndianMobile(phone);
    if (!phoneRes.isValid) {
      const msg = phoneRes.error ?? "Valid phone number is required.";
      setError(msg);
      toast.error(msg);
      return;
    }
    if (sourceId === CUSTOM_SOURCE_VALUE && !customSourceName.trim()) {
      const msg = "Please enter the custom lead source name.";
      setError(msg);
      toast.error(msg);
      return;
    }
    if (!newStage) {
      const msg = "CRM pipeline stage configuration missing.";
      setError(msg);
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const resolvedSourceId = sourceId
        ? await resolveSourceSelectionToId(companyId, sourceId, customSourceName)
        : "";

      await createWaytoneLead(
        companyId,
        {
          parentName: parentName.trim() || phoneRes.normalized,
          primaryPhone: phoneRes.normalized,
          whatsappNumber: phoneRes.normalized,
          email: "",
          address: "",
          place: "",
          studentName: studentName.trim() || parentName.trim() || "Enquiry",
          gradeClass: studentClass.trim(),
          age: "",
          gender: "",
          courseInterested: courseInterested.trim(),
          sourceId: resolvedSourceId,
          enquiryDate: new Date().toISOString().slice(0, 10),
          assignedTo: counsellorUserId ?? "",
          priority: "NORMAL",
          stageId: newStage.id,
          nextFollowupDate: "",
          nextFollowupTime: "",
          notes: notes.trim(),
        },
      );
      toast.success("New lead created and assigned to you (New Enquiry).");
      resetAndClose();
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
      onOpenChange={(next) => {
        if (!next) resetAndClose();
        else onOpenChange(true);
      }}
      mode="add"
      title="Add New Lead"
      description="Automatically assigns to your account with status set to New Enquiry."
      submitLabel="Create Lead"
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={handleSubmit}
      sizeClassName="sm:max-w-xl"
    >
      <FormSection title="Lead Details" columns={2}>
        <TextInputField
          label="Parent Name"
          value={parentName}
          onChange={setParentName}
          placeholder="Parent or guardian name"
        />
        <PhoneInputField
          label="Phone Number"
          required
          value={phone}
          onChange={setPhone}
          placeholder="10-digit mobile number"
        />
        <TextInputField
          label="Student Name"
          value={studentName}
          onChange={setStudentName}
          placeholder="Student full name"
        />
        <TextInputField
          label="Student Class"
          value={studentClass}
          onChange={setStudentClass}
          placeholder="e.g. Grade 8 / Plus Two"
        />
        <TextInputField
          label="Interested Course"
          value={courseInterested}
          onChange={setCourseInterested}
          placeholder={courses[0] || "Course or skill track"}
        />
        <LeadSourceSelectField
          id="counsellor-add-lead-source"
          label="Lead Source"
          value={sourceId}
          customSourceName={customSourceName}
          sources={sources}
          onSourceChange={setSourceId}
          onCustomSourceNameChange={setCustomSourceName}
          placeholder="Select source..."
        />
      </FormSection>
      <TextareaField
        label="Notes"
        rows={3}
        value={notes}
        onChange={setNotes}
        placeholder="Initial enquiry notes..."
      />
    </RecordFormModal>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Structured Call Report Modal                                            */
/* -------------------------------------------------------------------------- */
export interface CounsellorCallReportModalProps {
  lead: CrmLeadRecord | null;
  companyId: string | null;
  counsellorName: string;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

const CallReportFormBody: React.FC<{
  lead: CrmLeadRecord;
  companyId: string | null;
  counsellorName: string;
  onClose: () => void;
  onSaved: () => void;
}> = ({ lead, companyId, counsellorName, onClose, onSaved }) => {
  const [callResult, setCallResult] = React.useState("Connected");
  const [parentResponse, setParentResponse] = React.useState("");
  const [studentRequirement, setStudentRequirement] = React.useState("");
  const [courseDiscussed, setCourseDiscussed] = React.useState(lead.courseInterested);
  const [notes, setNotes] = React.useState("");
  const [followupRequired, setFollowupRequired] = React.useState(true);
  const [nextFollowupDate, setNextFollowupDate] = React.useState(
    () => lead.nextFollowupDate || new Date().toISOString().slice(0, 10),
  );
  const [nextFollowupTime, setNextFollowupTime] = React.useState(lead.nextFollowupTime || "11:00");
  const [loggedAtLabel] = React.useState(() => formatDateTime(new Date().toISOString()));
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || !companyId) return;

    if (!callResult) {
      setError("Call Result is required.");
      return;
    }
    if (followupRequired && !nextFollowupDate) {
      setError("Please select Next Follow-up Date.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await submitCounsellorCallReport({
        companyId,
        leadId: lead.id,
        callResult,
        parentResponse: parentResponse.trim(),
        studentRequirement: studentRequirement.trim(),
        courseDiscussed: courseDiscussed.trim(),
        notes: notes.trim(),
        followupRequired,
        nextFollowupDate: followupRequired ? nextFollowupDate : null,
        nextFollowupTime: followupRequired ? nextFollowupTime : "",
      });
      toast.success(
        callResult === "Connected"
          ? "Call report saved (+1 Connected Call point credited)."
          : "Call report & follow-up saved.",
      );
      onClose();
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
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      mode="add"
      title={`Call Report — ${lead.studentName || lead.leadName}`}
      description={`Phone: ${formatPhoneNumber(lead.primaryPhone)}`}
      submitLabel="Submit Call Report"
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={handleSubmit}
      sizeClassName="sm:max-w-2xl"
    >
      <FormSection title="Automatic Call Metadata" columns={3}>
        <TextInputField label="Lead ID" disabled value={lead.id.slice(0, 8)} onChange={() => {}} />
        <TextInputField label="Counsellor Name" disabled value={counsellorName} onChange={() => {}} />
        <TextInputField label="Call Date & Time" disabled value={loggedAtLabel} onChange={() => {}} />
      </FormSection>

      <FormSection title="Call Evaluation" columns={2}>
        <SelectField
          label="Call Result"
          required
          value={callResult}
          onChange={setCallResult}
          options={[
            { value: "Connected", label: "Connected (+1 Point)" },
            { value: "Not Connected", label: "Not Connected" },
            { value: "Busy", label: "Busy" },
            { value: "Switched Off", label: "Switched Off" },
            { value: "No Answer", label: "No Answer" },
            { value: "Call Back Requested", label: "Call Back Requested" },
            { value: "Interested", label: "Interested" },
            { value: "Not Interested", label: "Not Interested" },
          ]}
        />
        <TextInputField
          label="Interested Course"
          value={courseDiscussed}
          onChange={setCourseDiscussed}
          placeholder="Course discussed on call"
        />
        <TextInputField
          label="Parent Response"
          value={parentResponse}
          onChange={setParentResponse}
          placeholder="e.g. Requested evening batch details"
        />
        <TextInputField
          label="Student Requirement"
          value={studentRequirement}
          onChange={setStudentRequirement}
          placeholder="Student learning goal or level"
        />
      </FormSection>

      <TextareaField
        label="Call Notes"
        rows={3}
        value={notes}
        onChange={setNotes}
        placeholder="Detailed call summary..."
      />

      <div className="space-y-3 rounded-lg border border-border bg-secondary/40 p-3">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-foreground">
          <Checkbox
            checked={followupRequired}
            onCheckedChange={(checked) => setFollowupRequired(Boolean(checked))}
          />
          <span>Follow-up Required</span>
        </label>
        {followupRequired ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <DatePickerField
              label="Next Follow-up Date"
              required
              value={nextFollowupDate}
              onChange={setNextFollowupDate}
            />
            <TextInputField
              label="Next Follow-up Time"
              value={nextFollowupTime}
              onChange={setNextFollowupTime}
              placeholder="e.g. 16:30 or 4:30 PM"
            />
          </div>
        ) : null}
      </div>
    </RecordFormModal>
  );
};

export const CounsellorCallReportModal: React.FC<CounsellorCallReportModalProps> = ({
  lead,
  companyId,
  counsellorName,
  onOpenChange,
  onSaved,
}) =>
  lead ? (
    <CallReportFormBody
      key={lead.id}
      lead={lead}
      companyId={companyId}
      counsellorName={counsellorName}
      onClose={() => onOpenChange(false)}
      onSaved={onSaved}
    />
  ) : null;

/* -------------------------------------------------------------------------- */
/* 4. Demo Scheduling Modal (Triggered when selecting "To Demo")              */
/* -------------------------------------------------------------------------- */
export interface ScheduleDemoModalProps {
  lead: CrmLeadRecord | null;
  companyId: string | null;
  mentors: readonly StaffAccountRecord[];
  onOpenChange: (open: boolean) => void;
  onScheduled: () => void;
}

const ScheduleDemoFormBody: React.FC<{
  lead: CrmLeadRecord;
  companyId: string | null;
  mentors: readonly StaffAccountRecord[];
  onClose: () => void;
  onScheduled: () => void;
}> = ({ lead, companyId, mentors, onClose, onScheduled }) => {
  const [studentName, setStudentName] = React.useState(lead.studentName || lead.leadName);
  const [parentName, setParentName] = React.useState(lead.parentName);
  const [demoDate, setDemoDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [demoTime, setDemoTime] = React.useState("10:30 AM");
  const [preferredSlot, setPreferredSlot] = React.useState("Morning (9 AM - 12 PM)");
  const [mentorId, setMentorId] = React.useState(mentors[0]?.userId ?? "");
  const [priority, setPriority] = React.useState<CrmLeadPriority>(
    (["HOT", "WARM", "NORMAL", "COLD"].includes(lead.priority.toUpperCase())
      ? lead.priority.toUpperCase()
      : "WARM") as CrmLeadPriority,
  );
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || !companyId) return;

    const reqErr =
      validateRequired("Student Name")(studentName) ||
      validateRequired("Parent Name")(parentName) ||
      validateRequired("Preferred Demo Date")(demoDate) ||
      validateRequired("Suitable Demo Time")(demoTime) ||
      validateRequired("Demo Mentor")(mentorId);

    if (reqErr) {
      setError(reqErr);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await scheduleCounsellorDemoBooking({
        companyId,
        leadId: lead.id,
        studentName: studentName.trim(),
        parentName: parentName.trim(),
        scheduledDate: demoDate,
        scheduledTime: demoTime.trim(),
        preferredTimeSlot: preferredSlot,
        mentorId,
        priority,
        notes: notes.trim(),
      });
      toast.success("Demo booked, mentor assigned, and status moved to Demo Scheduled.");
      onClose();
      onScheduled();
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
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      mode="edit"
      title={`Schedule Demo — ${lead.studentName || lead.leadName}`}
      description="Select suitable time slot and an available Demo Mentor. Status becomes Demo Scheduled."
      submitLabel="Confirm Demo Booking"
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={handleSubmit}
      sizeClassName="sm:max-w-xl"
    >
      <FormSection title="Demo Booking Details" columns={2}>
        <TextInputField label="Student Name" required value={studentName} onChange={setStudentName} />
        <TextInputField label="Parent Name" required value={parentName} onChange={setParentName} />
        <DatePickerField label="Preferred Demo Date" required value={demoDate} onChange={setDemoDate} />
        <TextInputField
          label="Suitable Demo Time"
          required
          value={demoTime}
          onChange={setDemoTime}
          placeholder="e.g. 04:30 PM"
        />
        <SelectField
          label="Preferred Time Slot"
          required
          value={preferredSlot}
          onChange={setPreferredSlot}
          options={[
            { value: "Morning (9 AM - 12 PM)", label: "Morning (9 AM - 12 PM)" },
            { value: "Afternoon (12 PM - 4 PM)", label: "Afternoon (12 PM - 4 PM)" },
            { value: "Evening (4 PM - 7 PM)", label: "Evening (4 PM - 7 PM)" },
            { value: "Weekend Slot", label: "Weekend Slot" },
          ]}
        />
        <SelectField
          label="Demo Mentor"
          required
          value={mentorId}
          onChange={setMentorId}
          placeholder="Choose Demo Mentor"
          options={mentors.map((m) => ({ value: m.userId, label: m.fullName }))}
        />
        <SelectField
          label="Priority"
          required
          value={priority}
          onChange={(val) => setPriority(val as CrmLeadPriority)}
          options={[
            { value: "HOT", label: "HOT" },
            { value: "WARM", label: "WARM" },
            { value: "NORMAL", label: "NORMAL" },
            { value: "COLD", label: "COLD" },
          ]}
        />
      </FormSection>
      <TextareaField
        label="Notes for Demo Mentor"
        rows={2}
        value={notes}
        onChange={setNotes}
        placeholder="Student background or topics to cover in demo..."
      />
    </RecordFormModal>
  );
};

export const ScheduleDemoModal: React.FC<ScheduleDemoModalProps> = ({
  lead,
  companyId,
  mentors,
  onOpenChange,
  onScheduled,
}) =>
  lead ? (
    <ScheduleDemoFormBody
      key={lead.id}
      lead={lead}
      companyId={companyId}
      mentors={mentors}
      onClose={() => onOpenChange(false)}
      onScheduled={onScheduled}
    />
  ) : null;

/* -------------------------------------------------------------------------- */
/* 5. Admission Won Confirmation Modal (Package + Paid + Live Balance)        */
/* -------------------------------------------------------------------------- */
export interface ConfirmAdmissionModalProps {
  lead: CrmLeadRecord | null;
  companyId: string | null;
  packages: readonly CrmPackageOption[];
  onOpenChange: (open: boolean) => void;
  onConfirmed: () => void;
}

const ConfirmAdmissionFormBody: React.FC<{
  lead: CrmLeadRecord;
  companyId: string | null;
  packages: readonly CrmPackageOption[];
  onClose: () => void;
  onConfirmed: () => void;
}> = ({ lead, companyId, packages, onClose, onConfirmed }) => {
  const firstPkg = packages[0];
  const [studentName, setStudentName] = React.useState(lead.studentName || lead.leadName);
  const [parentName, setParentName] = React.useState(lead.parentName);
  const [selectedPkgId, setSelectedPkgId] = React.useState(firstPkg ? firstPkg.id : "custom");
  const [customPackageName, setCustomPackageName] = React.useState(firstPkg ? firstPkg.name : "");
  const [packageAmount, setPackageAmount] = React.useState(
    firstPkg ? String(firstPkg.defaultAmount) : "0",
  );
  const [paidAmount, setPaidAmount] = React.useState("0");
  const [paymentDate, setPaymentDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [paymentMode, setPaymentMode] = React.useState<CrmAdmissionPaymentMode>("UPI");
  const [txRef, setTxRef] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [costAmount, setCostAmount] = React.useState("");
  const [costCategory, setCostCategory] = React.useState("");
  const [costDescription, setCostDescription] = React.useState("");
  const [costRecordedDate, setCostRecordedDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const numericPkgAmount = Number(packageAmount) || 0;
  const numericPaidAmount = Number(paidAmount) || 0;
  const balanceAmount = Math.max(0, numericPkgAmount - numericPaidAmount);

  const handlePackageSelect = (val: string) => {
    setSelectedPkgId(val);
    if (val === "custom") {
      setCustomPackageName("");
      return;
    }
    const found = packages.find((p) => p.id === val);
    if (found) {
      setCustomPackageName(found.name);
      setPackageAmount(String(found.defaultAmount));
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || !companyId) return;

    const reqErr =
      validateRequired("Student Name")(studentName) ||
      validateRequired("Parent Name")(parentName) ||
      validateRequired("Selected Package")(customPackageName) ||
      validateRequired("Payment Date")(paymentDate);

    if (reqErr) {
      setError(reqErr);
      return;
    }
    if (numericPkgAmount <= 0) {
      setError("Package Amount must be greater than 0.");
      return;
    }
    if (numericPaidAmount < 0 || numericPaidAmount > numericPkgAmount) {
      setError("Paid Amount must be between 0 and Package Amount.");
      return;
    }

    let parsedCost: number | null = null;
    if (costAmount.trim() !== "") {
      parsedCost = Number(costAmount);
      if (!Number.isFinite(parsedCost) || parsedCost < 0) {
        setError("Lead Cost (₹) must be 0 or higher when entered.");
        return;
      }
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await confirmCounsellorAdmission({
        companyId,
        leadId: lead.id,
        studentName: studentName.trim(),
        parentName: parentName.trim(),
        packageId: selectedPkgId !== "custom" ? selectedPkgId : null,
        packageName: customPackageName.trim(),
        packageAmount: numericPkgAmount,
        paidAmount: numericPaidAmount,
        paymentDate,
        paymentMode,
        transactionReference: txRef.trim(),
        admissionNotes: notes.trim(),
        costAmount: parsedCost,
        costCategory: parsedCost !== null ? costCategory.trim() : "",
        costDescription: parsedCost !== null ? costDescription.trim() : "",
        costRecordedDate: parsedCost !== null ? costRecordedDate : "",
      });
      toast.success(
        "Admission confirmed! Counsellor (+5) and Demo Mentor (+10, if demo completed) points processed.",
      );
      onClose();
      onConfirmed();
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
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      mode="add"
      title={`Confirm Admission Won — ${lead.studentName || lead.leadName}`}
      description="Records package fee, actual amount paid separately, balance due, and awards conversion points transactionally."
      submitLabel="Confirm Admission"
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={handleSubmit}
      sizeClassName="sm:max-w-2xl"
    >
      <FormSection title="Student & Package Selection" columns={2}>
        <TextInputField label="Student Name" required value={studentName} onChange={setStudentName} />
        <TextInputField label="Parent Name" required value={parentName} onChange={setParentName} />
        <SelectField
          label="Select Package"
          required
          value={selectedPkgId}
          onChange={handlePackageSelect}
          options={[
            ...packages.map((p) => ({
              value: p.id,
              label: `${p.name} (${formatCurrencyINR(p.defaultAmount)})`,
            })),
            { value: "custom", label: "Custom / Manual Package" },
          ]}
        />
        <TextInputField
          label="Package Name"
          required
          value={customPackageName}
          onChange={setCustomPackageName}
          disabled={selectedPkgId !== "custom" && packages.length > 0}
          placeholder="Enter package name"
        />
      </FormSection>

      <FormSection title="Payment Details" columns={2}>
        <NumberInputField
          label="Package Amount (₹)"
          required
          min={0}
          value={packageAmount}
          onChange={setPackageAmount}
        />
        <NumberInputField
          label="Paid Amount (₹)"
          required
          min={0}
          max={numericPkgAmount}
          value={paidAmount}
          onChange={setPaidAmount}
        />
        <DatePickerField
          label="Payment Date"
          required
          value={paymentDate}
          onChange={setPaymentDate}
        />
        <SelectField
          label="Payment Mode"
          required
          value={paymentMode}
          onChange={(val) => setPaymentMode(val as CrmAdmissionPaymentMode)}
          options={[
            { value: "UPI", label: "UPI" },
            { value: "Cash", label: "Cash" },
            { value: "Bank Transfer", label: "Bank Transfer" },
            { value: "Other", label: "Other" },
          ]}
        />
        <TextInputField
          label="Transaction Reference (Optional)"
          value={txRef}
          onChange={setTxRef}
          placeholder="UTR / Receipt / Reference No."
        />
        <div className="rounded-lg border border-primary/30 bg-secondary/70 p-3">
          <Label className="text-xs text-muted-foreground">Calculated Balance Amount</Label>
          <p className="mt-1 flex items-center gap-1.5 text-lg font-bold text-primary">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {formatCurrencyINR(balanceAmount)}
          </p>
        </div>
      </FormSection>

      <TextareaField
        label="Admission Notes"
        rows={2}
        value={notes}
        onChange={setNotes}
        placeholder="Batch preference, installment agreement, or onboarding remarks..."
      />

      <FormSection
        title="Lead Acquisition Cost (Optional — Recorded on Admission Won)"
        description="Leave blank if acquisition cost is unknown; missing cost displays as Not Recorded instead of ₹0."
        columns={2}
      >
        <NumberInputField
          label="Lead Cost (₹)"
          min={0}
          value={costAmount}
          onChange={setCostAmount}
          placeholder="Optional (leave empty if unknown)"
        />
        <SelectField
          label="Cost Category (Optional)"
          value={costCategory}
          onChange={setCostCategory}
          placeholder="Select category..."
          options={[
            { value: "Ad Spend", label: "Ad Spend" },
            { value: "Referral / Commission", label: "Referral / Commission" },
            { value: "Event / Stall", label: "Event / Stall" },
            { value: "Partner / Agent", label: "Partner / Agent" },
            { value: "Other", label: "Other" },
          ]}
        />
        <DatePickerField
          label="Recorded Date"
          value={costRecordedDate}
          onChange={setCostRecordedDate}
        />
        <TextInputField
          label="Cost Description (Optional)"
          value={costDescription}
          onChange={setCostDescription}
          placeholder="Campaign, ad set, or reference remarks..."
        />
      </FormSection>

      <div className="flex items-center gap-2 rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
        <span>
          Company CEO and Marketing Head are notified automatically on admission confirmation.
        </span>
      </div>
    </RecordFormModal>
  );
};

export const ConfirmAdmissionModal: React.FC<ConfirmAdmissionModalProps> = ({
  lead,
  companyId,
  packages,
  onOpenChange,
  onConfirmed,
}) =>
  lead ? (
    <ConfirmAdmissionFormBody
      key={lead.id}
      lead={lead}
      companyId={companyId}
      packages={packages}
      onClose={() => onOpenChange(false)}
      onConfirmed={onConfirmed}
    />
  ) : null;
