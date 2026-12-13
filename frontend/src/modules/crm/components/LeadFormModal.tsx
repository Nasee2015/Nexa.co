import * as React from "react";
import {
  ConfirmationAlert,
  DatePickerField,
  EmailInputField,
  FormSection,
  NumberInputField,
  PhoneInputField,
  RecordFormModal,
  SelectField,
  TextareaField,
  TextInputField,
} from "@/components";
import { toast } from "@/hooks";
import {
  createWaytoneLead,
  resolveSourceSelectionToId,
  updateWaytoneLead,
} from "@/services";
import { CUSTOM_SOURCE_VALUE, LeadSourceSelectField } from "./LeadSourceSelectField";
import type {
  CrmEmployeeOption,
  CrmLeadFormInput,
  CrmLeadPriority,
  CrmLeadRecord,
  CrmLeadSource,
  CrmPipelineStage,
} from "@/types";
import {
  findDuplicateLeadsInMemory,
  normalizeErrorMessage,
  validateEmail,
  validateNumberRange,
  validatePhone,
  validateRecordFields,
  validateRequired,
} from "@/utils";

export interface LeadFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "add" | "edit";
  companyId: string | null;
  initialLead?: CrmLeadRecord | null;
  existingLeads: readonly CrmLeadRecord[];
  stages: readonly CrmPipelineStage[];
  sources: readonly CrmLeadSource[];
  employees: readonly CrmEmployeeOption[];
  courses: readonly string[];
  onSaved: (createdOrUpdatedLeadId?: string) => void;
}

function buildInitialValues(
  lead: CrmLeadRecord | null | undefined,
  defaultStageId: string,
): CrmLeadFormInput {
  if (!lead) {
    return {
      parentName: "",
      primaryPhone: "",
      whatsappNumber: "",
      email: "",
      address: "",
      place: "",
      studentName: "",
      gradeClass: "",
      age: "",
      gender: "",
      courseInterested: "",
      sourceId: "",
      enquiryDate: new Date().toISOString().slice(0, 10),
      assignedTo: "",
      priority: "Medium",
      stageId: defaultStageId,
      nextFollowupDate: "",
      nextFollowupTime: "",
      notes: "",
    };
  }

  return {
    parentName: lead.parentName,
    primaryPhone: lead.primaryPhone,
    whatsappNumber: lead.whatsappNumber,
    email: lead.email,
    address: lead.address,
    place: lead.place,
    studentName: lead.studentName,
    gradeClass: lead.gradeClass,
    age: lead.age !== null ? String(lead.age) : "",
    gender: lead.gender,
    courseInterested: lead.courseInterested,
    sourceId: lead.sourceId ?? "",
    enquiryDate: lead.enquiryDate,
    assignedTo: lead.assignedTo ?? "",
    priority: lead.priority,
    stageId: lead.stageId,
    nextFollowupDate: lead.nextFollowupDate,
    nextFollowupTime: lead.nextFollowupTime,
    notes: lead.notes,
  };
}

