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
import type { CrmDemoBookingRecord, CrmDemoReportInput } from "@/types";
import { normalizeErrorMessage, validateRequired } from "@/utils";

export interface DemoReportModalProps {
  demo: CrmDemoBookingRecord | null;
  companyId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

const DemoReportFormBody: React.FC<{
  demo: CrmDemoBookingRecord;
  companyId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}> = ({ demo, companyId, onOpenChange, onSaved }) => {
  const [form, setForm] = React.useState<CrmDemoReportInput>({
    demoId: demo.demoId,
    studentName: demo.studentName,
    parentName: demo.parentName,
    demoDate: demo.scheduledDate,
    demoStatus: demo.status === "Scheduled" ? "Completed" : demo.status,
    studentParticipation: "",
    learningLevel: "",
    parentFeedback: "",
    mentorRemarks: "",
    admissionRecommendation: "",
    nextFollowupRequirement: "",
  });
  const [error, setError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async () => {
    if (isSubmitting) return;
    const reqErr =
      validateRequired("Student Name")(form.studentName) ||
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
      toast.success("Demo feedback & performance report submitted");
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
      description="Updates demo session status and records structured evaluation for counsellor & admission review."
      submitLabel="Submit Demo Report"
      isSubmitting={isSubmitting}
      errorMessage={error}
      onSubmit={() => {
        void handleSubmit();
      }}
      sizeClassName="sm:max-w-2xl md:max-w-3xl"
    >
      <FormSection title="Session Details" columns={2}>
        <TextInputField
          id="demo-rep-student"
          label="Student Name"
          required
          value={form.studentName}
          onChange={(val) => setForm((p) => ({ ...p, studentName: val }))}
        />
        <TextInputField
          id="demo-rep-parent"
          label="Parent Name"
          value={form.parentName}
          onChange={(val) => setForm((p) => ({ ...p, parentName: val }))}
        />
        <DatePickerField
          id="demo-rep-date"
          label="Demo Date"
          required
          value={form.demoDate}
          onChange={(val) => setForm((p) => ({ ...p, demoDate: val }))}
        />
        <SelectField
          id="demo-rep-status"
          label="Demo Status"
          required
          value={form.demoStatus}
          onChange={(val) =>
            setForm((p) => ({ ...p, demoStatus: val as CrmDemoBookingRecord["status"] }))
          }
          options={[
            { value: "Scheduled", label: "Scheduled" },
            { value: "Attended", label: "Attended" },
            { value: "Completed", label: "Completed" },
            { value: "No Show", label: "No Show" },
            { value: "Rescheduled", label: "Rescheduled" },
            { value: "Cancelled", label: "Cancelled" },
          ]}
        />
      </FormSection>

      <FormSection title="Evaluation & Feedback" columns={2}>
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
            { value: "Recommend Batch Placement", label: "Recommend Batch Placement" },
            { value: "Needs Follow-up", label: "Needs Follow-up" },
            { value: "Not Ready Yet", label: "Not Ready Yet" },
          ]}
        />
        <TextInputField
          id="demo-rep-followup"
          label="Next Follow-up Requirement"
          value={form.nextFollowupRequirement}
          onChange={(val) => setForm((p) => ({ ...p, nextFollowupRequirement: val }))}
          placeholder="e.g., Call parent after 2 days regarding batch fee"
        />
      </FormSection>
    </RecordFormModal>
  );
};

export const DemoReportModal: React.FC<DemoReportModalProps> = ({
  demo,
  companyId,
  onOpenChange,
  onSaved,
}) =>
  demo ? (
    <DemoReportFormBody
      key={demo.demoId}
      demo={demo}
      companyId={companyId}
      onOpenChange={onOpenChange}
      onSaved={onSaved}
    />
  ) : null;
