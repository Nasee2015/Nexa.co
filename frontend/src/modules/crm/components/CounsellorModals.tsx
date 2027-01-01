import * as React from "react";
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Layers, Lock, PhoneCall, Receipt, Sparkles } from "lucide-react";
import {
  Button,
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
  RecordFormModal,
  SelectField,
  TextareaField,
  TextInputField,
} from "@/components";
import { toast } from "@/hooks";
import {
  changeWaytoneLeadStage,
  confirmCounsellorAdmission,
  createOrGetLeadLossReason,
  createWaytoneLead,
  grabAvailableLeadsBySelection,
  markWaytoneLeadLost,
  resolveSourceSelectionToId,
  scheduleCounsellorDemoBooking,
  submitCounsellorCallReport,
  updateLeadPriorityValue,
} from "@/services";
import { CUSTOM_SOURCE_VALUE, LeadSourceSelectField } from "./LeadSourceSelectField";
import { LostReasonSelector } from "./LostReasonSelector";
import { AdmissionInvoiceView } from "./AdmissionInvoiceModal";
import {
  WAYTONE_CRM_STAGE_NAMES,
  type CrmAdmissionPaymentMode,
  type CrmAvailableUnassignedLead,
  type CrmLeadPriority,
  type CrmLeadRecord,
  type CrmLeadSource,
  type CrmPackageOption,
  type CrmPipelineStage,
  type StaffAccountRecord,
} from "@/types";
import {
  buildAdmissionNotesWithInvoiceMeta,
  calculateAdmissionFeeSummary,
  formatAdmissionInvoiceNumber,
  formatCurrencyINR,
  formatDateTime,
  formatLeadStatusOptionLabel,
  formatPhoneNumber,
  getIstDateOffsetIso,
  getTodayIstIso,
  isLeadEligibleForLostStage,
  normalizeErrorMessage,
  OTHER_LOSS_REASON_VALUE,
  resolveDefaultDirectContactSourceValue,
  shouldHideNotInterestedOption,
  summarizeAvailableLeadsBySource,
  toTelHref,
  validateAndNormalizeIndianMobile,
  validateRequired,
  WAYTONE_CALL_OUTCOME_STATUSES,
  type AdmissionInvoiceData,
} from "@/utils";

/* -------------------------------------------------------------------------- */
/* 1. Grab Next 10 Unassigned Leads Preview & Confirm Modal                   */
/* -------------------------------------------------------------------------- */
export interface GrabNext10ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string | null;
  currentUserId?: string | null;
  availableLeads: readonly CrmAvailableUnassignedLead[];
  onGrabbed: () => void;
}