const LeadFormModalInstance: React.FC<LeadFormModalProps> = ({
  open,
  onOpenChange,
  mode,
  companyId,
  initialLead,
  existingLeads,
  stages,
  sources,
  employees,
  onSaved,
}) => {
  const defaultStageId = stages[0]?.id ?? "";
  const [values, setValues] = React.useState<CrmLeadFormInput>(() =>
    buildInitialValues(initialLead, defaultStageId),
  );
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string | null>>({});
  const [customSourceName, setCustomSourceName] = React.useState("");
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const duplicateMatches = React.useMemo(() => {
    const candidates = initialLead
      ? existingLeads.filter((l) => l.id !== initialLead.id)
      : existingLeads;
    return findDuplicateLeadsInMemory(candidates, values.primaryPhone, values.email);
  }, [existingLeads, initialLead, values.email, values.primaryPhone]);

  const handleSubmit = async () => {
    if (isSubmitting) {
      return;
    }

    const errors = validateRecordFields(
      {
        parentName: values.parentName,
        primaryPhone: values.primaryPhone,
        email: values.email,
        studentName: values.studentName,
        courseInterested: values.courseInterested,
        age: values.age,
      },
      {
        parentName: [validateRequired("Parent Name")],
        primaryPhone: [validateRequired("Primary Phone Number"), validatePhone("Primary Phone Number")],
        email: [validateEmail("Email")],
        studentName: [validateRequired("Student Name")],
        courseInterested: [validateRequired("Course Interested")],
        age: [validateNumberRange("Age", { min: 1, max: 100 })],
      },
    );

    const nextErrors: Record<string, string | null> = { ...errors };
    if (values.sourceId === CUSTOM_SOURCE_VALUE && !customSourceName.trim()) {
      nextErrors.sourceId = "Please enter the custom lead source name.";
    }

    setFieldErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      return;
    }

    if (!companyId) {
      setSubmitError(
        "Database company workspace is not active. Sign in after running CRM migrations to store leads in Supabase.",
      );
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const resolvedSourceId = values.sourceId
        ? await resolveSourceSelectionToId(companyId, values.sourceId, customSourceName)
        : "";
      const payload: CrmLeadFormInput = {
        ...values,
        sourceId: resolvedSourceId,
      };

      if (mode === "edit" && initialLead) {
        await updateWaytoneLead(companyId, initialLead, payload);
        toast.success("Lead updated cleanly");
        onOpenChange(false);
        onSaved(initialLead.id);
      } else {
        const createdId = await createWaytoneLead(companyId, payload);
        toast.success("New lead created and logged in CRM");
        onOpenChange(false);
        onSaved(createdId);
      }
    } catch (err) {
      setSubmitError(normalizeErrorMessage(err, "Unable to save lead."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <RecordFormModal
      open={open}
      onOpenChange={onOpenChange}
      mode={mode}
      title={mode === "add" ? "Add New Lead" : `Edit Lead: ${initialLead?.studentName ?? ""}`}
      description="Capture parent contact details, child profile, course interest, assignment, and follow-up schedule."
      submitLabel={mode === "add" ? "Save Lead" : "Save Changes"}
      isSubmitting={isSubmitting}
      errorMessage={submitError}
      onSubmit={() => {
        void handleSubmit();
      }}
      sizeClassName="sm:max-w-2xl md:max-w-3xl"
    >
      {duplicateMatches.length > 0 ? (
        <ConfirmationAlert
          tone="warning"
          title={`Possible Existing Parent/Lead Match (${duplicateMatches.length})`}
          description={`Matched ${duplicateMatches[0].leadName} (${duplicateMatches[0].matchReason}). Multiple children and course enquiries can still share the same parent phone number.`}
        />
      ) : null}

      <FormSection title="Parent / Contact Details" columns={2}>
        <TextInputField
          id="crm-parent-name"
          label="Parent Name"
          required
          value={values.parentName}
          onChange={(val) => setValues((p) => ({ ...p, parentName: val }))}
          error={fieldErrors.parentName}
          placeholder="Parent / Guardian full name"
        />
        <PhoneInputField
          id="crm-primary-phone"
          label="Primary Phone Number"
          required
          value={values.primaryPhone}
          onChange={(val) => setValues((p) => ({ ...p, primaryPhone: val }))}
          error={fieldErrors.primaryPhone}
        />
        <PhoneInputField
          id="crm-whatsapp"
          label="WhatsApp Number"
          value={values.whatsappNumber}
          onChange={(val) => setValues((p) => ({ ...p, whatsappNumber: val }))}
        />
        <EmailInputField
          id="crm-email"
          label="Email (Optional)"
          value={values.email}
          onChange={(val) => setValues((p) => ({ ...p, email: val }))}
          error={fieldErrors.email}
        />
        <TextInputField
          id="crm-place"
          label="Place"
          value={values.place}
          onChange={(val) => setValues((p) => ({ ...p, place: val }))}
          placeholder="Town / City / Area"
        />
        <TextInputField
          id="crm-address"
          label="Address"
          value={values.address}
          onChange={(val) => setValues((p) => ({ ...p, address: val }))}
          placeholder="Street / House address"
        />
      </FormSection>

      <FormSection title="Student Details" columns={2}>
        <TextInputField
          id="crm-student-name"
          label="Student Name"
          required
          value={values.studentName}
          onChange={(val) => setValues((p) => ({ ...p, studentName: val }))}
          error={fieldErrors.studentName}
          placeholder="Child / Student full name"
        />
        <TextInputField
          id="crm-grade-class"
          label="Class / Grade"
          value={values.gradeClass}
          onChange={(val) => setValues((p) => ({ ...p, gradeClass: val }))}
          placeholder="e.g., Grade 7, Plus Two"
        />
        <NumberInputField
          id="crm-age"
          label="Age (Optional)"
          min={1}
          max={100}
          value={values.age}
          onChange={(val) => setValues((p) => ({ ...p, age: val }))}
          error={fieldErrors.age}
        />
        <SelectField
          id="crm-gender"
          label="Gender (Optional)"
          value={values.gender}
          onChange={(val) => setValues((p) => ({ ...p, gender: val }))}
          options={[
            { value: "Female", label: "Female" },
            { value: "Male", label: "Male" },
            { value: "Other", label: "Other" },
            { value: "Prefer not to say", label: "Prefer not to say" },
          ]}
          placeholder="Select gender..."
        />
      </FormSection>

      <FormSection title="Enquiry Details" columns={2}>
        <TextInputField
          id="crm-course"
          label="Course Interested"
          required
          value={values.courseInterested}
          onChange={(val) => setValues((p) => ({ ...p, courseInterested: val }))}
          error={fieldErrors.courseInterested}
          placeholder="Enter course or skill program..."
        />
        <LeadSourceSelectField
          id="crm-source"
          label="Lead Source"
          value={values.sourceId}
          customSourceName={customSourceName}
          sources={sources}
          onSourceChange={(val) => setValues((p) => ({ ...p, sourceId: val }))}
          onCustomSourceNameChange={setCustomSourceName}
          error={fieldErrors.sourceId}
          placeholder="Select lead source..."
        />
        <DatePickerField
          id="crm-enquiry-date"
          label="Enquiry Date"
          value={values.enquiryDate}
          onChange={(val) => setValues((p) => ({ ...p, enquiryDate: val }))}
        />
        <SelectField
          id="crm-assigned-to"
          label="Assigned Employee"
          value={values.assignedTo}
          onChange={(val) => setValues((p) => ({ ...p, assignedTo: val }))}
          options={employees.map((emp) => ({ value: emp.userId, label: emp.fullName }))}
          placeholder={employees.length > 0 ? "Unassigned" : "No team members loaded"}
        />
        <SelectField
          id="crm-priority"
          label="Lead Priority"
          value={values.priority}
          onChange={(val) =>
            setValues((p) => ({ ...p, priority: val as CrmLeadPriority }))
          }
          options={[
            { value: "Low", label: "Low" },
            { value: "Medium", label: "Medium" },
            { value: "High", label: "High" },
            { value: "Urgent", label: "Urgent" },
          ]}
        />
        <SelectField
          id="crm-stage"
          label="Pipeline Stage / Status"
          value={values.stageId}
          onChange={(val) => setValues((p) => ({ ...p, stageId: val }))}
          options={stages.map((stage) => ({ value: stage.id, label: stage.name }))}
          placeholder={stages.length > 0 ? "Select stage..." : "Default: New Enquiry"}
        />
        <DatePickerField
          id="crm-followup-date"
          label="Next Follow-up Date"
          value={values.nextFollowupDate}
          onChange={(val) => setValues((p) => ({ ...p, nextFollowupDate: val }))}
        />
        <TextInputField
          id="crm-followup-time"
          label="Next Follow-up Time"
          value={values.nextFollowupTime}
          onChange={(val) => setValues((p) => ({ ...p, nextFollowupTime: val }))}
          placeholder="e.g., 10:30 AM"
        />
        <TextareaField
          id="crm-notes"
          label="Notes"
          value={values.notes}
          onChange={(val) => setValues((p) => ({ ...p, notes: val }))}
          className="sm:col-span-2"
          placeholder="Counselling remarks, child interests, preferred batch timing..."
        />
      </FormSection>
    </RecordFormModal>
  );
};

export const LeadFormModal: React.FC<LeadFormModalProps> = (props) =>
  props.open ? (
    <LeadFormModalInstance
      key={`${props.mode}-${props.initialLead?.id ?? "new"}`}
      {...props}
    />
  ) : null;
