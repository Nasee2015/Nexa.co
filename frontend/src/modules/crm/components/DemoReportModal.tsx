import * as React from "react";
import {
  DatePickerField,
  FormSection,
  RecordFormModal,
  SelectField,
  TextareaField,
  TextInputField,
} from "@/components";
import { toast } from "@/hooks";
import { submitDemoMentorReport } from "@/services";
import type {
  CrmDemoBookingRecord,
  CrmDemoReportInput,
  CrmDemoReportRecord,
  DemoSessionStatus,
} from "@/types";
import { formatDateTime, normalizeErrorMessage, validateRequired } from "@/utils";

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
  const [form, setForm] = React.useState<CrmDemoReportInput>({
    demoId: demo.demoId,
    studentName: demo.studentName,
    parentName: demo.parentName,
    demoDate: existingReport?.demoDate ?? demo.scheduledDate,
    demoStatus:
      existingReport?.demoStatus ??
      (demo.status === "Scheduled" || demo.status === "In Progress" ? "Completed" : demo.status),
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

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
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
      submitLabel={existingReport ? "Update Demo Report" : "Submit Demo Report"}
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={handleSubmit}
      sizeClassName="sm:max-w-2xl md:max-w-3xl"
    >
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
