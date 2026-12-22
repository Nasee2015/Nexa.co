import * as React from "react";
import { ClipboardCheck, Edit3, History } from "lucide-react";
import {
  Badge,
  Button,
  DatePickerField,
  FormSection,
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
import { toast } from "@/hooks";
import { fetchDemoReportHistory, submitDemoMentorReport } from "@/services";
import type {
  CrmDemoBookingRecord,
  CrmDemoReportHistoryRecord,
  CrmDemoReportInput,
  CrmDemoReportRecord,
  DemoSessionStatus,
} from "@/types";
import { formatDate, formatDateTime, normalizeErrorMessage, validateRequired } from "@/utils";

export interface DemoReportModalProps {
  demo: CrmDemoBookingRecord | null;
  existingReport?: CrmDemoReportRecord | null;
  companyId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

const DemoReportFormBody: React.FC<{
  demo: CrmDemoBookingRecord;
  existingReport?: CrmDemoReportRecord | null;
  companyId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ demo, existingReport, companyId, onOpenChange, onSaved }) => {
  const [isEditMode, setIsEditMode] = React.useState(!existingReport);
  const [showRevisionList, setShowRevisionList] = React.useState(false);
  const [history, setHistory] = React.useState<CrmDemoReportHistoryRecord[]>([]);

  const [form, setForm] = React.useState<CrmDemoReportInput>({
    demoId: demo.demoId,
    studentName: demo.studentName,
    parentName: demo.parentName,
    demoDate: existingReport?.demoDate ?? demo.scheduledDate,
    demoStatus:
      existingReport?.demoStatus ??
      (demo.status === "Not Started" || demo.status === "Scheduled" || demo.status === "In Progress"
        ? "Completed"
        : demo.status),
    studentParticipation: existingReport?.studentParticipation ?? "",
    learningLevel: existingReport?.learningLevel ?? "",
    speakingConfidence: existingReport?.speakingConfidence ?? "",
    studentResponse: existingReport?.studentResponse ?? "",
    parentFeedback: existingReport?.parentFeedback ?? "",
    mentorRemarks: existingReport?.mentorRemarks ?? "",
    admissionRecommendation: existingReport?.admissionRecommendation ?? "",
    nextFollowupRequirement: existingReport?.nextFollowupRequirement ?? "",
  });
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!companyId || !demo.demoId) return;
    let cancelled = false;
    fetchDemoReportHistory(companyId, demo.demoId)
      .then((rows) => {
        if (!cancelled) setHistory(rows);
      })
      .catch(() => {
        // Non-blocking: primary report view still works even if history table has 0 rows
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, demo.demoId, existingReport?.updatedAt]);

  const hasFormChanges = existingReport
    ? form.demoDate !== existingReport.demoDate ||
      form.demoStatus !== existingReport.demoStatus ||
      form.studentParticipation !== existingReport.studentParticipation ||
      form.learningLevel !== existingReport.learningLevel ||
      form.speakingConfidence !== existingReport.speakingConfidence ||
      form.studentResponse !== existingReport.studentResponse ||
      form.parentFeedback !== existingReport.parentFeedback ||
      form.mentorRemarks !== existingReport.mentorRemarks ||
      form.admissionRecommendation !== existingReport.admissionRecommendation ||
      form.nextFollowupRequirement !== existingReport.nextFollowupRequirement
    : true;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    // When a previous report exists and nothing was modified, leave cleanly without overwriting
    if (existingReport && !hasFormChanges) {
      onOpenChange(false);
      return;
    }

    const reqErr =
      validateRequired("Student Name")(form.studentName) ||
      validateRequired("Demo Date")(form.demoDate) ||
      validateRequired("Student Participation")(form.studentParticipation) ||
      validateRequired("Mentor Remarks")(form.mentorRemarks);
    if (reqErr) {
      setError(reqErr);
      return;
    }
    if (!companyId) {
      setError("Company workspace session is missing.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await submitDemoMentorReport(companyId, form);
      toast.success(
        existingReport ? "Demo report updated & version archived" : "Demo report submitted cleanly",
      );
      onOpenChange(false);
      onSaved();
    } catch (err) {
      setError(normalizeErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isEditMode && existingReport) {
    const readRows: Array<{ label: string; value: string }> = [
      { label: "Student Name", value: existingReport.studentName || demo.studentName || "—" },
      { label: "Parent Name", value: existingReport.parentName || demo.parentName || "—" },
      { label: "Demo Date", value: formatDate(existingReport.demoDate) },
      { label: "Student Participation", value: existingReport.studentParticipation || "—" },
      { label: "Learning Level", value: existingReport.learningLevel || "—" },
      { label: "Speaking Confidence", value: existingReport.speakingConfidence || "—" },
      { label: "Student Response", value: existingReport.studentResponse || "—" },
      {
        label: "Admission Recommendation",
        value: existingReport.admissionRecommendation || "—",
      },
      {
        label: "Follow-up Requirement",
        value: existingReport.nextFollowupRequirement || "—",
      },
    ];

    return (
      <Modal open onOpenChange={onOpenChange}>
        <ModalContent className="sm:max-w-2xl md:max-w-3xl">
          <ModalHeader>
            <ModalTitle className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              Previous Demo Report — {demo.studentName}
            </ModalTitle>
            <ModalDescription>
              Submitted: {formatDateTime(existingReport.createdAt)} · Last Updated:{" "}
              {formatDateTime(existingReport.updatedAt)}
            </ModalDescription>
          </ModalHeader>

          <div className="space-y-3 py-1">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-medium text-muted-foreground">Recorded Demo Status:</span>
                <StatusBadge status={existingReport.demoStatus} />
              </div>
              {history.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() => setShowRevisionList((p) => !p)}
                >
                  <History className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {showRevisionList ? "Hide" : "View"} Revisions ({history.length})
                </Button>
              ) : null}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {readRows.map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border border-border bg-white px-3 py-2 text-xs"
                >
                  <p className="text-[11px] font-medium text-muted-foreground">{item.label}</p>
                  <p className="mt-0.5 font-medium text-foreground">{item.value}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-white px-3 py-2 text-xs">
                <p className="text-[11px] font-medium text-muted-foreground">Parent Feedback</p>
                <p className="mt-0.5 whitespace-pre-wrap text-foreground">
                  {existingReport.parentFeedback || "—"}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-white px-3 py-2 text-xs">
                <p className="text-[11px] font-medium text-muted-foreground">Mentor Remarks</p>
                <p className="mt-0.5 whitespace-pre-wrap text-foreground">
                  {existingReport.mentorRemarks || "—"}
                </p>
              </div>
            </div>

            {showRevisionList && history.length > 0 ? (
              <div className="space-y-2 rounded-lg border border-border bg-secondary/30 p-3">
                <p className="text-xs font-semibold text-foreground">
                  Previous Report History ({history.length})
                </p>
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                  {history.map((rev) => (
                    <div
                      key={rev.id}
                      className="rounded-md border border-border bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline">v{rev.versionNumber}</Badge>
                          <StatusBadge status={rev.snapshot.demoStatus || "Completed"} />
                        </div>
                        <span className="text-[11px] text-muted-foreground">
                          {formatDateTime(rev.recordedAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-foreground">
                        {rev.snapshot.mentorRemarks || "No remarks"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Participation: {rev.snapshot.studentParticipation || "—"} · Recommendation:{" "}
                        {rev.snapshot.admissionRecommendation || "—"}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <ModalFooter className="flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => setIsEditMode(true)}
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              Edit Report
            </Button>
            <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    );
  }

  return (
    <RecordFormModal
      open
      onOpenChange={onOpenChange}
      mode="edit"
      title={`Demo Performance Report — ${demo.studentName}`}
      description={
        existingReport
          ? `Submitted: ${formatDateTime(existingReport.createdAt)} · Last Updated: ${formatDateTime(existingReport.updatedAt)}`
          : "Record structured demo evaluation with automatic version history preservation."
      }
      submitLabel={existingReport && !hasFormChanges ? "Done" : "Submit Demo Report"}
      cancelLabel={existingReport ? "Back / Close" : "Cancel"}
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={handleSubmit}
      sizeClassName="sm:max-w-2xl md:max-w-3xl"
    >
      {existingReport ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs">
          <span className="text-foreground">
            Viewing/updating previous report from{" "}
            <strong>{formatDateTime(existingReport.updatedAt)}</strong>. Leave anytime without
            edits via Back / Close.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-xs"
            onClick={() => setIsEditMode(false)}
          >
            View Previous Report
          </Button>
        </div>
      ) : null}

      <FormSection title="Session Details" columns={2}>
        <TextInputField
          id="demo-rep-student"
          label="Student Name (Read-only)"
          required
          disabled
          value={form.studentName}
          onChange={() => {}}
        />
        <DatePickerField
          id="demo-rep-date"
          label="Demo Date"
          required
          value={form.demoDate}
          onChange={(val) => setForm((p) => ({ ...p, demoDate: val }))}
        />
        <TextInputField
          id="demo-rep-parent"
          label="Parent Name"
          disabled
          value={form.parentName}
          onChange={() => {}}
        />
        <SelectField
          id="demo-rep-status"
          label="Demo Status"
          required
          value={form.demoStatus}
          onChange={(val) => setForm((p) => ({ ...p, demoStatus: val as DemoSessionStatus }))}
          options={[
            { value: "Not Started", label: "Not Started" },
            { value: "Scheduled", label: "Scheduled" },
            { value: "In Progress", label: "In Progress" },
            { value: "Completed", label: "Completed" },
            { value: "Rescheduled", label: "Rescheduled" },
            { value: "Cancelled", label: "Cancelled" },
            { value: "Student Absent", label: "Student Absent" },
          ]}
        />
      </FormSection>

      <FormSection title="Student Evaluation & Confidence" columns={2}>
        <SelectField
          id="demo-rep-participation"
          label="Student Participation"
          required
          value={form.studentParticipation}
          onChange={(val) => setForm((p) => ({ ...p, studentParticipation: val }))}
          options={[
            { value: "Highly Engaged", label: "Highly Engaged" },
            { value: "Active", label: "Active" },
            { value: "Moderate", label: "Moderate" },
            { value: "Needs Encouragement", label: "Needs Encouragement" },
          ]}
        />
        <SelectField
          id="demo-rep-level"
          label="Learning Level"
          value={form.learningLevel}
          onChange={(val) => setForm((p) => ({ ...p, learningLevel: val }))}
          options={[
            { value: "Beginner", label: "Beginner" },
            { value: "Intermediate", label: "Intermediate" },
            { value: "Advanced", label: "Advanced" },
          ]}
        />
        <SelectField
          id="demo-rep-confidence"
          label="Speaking Confidence"
          value={form.speakingConfidence}
          onChange={(val) => setForm((p) => ({ ...p, speakingConfidence: val }))}
          options={[
            { value: "Very Confident", label: "Very Confident" },
            { value: "Confident", label: "Confident" },
            { value: "Moderate", label: "Moderate" },
            { value: "Shy / Hesitant", label: "Shy / Hesitant" },
          ]}
        />
        <SelectField
          id="demo-rep-response"
          label="Student Response"
          value={form.studentResponse}
          onChange={(val) => setForm((p) => ({ ...p, studentResponse: val }))}
          options={[
            { value: "Positive & Enthusiastic", label: "Positive & Enthusiastic" },
            { value: "Interested", label: "Interested" },
            { value: "Neutral", label: "Neutral" },
            { value: "Needs Follow-up", label: "Needs Follow-up" },
          ]}
        />
      </FormSection>

      <FormSection title="Feedback & Recommendation" columns={2}>
        <TextareaField
          id="demo-rep-parent-feedback"
          label="Parent Feedback"
          value={form.parentFeedback}
          onChange={(val) => setForm((p) => ({ ...p, parentFeedback: val }))}
        />
        <TextareaField
          id="demo-rep-remarks"
          label="Mentor Remarks"
          required
          value={form.mentorRemarks}
          onChange={(val) => setForm((p) => ({ ...p, mentorRemarks: val }))}
        />
        <SelectField
          id="demo-rep-recommendation"
          label="Admission Recommendation"
          value={form.admissionRecommendation}
          onChange={(val) => setForm((p) => ({ ...p, admissionRecommendation: val }))}
          options={[
            { value: "Strongly Recommend Admission", label: "Strongly Recommend Admission" },
            { value: "Recommend Admission", label: "Recommend Admission" },
            { value: "Needs Follow-up", label: "Needs Follow-up" },
            { value: "Not Ready Yet", label: "Not Ready Yet" },
          ]}
        />
        <TextInputField
          id="demo-rep-followup"
          label="Follow-up Requirement"
          value={form.nextFollowupRequirement}
          onChange={(val) => setForm((p) => ({ ...p, nextFollowupRequirement: val }))}
          placeholder="e.g., Counsellor follow-up within 24 hours"
        />
      </FormSection>
    </RecordFormModal>
  );
};

export const DemoReportModal: React.FC<DemoReportModalProps> = ({
  demo,
  existingReport,
  companyId,
  onOpenChange,
  onSaved,
}) =>
  demo ? (
    <DemoReportFormBody
      key={`${demo.demoId}:${existingReport?.updatedAt ?? "new"}`}
      demo={demo}
      existingReport={existingReport}
      companyId={companyId}
      onOpenChange={onOpenChange}
      onSaved={onSaved}
    />
  ) : null;