export const GrabNext10Modal: React.FC<GrabNext10ModalProps> = ({
  open,
  onOpenChange,
  companyId,
  currentUserId = null,
  availableLeads,
  onGrabbed,
}) => {
  const [courseFilter, setCourseFilter] = React.useState("all");
  const [grabbingSource, setGrabbingSource] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const availableCourses = React.useMemo(() => {
    const set = new Set<string>();
    for (const l of availableLeads) {
      const c = (l.courseInterested ?? "").trim();
      if (c) set.add(c);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [availableLeads]);

  const sourceBuckets = React.useMemo(
    () => summarizeAvailableLeadsBySource(availableLeads, courseFilter, currentUserId),
    [availableLeads, courseFilter, currentUserId],
  );
  const allUnlockedCandidates = React.useMemo(
    () => sourceBuckets.flatMap((b) => [...b.unlockedLeads]),
    [sourceBuckets],
  );

  const handleGrabForSource = async (
    sourceName: string,
    candidates: readonly CrmAvailableUnassignedLead[],
  ) => {
    if (grabbingSource || !companyId) return;
    setGrabbingSource(sourceName);
    setError(null);
    try {
      const assigned = await grabAvailableLeadsBySelection({
        companyId,
        candidates,
        limit: 10,
        currentUserId,
      });
      if (assigned.length === 0) {
        toast.success(`No accessible unassigned leads remain under ${sourceName}.`);
      } else {
        toast.success(
          `Added ${assigned.length} lead${assigned.length === 1 ? "" : "s"} from ${sourceName} to My Leads & To Call.`,
        );
      }
      onOpenChange(false);
      onGrabbed();
    } catch (err) {
      const msg = normalizeErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setGrabbingSource(null);
    }
  };

  const handleGrabOverallFifo = async () => {
    if (grabbingSource || !companyId) return;
    setGrabbingSource("__all__");
    setError(null);
    try {
      const assigned = await grabAvailableLeadsBySelection({
        companyId,
        candidates: allUnlockedCandidates,
        limit: 10,
        currentUserId,
      });
      if (assigned.length === 0) {
        toast.success("No unlocked unassigned leads remain in your queue.");
      } else {
        toast.success(
          `Grabbed ${assigned.length} unassigned lead${assigned.length === 1 ? "" : "s"} into My Leads & To Call.`,
        );
      }
      onOpenChange(false);
      onGrabbed();
    } catch (err) {
      const msg = normalizeErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setGrabbingSource(null);
    }
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="sm:max-w-2xl">
        <ModalHeader>
          <ModalTitle className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-primary" />
            Grab Next 10 Leads by Lead Source
          </ModalTitle>
          <ModalDescription>
            Select a Lead Source (and optional Course) below to grab up to 10 unassigned leads into your account. Protected batches reserved for other counsellors show a Lock icon.
          </ModalDescription>
        </ModalHeader>

        <div className="space-y-3 py-2">
          {error ? <ErrorMessage message={error} /> : null}

          {availableCourses.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/30 px-3 py-2">
              <span className="text-xs font-medium text-muted-foreground">
                Filter by Course (Optional)
              </span>
              <div className="w-56">
                <SelectField
                  value={courseFilter}
                  onChange={setCourseFilter}
                  options={[
                    { value: "all", label: `All Courses (${availableLeads.length})` },
                    ...availableCourses.map((c) => ({ value: c, label: c })),
                  ]}
                />
              </div>
            </div>
          ) : null}

          {sourceBuckets.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/50 p-4 text-sm text-muted-foreground">
              <AlertCircle className="h-4 w-4 text-primary" />
              <span>No unassigned leads are currently available to grab.</span>
            </div>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto rounded-lg border border-border bg-secondary/20 p-2.5">
              {sourceBuckets.map((bucket) => {
                const grabCount = Math.min(10, bucket.availableCount);
                const isGrabbingThis = grabbingSource === bucket.sourceName;
                const isFullyLocked = bucket.availableCount === 0 && bucket.lockedCount > 0;
                return (
                  <div
                    key={bucket.sourceName}
                    className={
                      isFullyLocked
                        ? "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-slate-50 px-3 py-2.5 opacity-90"
                        : "flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2.5 shadow-2xs"
                    }
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {isFullyLocked ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                        ) : null}
                        <span className="text-sm font-bold text-foreground">
                          {bucket.sourceName}
                        </span>
                        {bucket.availableCount > 0 ? (
                          <span className="rounded-full border border-primary/25 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-primary tabular-nums">
                            {bucket.availableCount} available
                          </span>
                        ) : null}
                        {bucket.lockedCount > 0 ? (
                          <span
                            title="Protected data — restricted to selected Academic Counsellors"
                            className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums"
                          >
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            {bucket.lockedCount} protected
                          </span>
                        ) : null}
                      </div>
                      {isFullyLocked ? (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Protected data — grab access is restricted to selected Academic Counsellors.
                        </p>
                      ) : bucket.courseNames.length > 0 ? (
                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                          Courses: {bucket.courseNames.slice(0, 4).join(" · ")}
                          {bucket.courseNames.length > 4 ? ` +${bucket.courseNames.length - 4} more` : ""}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={isFullyLocked ? "outline" : "default"}
                      disabled={Boolean(grabbingSource) || bucket.availableCount === 0}
                      onClick={() => void handleGrabForSource(bucket.sourceName, bucket.unlockedLeads)}
                      className="h-8 gap-1.5 px-3 text-xs font-semibold"
                    >
                      {isFullyLocked ? (
                        <>
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Locked
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          {isGrabbingThis ? "Grabbing..." : `Grab ${grabCount} Lead${grabCount === 1 ? "" : "s"}`}
                        </>
                      )}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <ModalFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {sourceBuckets.length > 1 && allUnlockedCandidates.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={Boolean(grabbingSource) || allUnlockedCandidates.length === 0}
              onClick={() => void handleGrabOverallFifo()}
            >
              {grabbingSource === "__all__" ? "Grabbing..." : "Grab Next 10 Unlocked (FIFO)"}
            </Button>
          ) : null}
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

  const defaultDirectSource = React.useMemo(
    () => resolveDefaultDirectContactSourceValue(sources),
    [sources],
  );
  const effectiveSourceId = sourceId || defaultDirectSource;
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
    if (effectiveSourceId === CUSTOM_SOURCE_VALUE && !customSourceName.trim()) {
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
      const resolvedSourceId = effectiveSourceId
        ? await resolveSourceSelectionToId(companyId, effectiveSourceId, customSourceName)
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
          enquiryDate: getTodayIstIso(),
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
          companyId={companyId}
          value={effectiveSourceId}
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
  stages?: readonly CrmPipelineStage[];
  lossReasons?: ReadonlyArray<{ id: string; name: string }>;
  onRequestDemo?: (lead: CrmLeadRecord) => void;
  onRequestAdmission?: (lead: CrmLeadRecord) => void;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

const CallReportFormBody: React.FC<{
  lead: CrmLeadRecord;
  companyId: string | null;
  counsellorName: string;
  stages: readonly CrmPipelineStage[];
  lossReasons: ReadonlyArray<{ id: string; name: string }>;
  onRequestDemo?: (lead: CrmLeadRecord) => void;
  onRequestAdmission?: (lead: CrmLeadRecord) => void;
  onClose: () => void;
  onSaved: () => void;
}> = ({
  lead,
  companyId,
  counsellorName,
  stages,
  lossReasons,
  onRequestDemo,
  onRequestAdmission,
  onClose,
  onSaved,
}) => {
  const hideNotInterested = shouldHideNotInterestedOption(lead);
  const leadStageLower = (lead.stageName ?? "").trim().toLowerCase();
  const sortedStages = React.useMemo(() => {
    const canonicalLower = new Set(WAYTONE_CRM_STAGE_NAMES.map((s) => s.toLowerCase()));
    return [...stages]
      .filter((s) => {
        const lower = s.name.trim().toLowerCase();
        if (!canonicalLower.has(lower)) return false;
        if (lower === "lost" || s.isLostStage) {
          return isLeadEligibleForLostStage(lead);
        }
        if (lower === "not interested" && hideNotInterested && leadStageLower !== "not interested") {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [hideNotInterested, lead, leadStageLower, stages]);
  const statusOptions = React.useMemo(() => {
    const opts =
      sortedStages.length > 0
        ? sortedStages.map((s) => ({
            value: s.id,
            label: s.isWonStage ? "Admission" : formatLeadStatusOptionLabel(s.name),
          }))
        : [{ value: lead.stageId, label: formatLeadStatusOptionLabel(lead.stageName || "New Enquiry") }];
    const lowerSet = new Set(opts.map((o) => o.label.toLowerCase()));
    if (!sortedStages.some((s) => s.name.trim().toLowerCase() === "call in vacation")) {
      opts.push({
        value: "name:Call in Vacation",
        label: formatLeadStatusOptionLabel("Call in Vacation"),
      });
      lowerSet.add("call in vacation");
    }
    for (const extra of WAYTONE_CALL_OUTCOME_STATUSES) {
      if (hideNotInterested && extra.toLowerCase() === "not interested" && leadStageLower !== "not interested") {
        continue;
      }
      if (!lowerSet.has(extra.toLowerCase())) {
        opts.push({ value: `call_outcome:${extra}`, label: extra });
      }
    }
    return opts;
  }, [hideNotInterested, lead.stageId, lead.stageName, leadStageLower, sortedStages]);

  const [selectedStageValue, setSelectedStageValue] = React.useState(lead.stageId);
  const [lostReasonSelection, setLostReasonSelection] = React.useState("");
  const [customLostReasonText, setCustomLostReasonText] = React.useState("");
  const [leadPriority, setLeadPriority] = React.useState<CrmLeadPriority>(() => {
    const upper = (lead.priority ?? "").trim().toUpperCase();
    if (upper === "HOT" || upper === "WARM" || upper === "COLD" || upper === "NORMAL" || upper === "DEAD") {
      return upper;
    }
    if (upper === "URGENT" || upper === "HIGH") return "HOT";
    if (upper === "LOW") return "COLD";
    return "NORMAL";
  });
  const [parentResponse, setParentResponse] = React.useState("");
  const [studentRequirement, setStudentRequirement] = React.useState("");
  const [courseDiscussed, setCourseDiscussed] = React.useState(lead.courseInterested);
  const [notes, setNotes] = React.useState("");
  const [noteStepCompleted, setNoteStepCompleted] = React.useState(false);
  const [showMoreDetails, setShowMoreDetails] = React.useState(false);
  const [nextFollowupDate, setNextFollowupDate] = React.useState(
    () => lead.nextFollowupDate || getIstDateOffsetIso(1),
  );
  const [loggedAtLabel] = React.useState(() => formatDateTime(new Date().toISOString()));
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const telHref = toTelHref(lead.primaryPhone);
  const displayName = lead.studentName?.trim() || lead.parentName?.trim() || lead.leadName;

  const chosenStageInForm = React.useMemo(
    () => sortedStages.find((s) => s.id === selectedStageValue),
    [selectedStageValue, sortedStages],
  );
  const selectedStatusLabel = React.useMemo(
    () =>
      (
        statusOptions.find((o) => o.value === selectedStageValue)?.label ??
        lead.stageName ??
        ""
      ).trim(),
    [lead.stageName, selectedStageValue, statusOptions],
  );
  const selectedStatusLower = selectedStatusLabel.toLowerCase();
  const isNotInterestedOrLost = Boolean(
    chosenStageInForm?.isLostStage ||
      selectedStatusLower === "lost" ||
      selectedStatusLower === "not interested",
  );
  const isVacationStage =
    selectedStatusLower === "call in vacation" ||
    selectedStatusLower === "call in vacation / 3 month later" ||
    selectedStatusLower === "call in vacation / 3m later" ||
    selectedStatusLower === "vacation" ||
    selectedStatusLower === "vacation data" ||
    selectedStatusLower === "3 month later" ||
    selectedStatusLower === "3 months later" ||
    selectedStageValue === "name:Call in Vacation";
  const isDeadStageNoFollowup =
    isNotInterestedOrLost ||
    selectedStatusLower === "wrong lead" ||
    selectedStatusLower === "wrong data" ||
    selectedStatusLower === "already admission done";
  const isNoFollowupRequired = isDeadStageNoFollowup || isVacationStage;

  const attemptBlockedClose = React.useCallback(() => {
    if (isSubmitting) return;
    if (isNotInterestedOrLost && !lostReasonSelection) {
      const msg = "Please select a Reason (or click Close after saving).";
      setError(msg);
      toast.error(msg);
      return;
    }
    if (!isDeadStageNoFollowup && !notes.trim()) {
      const msg =
        "Call note is compulsory. Please write a note about this call before closing or moving to the next lead.";
      setError(msg);
      toast.error("Please write a call note before closing.");
      return;
    }
    const msg = noteStepCompleted
      ? "Please save your call & follow-up to complete this call before moving to another lead."
      : isNoFollowupRequired
        ? "Please click Save Call Report before closing."
        : "Please click Save Call Note first before closing or moving to another lead.";
    setError(msg);
    toast.error(msg);
  }, [
    isDeadStageNoFollowup,
    isNoFollowupRequired,
    isNotInterestedOrLost,
    isSubmitting,
    lostReasonSelection,
    noteStepCompleted,
    notes,
  ]);

  const validateSelectedReason = () => {
    if (!isNotInterestedOrLost) return null;
    if (!lostReasonSelection) {
      return "Please select a Reason or choose Other to enter one.";
    }
    if (
      lostReasonSelection === OTHER_LOSS_REASON_VALUE &&
      customLostReasonText.trim().length < 2
    ) {
      return "Please enter the custom Reason before saving.";
    }
    return null;
  };

  const handleSaveNoteStep = () => {
    if (isNoFollowupRequired) {
      if (!isDeadStageNoFollowup && !notes.trim()) {
        setError("Call note cannot be empty. Write what happened on the call first.");
        return;
      }
      void submitCallRecord(false);
      return;
    }
    const reasonErr = validateSelectedReason();
    if (reasonErr) {
      setError(reasonErr);
      return;
    }
    if (!notes.trim()) {
      const msg = "Call note cannot be empty. Write what happened on the call first.";
      setError(msg);
      return;
    }
    setError(null);
    setNoteStepCompleted(true);
  };

  const submitCallRecord = async (withFollowup: boolean) => {
    if (isSubmitting || !companyId) return;
    const reasonErr = validateSelectedReason();
    if (reasonErr) {
      setError(reasonErr);
      setNoteStepCompleted(false);
      return;
    }
    const allowFollowup = withFollowup && !isNoFollowupRequired;
    const effectiveReasonText =
      lostReasonSelection === OTHER_LOSS_REASON_VALUE
        ? customLostReasonText.trim()
        : lostReasonSelection.trim();
    const resolvedNote =
      notes.trim() ||
      (effectiveReasonText
        ? `${selectedStatusLabel}: ${effectiveReasonText}`
        : isDeadStageNoFollowup
          ? `Lead status updated to ${selectedStatusLabel}`
          : "");
    if (!resolvedNote) {
      setError("Call note is compulsory.");
      setNoteStepCompleted(false);
      return;
    }
    if (allowFollowup && !nextFollowupDate) {
      setError("Please select Next Follow-up Date.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    const chosenStage = sortedStages.find((s) => s.id === selectedStageValue);
    const chosenNameLower = (chosenStage?.name ?? "").trim().toLowerCase();
    const outcomeValue = selectedStageValue.startsWith("call_outcome:")
      ? selectedStageValue.slice("call_outcome:".length)
      : "";
    const derivedCallResult = outcomeValue
      ? outcomeValue
      : isVacationStage
        ? "Call in Vacation"
        : chosenNameLower === "interest" || chosenNameLower === "interested"
          ? "Interested"
          : chosenNameLower === "lost"
            ? "Lost"
            : chosenNameLower === "not interested"
              ? "Not Interested"
              : "Connected";

    try {
      let persistedReason: { id: string | null; name: string } | null = null;
      if (isNotInterestedOrLost && effectiveReasonText) {
        persistedReason = await createOrGetLeadLossReason(companyId, effectiveReasonText);
      }

      const finalReasonName = persistedReason?.name ?? effectiveReasonText;
      const finalCallNote =
        notes.trim() ||
        (finalReasonName ? `Reason: ${finalReasonName}` : resolvedNote);

      await submitCounsellorCallReport({
        companyId,
        leadId: lead.id,
        callResult: derivedCallResult,
        parentResponse: parentResponse.trim(),
        studentRequirement: studentRequirement.trim(),
        courseDiscussed: courseDiscussed.trim(),
        notes: finalCallNote,
        followupRequired: allowFollowup,
        nextFollowupDate: allowFollowup ? nextFollowupDate : null,
        nextFollowupTime: "",
      });
      if (leadPriority !== lead.priority) {
        await updateLeadPriorityValue(companyId, lead.id, leadPriority);
      }

      const didChangeStage = Boolean(
        chosenStage && selectedStageValue && selectedStageValue !== lead.stageId,
      );

      if (
        didChangeStage &&
        (chosenStage?.isWonStage || chosenNameLower === "admission") &&
        onRequestAdmission
      ) {
        toast.success("Call note saved. Complete Admission Confirmation details next.");
        onSaved();
        onClose();
        onRequestAdmission(lead);
        return;
      }

      if (
        didChangeStage &&
        (chosenNameLower === "demo booked" || chosenNameLower === "to demo") &&
        onRequestDemo
      ) {
        toast.success("Call note saved. Schedule the Demo Booking details next.");
        onSaved();
        onClose();
        onRequestDemo(lead);
        return;
      }

      if (didChangeStage && chosenStage) {
        if (
          chosenStage.isLostStage ||
          chosenNameLower === "lost" ||
          chosenNameLower === "not interested"
        ) {
          await markWaytoneLeadLost(
            companyId,
            lead.id,
            chosenStage.id,
            persistedReason?.id ?? null,
            `${finalReasonName ? `${finalReasonName} — ` : ""}${finalCallNote}`,
          );
        } else {
          await changeWaytoneLeadStage(
            companyId,
            lead.id,
            chosenStage.id,
            `Lead status updated to ${chosenStage.name} via call report`,
          );
        }
      } else if (isNotInterestedOrLost && lead.stageId) {
        // Selected via call_outcome:Not Interested or same dead stage — record loss_reason_id + clear followup
        await markWaytoneLeadLost(
          companyId,
          lead.id,
          lead.stageId,
          persistedReason?.id ?? null,
          `${finalReasonName ? `${finalReasonName} — ` : ""}${finalCallNote}`,
        );
      } else if (!chosenStage && selectedStageValue === "name:Call in Vacation") {
        await changeWaytoneLeadStage(
          companyId,
          lead.id,
          "name:Call in Vacation",
          finalCallNote,
          false,
        );
      }

      toast.success(
        isVacationStage
          ? "Moved to Vacation Data store (no follow-up required; removed from Processing Leads)."
          : isDeadStageNoFollowup
            ? `Saved as ${selectedStatusLabel}${finalReasonName ? ` (${finalReasonName})` : ""}.`
            : allowFollowup
              ? "Call note, lead status & next follow-up saved."
              : "Call note & lead status saved.",
      );
      onSaved();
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
    <Modal
      open
      onOpenChange={(next) => {
        if (!next) {
          attemptBlockedClose();
        }
      }}
    >
      <ModalContent className="sm:max-w-lg">
        <ModalHeader>
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <ModalTitle className="text-base">{displayName}</ModalTitle>
              <ModalDescription className="text-xs">
                {formatPhoneNumber(lead.primaryPhone)} · {counsellorName} · {loggedAtLabel}
              </ModalDescription>
            </div>
            {telHref ? (
              <a
                href={telHref}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-2.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                Dial Now
              </a>
            ) : null}
          </div>
        </ModalHeader>

        <div className="space-y-3 py-1">
          {error ? <ErrorMessage message={error} /> : null}

          {!noteStepCompleted ? (
            <>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <SelectField
                  id="call-lead-status-select"
                  label="Lead Status"
                  required
                  value={selectedStageValue}
                  onChange={(val) => {
                    setSelectedStageValue(val);
                    setNoteStepCompleted(false);
                    if (error) setError(null);
                  }}
                  options={statusOptions}
                />
                <SelectField
                  id="call-lead-priority-select"
                  label="Lead Priority"
                  required
                  value={leadPriority}
                  onChange={(val) => setLeadPriority(val as CrmLeadPriority)}
                  options={[
                    { value: "HOT", label: "Hot" },
                    { value: "WARM", label: "Warm" },
                    { value: "COLD", label: "Cold" },
                    { value: "NORMAL", label: "Normal" },
                    { value: "DEAD", label: "Dead" },
                  ]}
                />
              </div>

              {isNotInterestedOrLost ? (
                <LostReasonSelector
                  label={`Reason for ${selectedStatusLabel || "Not Interested / Lost"}`}
                  required
                  lossReasons={lossReasons}
                  selectedValue={lostReasonSelection}
                  customReasonText={customLostReasonText}
                  onSelectedValueChange={(val) => {
                    setLostReasonSelection(val);
                    if (error) setError(null);
                  }}
                  onCustomReasonChange={(text) => {
                    setCustomLostReasonText(text);
                    if (error && text.trim()) setError(null);
                  }}
                />
              ) : null}

              {isVacationStage ? (
                <div className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900">
                  <strong>Vacation Data Store:</strong> No follow-up date will be asked. Saving moves this lead out of Processing Leads into the Vacation Data store.
                </div>
              ) : null}

              <TextareaField
                id="compulsory-call-note"
                label={
                  isNotInterestedOrLost
                    ? "Additional Note (Optional when Reason is selected)"
                    : "Call Note (Required before closing)"
                }
                required={!isDeadStageNoFollowup}
                rows={isNotInterestedOrLost ? 2 : 3}
                value={notes}
                onChange={(val) => {
                  setNotes(val);
                  if (error && val.trim()) setError(null);
                }}
                placeholder={
                  isNotInterestedOrLost
                    ? "Optional remarks about why parent/student is not interested..."
                    : "Write a brief note about the call (spoken to parent, next action, interest)..."
                }
              />

              <div>
                <button
                  type="button"
                  onClick={() => setShowMoreDetails((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  {showMoreDetails ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {showMoreDetails ? "Hide extra fields" : "Add course / parent response (optional)"}
                </button>
                {showMoreDetails ? (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <TextInputField
                      label="Interested Course"
                      value={courseDiscussed}
                      onChange={setCourseDiscussed}
                      placeholder="Course discussed"
                    />
                    <TextInputField
                      label="Parent Response"
                      value={parentResponse}
                      onChange={setParentResponse}
                      placeholder="Summary response"
                    />
                    <TextInputField
                      label="Student Requirement"
                      value={studentRequirement}
                      onChange={setStudentRequirement}
                      placeholder="Learning goal"
                      className="sm:col-span-2"
                    />
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs">
                <div className="space-y-0.5">
                  <p className="flex items-center gap-1 font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Step 1 Complete — Call Note Ready (
                    {statusOptions.find((o) => o.value === selectedStageValue)?.label ?? lead.stageName})
                  </p>
                  <p className="text-emerald-900">{notes.trim()}</p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setNoteStepCompleted(false)}
                  className="h-7 px-2 text-xs"
                >
                  Edit
                </Button>
              </div>

              <div className="space-y-2.5 rounded-lg border border-border bg-secondary/40 p-3">
                <p className="text-xs font-semibold text-foreground">
                  Step 2: Set Next Follow-up Date (IST)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setNextFollowupDate(getTodayIstIso())}
                    className="h-7 px-2 text-xs"
                  >
                    Today
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setNextFollowupDate(getIstDateOffsetIso(1))}
                    className="h-7 px-2 text-xs"
                  >
                    Tomorrow
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setNextFollowupDate(getIstDateOffsetIso(3))}
                    className="h-7 px-2 text-xs"
                  >
                    +3 Days
                  </Button>
                </div>
                <DatePickerField
                  id="call-followup-date"
                  label="Next Follow-up Date"
                  required
                  value={nextFollowupDate}
                  onChange={setNextFollowupDate}
                />
              </div>
            </div>
          )}
        </div>

        <ModalFooter className="gap-2 sm:gap-2">
          {isNoFollowupRequired || !noteStepCompleted ? (
            <>
              <Button type="button" variant="outline" size="sm" onClick={attemptBlockedClose}>
                Close
              </Button>
              {isNoFollowupRequired ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => void submitCallRecord(false)}
                >
                  {isSubmitting ? "Saving..." : "Save Call Report"}
                </Button>
              ) : (
                <Button type="button" size="sm" onClick={handleSaveNoteStep}>
                  Save Call Note →
                </Button>
              )}
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmitting}
                onClick={() => void submitCallRecord(false)}
              >
                Save Note Only
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isSubmitting}
                onClick={() => void submitCallRecord(true)}
              >
                {isSubmitting ? "Saving..." : "Save Note & Follow-up"}
              </Button>
            </>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export const CounsellorCallReportModal: React.FC<CounsellorCallReportModalProps> = ({
  lead,
  companyId,
  counsellorName,
  stages = [],
  lossReasons = [],
  onRequestDemo,
  onRequestAdmission,
  onOpenChange,
  onSaved,
}) =>
  lead ? (
    <CallReportFormBody
      key={lead.id}
      lead={lead}
      companyId={companyId}
      counsellorName={counsellorName}
      stages={stages}
      lossReasons={lossReasons}
      onRequestDemo={onRequestDemo}
      onRequestAdmission={onRequestAdmission}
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
  const [demoDate, setDemoDate] = React.useState(() => getTodayIstIso());
  const [demoTime, setDemoTime] = React.useState("10:30 AM");
  const [preferredSlot, setPreferredSlot] = React.useState("Morning (9 AM - 12 PM)");
  const [mentorId, setMentorId] = React.useState("");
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
      validateRequired("Suitable Demo Time")(demoTime);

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
        mentorId: mentorId.trim() || null,
        priority,
        notes: notes.trim(),
      });
      toast.success(
        mentorId.trim()
          ? "Demo booked, mentor assigned, and status moved to Demo Booked."
          : "Demo booked and status moved to Demo Booked (open for Demo Mentor pickup).",
      );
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
      description="Select suitable time slot. Assigning a Demo Mentor is optional — unassigned bookings stay available for Demo Mentor pickup."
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
          label="Demo Mentor (Optional)"
          value={mentorId}
          onChange={setMentorId}
          placeholder="Unassigned — Open for Demo Mentor Grab"
          options={[
            { value: "", label: "Unassigned — Open for Demo Mentor Grab" },
            ...mentors.map((m) => ({ value: m.userId, label: m.fullName })),
          ]}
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
        label="Notes for Demo (Optional)"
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
  const [phoneNumber, setPhoneNumber] = React.useState(lead.primaryPhone || "");
  const [parentName, setParentName] = React.useState(lead.parentName || "");
  const [selectedPkgId, setSelectedPkgId] = React.useState(firstPkg ? firstPkg.id : "custom");
  const [customPackageName, setCustomPackageName] = React.useState(
    firstPkg ? firstPkg.name : lead.courseInterested || "Course Admission",
  );
  const [packageAmount, setPackageAmount] = React.useState(
    firstPkg ? String(firstPkg.defaultAmount) : "",
  );
  const [paidAmount, setPaidAmount] = React.useState("");
  const [discountAmount, setDiscountAmount] = React.useState("0");
  const [paymentDate, setPaymentDate] = React.useState(() => getTodayIstIso());
  const [paymentMode, setPaymentMode] = React.useState<CrmAdmissionPaymentMode>("UPI");
  const [txRef, setTxRef] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [costAmount, setCostAmount] = React.useState("");
  const [costCategory, setCostCategory] = React.useState("");
  const [costDescription, setCostDescription] = React.useState("");
  const [costRecordedDate, setCostRecordedDate] = React.useState(() =>
    getTodayIstIso(),
  );
  const [confirmedInvoice, setConfirmedInvoice] = React.useState<AdmissionInvoiceData | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const numericPkgAmount = Number(packageAmount) || 0;
  const numericDiscountAmount = Number(discountAmount) || 0;
  const numericPaidAmount = Number(paidAmount) || 0;
  const feeSummary = calculateAdmissionFeeSummary({
    packageAmount: numericPkgAmount,
    discountAmount: numericDiscountAmount,
    feesPaid: numericPaidAmount,
  });

  const handlePackageSelect = (val: string) => {
    setSelectedPkgId(val);
    if (val === "custom") {
      setCustomPackageName(lead.courseInterested || "Course Admission");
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
      validateRequired("Phone Number")(phoneNumber) ||
      validateRequired("Payment Date")(paymentDate);

    if (reqErr) {
      setError(reqErr);
      return;
    }
    const phoneDigits = phoneNumber.replace(/\D/g, "");
    if (phoneDigits.length < 8) {
      setError("Please enter a valid Phone Number.");
      return;
    }
    if (!Number.isFinite(numericPkgAmount) || numericPkgAmount <= 0) {
      setError("Package Amount must be greater than 0.");
      return;
    }
    if (!Number.isFinite(numericDiscountAmount) || numericDiscountAmount < 0 || numericDiscountAmount > numericPkgAmount) {
      setError("Discount Amount must be between ₹0 and Package Amount.");
      return;
    }
    if (
      paidAmount.trim() === "" ||
      !Number.isFinite(numericPaidAmount) ||
      numericPaidAmount < 0 ||
      numericPaidAmount > feeSummary.netPayableAmount
    ) {
      setError("Fees Paid must be between ₹0 and Net Payable Amount (Package Amount - Discount).");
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

    const effectivePkgName = customPackageName.trim() || lead.courseInterested || "Course Admission";
    const encodedNotes = buildAdmissionNotesWithInvoiceMeta({
      userNotes: notes,
      phoneNumber: phoneNumber.trim(),
      grossPackageAmount: feeSummary.packageAmount,
      discountAmount: feeSummary.discountAmount,
    });

    setIsSubmitting(true);
    setError(null);
    try {
      const admissionId = await confirmCounsellorAdmission({
        companyId,
        leadId: lead.id,
        studentName: studentName.trim(),
        parentName: parentName.trim(),
        packageId: selectedPkgId !== "custom" ? selectedPkgId : null,
        packageName: effectivePkgName,
        packageAmount: feeSummary.netPayableAmount,
        paidAmount: feeSummary.feesPaid,
        paymentDate,
        paymentMode,
        transactionReference: txRef.trim(),
        admissionNotes: encodedNotes,
        costAmount: parsedCost,
        costCategory: parsedCost !== null ? costCategory.trim() : "",
        costDescription: parsedCost !== null ? costDescription.trim() : "",
        costRecordedDate: parsedCost !== null ? costRecordedDate : "",
      });
      toast.success("Admission confirmed! Your invoice is ready below.");
      setConfirmedInvoice({
        invoiceNumber: formatAdmissionInvoiceNumber(admissionId, paymentDate),
        admissionId,
        studentName: studentName.trim(),
        phoneNumber: phoneNumber.trim(),
        parentName: parentName.trim(),
        packageName: effectivePkgName,
        packageAmount: feeSummary.packageAmount,
        discountAmount: feeSummary.discountAmount,
        netPayableAmount: feeSummary.netPayableAmount,
        feesPaid: feeSummary.feesPaid,
        balanceAmount: feeSummary.balanceAmount,
        paymentDate,
        paymentMode,
        transactionReference: txRef.trim(),
        notes: notes.trim(),
        counsellorName: lead.assignedToName || "",
      });
      onConfirmed();
    } catch (err) {
      const msg = normalizeErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (confirmedInvoice) {
    return (
      <Modal
        open
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <ModalContent className="sm:max-w-lg">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <Receipt className="h-4 w-4 text-primary" aria-hidden="true" />
              Admission Invoice Ready
            </ModalTitle>
            <ModalDescription className="text-xs">
              Admission saved cleanly. Review, download, or print the invoice below.
            </ModalDescription>
          </ModalHeader>
          <AdmissionInvoiceView invoice={confirmedInvoice} onClose={onClose} />
        </ModalContent>
      </Modal>
    );
  }

  return (
    <RecordFormModal
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      mode="add"
      title={`Confirm Admission — ${lead.studentName || lead.leadName}`}
      description="Fill student & fee details below and click Get Invoice to save admission and generate the fee receipt."
      submitLabel="Get Invoice"
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={handleSubmit}
      sizeClassName="sm:max-w-2xl"
    >
      <FormSection title="Student & Package Details" columns={2}>
        <TextInputField label="Student Name" required value={studentName} onChange={setStudentName} />
        <PhoneInputField label="Phone Number" required value={phoneNumber} onChange={setPhoneNumber} />
        <NumberInputField
          label="Package Amount (₹)"
          required
          min={0}
          value={packageAmount}
          onChange={setPackageAmount}
          placeholder="Enter total package fee"
        />
        <NumberInputField
          label="Fees Paid (₹)"
          required
          min={0}
          max={feeSummary.netPayableAmount}
          value={paidAmount}
          onChange={setPaidAmount}
          placeholder="Enter fees paid"
        />
        <NumberInputField
          label="Discount Amount (₹)"
          required
          min={0}
          max={numericPkgAmount}
          value={discountAmount}
          onChange={setDiscountAmount}
          placeholder="0"
        />
        <div className="rounded-lg border border-primary/30 bg-secondary/70 p-2.5 text-xs">
          <Label className="text-[11px] text-muted-foreground">Fee Summary &amp; Balance Due</Label>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted-foreground">
              Net Payable: <strong className="text-foreground">{formatCurrencyINR(feeSummary.netPayableAmount)}</strong>
            </span>
            <span className="flex items-center gap-1 text-base font-bold text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Bal: {formatCurrencyINR(feeSummary.balanceAmount)}
            </span>
          </div>
        </div>
      </FormSection>

      <FormSection title="Course & Payment Details" columns={2}>
        <SelectField
          label="Select Package"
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
          label="Package / Course Name"
          value={customPackageName}
          onChange={setCustomPackageName}
          disabled={selectedPkgId !== "custom" && packages.length > 0}
          placeholder="Enter package or course name"
        />
        <TextInputField
          label="Parent Name (Optional)"
          value={parentName}
          onChange={setParentName}
          placeholder="Parent / Guardian name"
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
