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
import { toast, useAuth } from "@/hooks";
import {
  createWaytoneLead,
  resolveSourceSelectionToId,
  updateWaytoneLead,
} from "@/services";
import { CUSTOM_SOURCE_VALUE, LeadSourceSelectField } from "./LeadSourceSelectField";
import {
  WAYTONE_CRM_STAGE_NAMES,
  type CrmEmployeeOption,
  type CrmLeadFormInput,
  type CrmLeadPriority,
  type CrmLeadRecord,
  type CrmLeadSource,
  type CrmPipelineStage,
} from "@/types";
import {
  findDuplicateLeadsInMemory,
  formatLeadStatusOptionLabel,
  getTodayIstIso,
  isLeadEligibleForLostStage,
  normalizeErrorMessage,
  resolveDefaultDirectContactSourceValue,
  resolveLeadCanonicalStage,
  shouldHideNotInterestedOption,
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
  defaultSourceId: string,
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
      sourceId: defaultSourceId,
      enquiryDate: getTodayIstIso(),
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
    stageId: defaultStageId,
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
  const { session } = useAuth();

  const stageOptions = React.useMemo(() => {
    const canonicalLower = new Set(WAYTONE_CRM_STAGE_NAMES.map((s) => s.toLowerCase()));
    const allowLost = mode === "edit" && Boolean(initialLead) && isLeadEligibleForLostStage(initialLead ?? {});
    const hideNotInterested =
      mode === "edit" && Boolean(initialLead) && shouldHideNotInterestedOption(initialLead ?? {});
    const sorted = [...stages]
      .filter((s) => {
        const lower = s.name.trim().toLowerCase();
        if (!canonicalLower.has(lower)) return false;
        if ((lower === "lost" || s.isLostStage) && !allowLost) return false;
        if (lower === "not interested" && hideNotInterested && initialLead?.stageName?.trim().toLowerCase() !== "not interested") {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const byLower = new Map(sorted.map((s) => [s.name.trim().toLowerCase(), s]));
    const items: Array<{ value: string; label: string }> = sorted.map((s) => ({
      value: s.id,
      label: formatLeadStatusOptionLabel(s.name),
    }));
    for (const canonical of WAYTONE_CRM_STAGE_NAMES) {
      if (canonical === "Lost" && !allowLost) continue;
      if (canonical === "Not Interested" && hideNotInterested && initialLead?.stageName?.trim().toLowerCase() !== "not interested") {
        continue;
      }
      if (!byLower.has(canonical.toLowerCase())) {
        items.push({ value: `name:${canonical}`, label: formatLeadStatusOptionLabel(canonical) });
      }
    }
    return items;
  }, [initialLead, mode, stages]);

  const employeeOptions = React.useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{ value: string; label: string }> = [];
    for (const emp of employees) {
      if (!seen.has(emp.userId)) {
        seen.add(emp.userId);
        items.push({ value: emp.userId, label: emp.fullName });
      }
    }
    if (session && session.membershipId && !seen.has(session.userId)) {
      items.push({ value: session.userId, label: `${session.fullName} (${session.roleLabel})` });
    }
    return items;
  }, [employees, session]);

  const defaultStageId = stageOptions[0]?.value ?? "name:New Enquiry";
  const initialCanonicalStageValue = React.useMemo(() => {
    if (!initialLead) return defaultStageId;
    const canonical = resolveLeadCanonicalStage(initialLead);
    const byCanonical = stageOptions.find(
      (opt) => opt.label.trim().toLowerCase() === canonical.toLowerCase(),
    );
    if (byCanonical) return byCanonical.value;
    const byId = stageOptions.find((opt) => opt.value === initialLead.stageId);
    return byId?.value ?? defaultStageId;
  }, [defaultStageId, initialLead, stageOptions]);

  const defaultDirectSource = React.useMemo(
    () => resolveDefaultDirectContactSourceValue(sources),
    [sources],
  );
  const [values, setValues] = React.useState<CrmLeadFormInput>(() =>
    buildInitialValues(initialLead, initialCanonicalStageValue, defaultDirectSource),
  );
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string | null>>({});
  const [customSourceName, setCustomSourceName] = React.useState("");
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const resolvedStageValue =
    values.stageId && stageOptions.some((o) => o.value === values.stageId)
      ? values.stageId
      : initialCanonicalStageValue;
  const resolvedSourceValue =
    values.sourceId || (mode === "add" ? defaultDirectSource : "");
  const resolvedStageLabelLower = (
    stageOptions.find((o) => o.value === resolvedStageValue)?.label ?? ""
  )
    .trim()
    .toLowerCase();
  const isClosedStageSelected =
    resolvedStageLabelLower === "not interested" ||
    resolvedStageLabelLower === "lost" ||
    resolvedStageLabelLower === "wrong lead" ||
    resolvedStageLabelLower === "wrong data" ||
    resolvedStageLabelLower === "call in vacation" ||
    resolvedStageLabelLower === "call in vacation / 3 month later" ||
    resolvedStageLabelLower === "3 month later";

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
    if (resolvedSourceValue === CUSTOM_SOURCE_VALUE && !customSourceName.trim()) {
      nextErrors.sourceId = "Please enter the custom lead source name.";
    }

    setFieldErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      const validationMsg = "Please complete all required fields cleanly before saving.";
      setSubmitError(validationMsg);
      toast.error(validationMsg);
      return;
    }

    if (!companyId) {
      const msg =
        "Database CRM workspace is not connected. Verify Supabase migrations and sign in to save leads.";
      setSubmitError(msg);
      toast.error(msg);
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const resolvedSourceId = resolvedSourceValue
        ? await resolveSourceSelectionToId(companyId, resolvedSourceValue, customSourceName)
        : "";
      const payload: CrmLeadFormInput = {
        ...values,
        stageId: resolvedStageValue,
        sourceId: resolvedSourceId,
        nextFollowupDate: isClosedStageSelected ? "" : values.nextFollowupDate,
        nextFollowupTime: isClosedStageSelected ? "" : values.nextFollowupTime,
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
      const msg = normalizeErrorMessage(err, "Unable to save lead.");
      setSubmitError(msg);
      toast.error(msg);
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
          companyId={companyId}
          value={resolvedSourceValue}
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
          options={employeeOptions}
          placeholder={employeeOptions.length > 0 ? "Unassigned" : "Unassigned (No staff in DB yet)"}
        />
        <SelectField
          id="crm-priority"
          label="Lead Priority"
          value={values.priority}
          onChange={(val) =>
            setValues((p) => ({ ...p, priority: val as CrmLeadPriority }))
          }
          options={[
            { value: "HOT", label: "Hot" },
            { value: "WARM", label: "Warm" },
            { value: "NORMAL", label: "Normal" },
            { value: "COLD", label: "Cold" },
            { value: "DEAD", label: "Dead" },
            { value: "Low", label: "Low" },
            { value: "Medium", label: "Medium" },
            { value: "High", label: "High" },
            { value: "Urgent", label: "Urgent" },
          ]}
        />
        <SelectField
          id="crm-stage"
          label="Pipeline Stage / Status"
          value={resolvedStageValue}
          onChange={(val) => setValues((p) => ({ ...p, stageId: val }))}
          options={stageOptions}
          placeholder="Select stage..."
        />
        {!isClosedStageSelected ? (
          <>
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
          </>
        ) : null}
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
