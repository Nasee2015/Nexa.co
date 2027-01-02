export const WAYTONE_CRM_STAGE_NAMES = [
  "New Enquiry",
  "Follow-up",
  "Demo Booked",
  "Demo Completed",
  "Interest",
  "Switch Off",
  "Busy",
  "Call Not Responding",
  "Call Not Attending",
  "Call in Vacation",
  "Admission",
  "Wrong Lead",
  "Not Interested",
  "Lost",
] as const;

export const WAYTONE_SUGGESTED_SOURCE_NAMES = [
  "Facebook Ads",
  "Instagram Ads",
  "Google Ads",
  "Website",
  "Referral",
  "Walk-in",
  "WhatsApp",
  "Personal Data Collection",
  "Friend Reference",
  "Direct Contact",
] as const;

export type WaytoneCrmStageName = (typeof WAYTONE_CRM_STAGE_NAMES)[number];

export type CrmLeadPriority =
  | "HOT"
  | "WARM"
  | "NORMAL"
  | "COLD"
  | "DEAD"
  | "Low"
  | "Medium"
  | "High"
  | "Urgent";
export type CrmLeadStatus = "Open" | "Won" | "Lost" | "Converted" | "Archived";
export type CrmFollowupType = "Call" | "WhatsApp" | "Meeting" | "Other";
export type CrmFollowupStatus =
  | "Scheduled"
  | "Completed"
  | "Missed"
  | "Rescheduled"
  | "Cancelled";
export type CrmAssignmentType =
  | "Manual"
  | "Round Robin"
  | "Workload"
  | "Reassignment"
  | "Auto Rule";

export type CrmRoleKey =
  | "super_admin"
  | "company_ceo"
  | "crm_manager"
  | "crm_employee";

export type CrmPermissionKey =
  | "view_all_leads"
  | "view_assigned_leads"
  | "create_lead"
  | "edit_lead"
  | "assign_lead"
  | "import_leads"
  | "export_leads"
  | "delete_lead"
  | "manage_sources"
  | "view_reports";

export interface CrmPipelineStage {
  readonly id: string;
  readonly companyId: string;
  readonly pipelineId: string;
  readonly name: string;
  readonly color: string;
  readonly probability: number;
  readonly sortOrder: number;
  readonly isWonStage: boolean;
  readonly isLostStage: boolean;
}

export interface CrmLeadSource {
  readonly id: string;
  readonly companyId: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly isLocked?: boolean;
  readonly allowedUserIds?: readonly string[];
  readonly createdAt: string;
}

export interface CrmDataSourceSummaryRow {
  readonly source: CrmLeadSource;
  readonly totalLeads: number;
  readonly assignedLeads: number;
  readonly unassignedLeads: number;
  readonly batchProtectedCount: number;
  readonly isLocked: boolean;
  readonly allowedUserIds: readonly string[];
}

export interface CrmEmployeeOption {
  readonly userId: string;
  readonly membershipId: string;
  readonly fullName: string;
  readonly designation: string;
}

export interface CrmLeadRecord {
  readonly id: string;
  readonly companyId: string;
  readonly contactId: string | null;
  readonly studentId: string | null;
  readonly leadName: string;
  readonly parentName: string;
  readonly primaryPhone: string;
  readonly normalizedPhone: string;
  readonly whatsappNumber: string;
  readonly email: string;
  readonly address: string;
  readonly place: string;
  readonly studentName: string;
  readonly gradeClass: string;
  readonly age: number | null;
  readonly gender: string;
  readonly courseInterested: string;
  readonly sourceId: string | null;
  readonly sourceName: string;
  readonly pipelineId: string;
  readonly stageId: string;
  readonly stageName: string;
  readonly assignedTo: string | null;
  readonly assignedToName: string;
  readonly priority: CrmLeadPriority;
  readonly status: CrmLeadStatus;
  readonly enquiryDate: string;
  readonly nextFollowupDate: string;
  readonly nextFollowupTime: string;
  readonly lastContactedAt?: string | null;
  readonly latestCallOutcome?: string;
  readonly enteredProcessing?: boolean;
  readonly notes: string;
  readonly lossReasonId: string | null;
  readonly lossReasonName: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CrmLeadFormInput {
  parentName: string;
  primaryPhone: string;
  whatsappNumber: string;
  email: string;
  address: string;
  place: string;
  studentName: string;
  gradeClass: string;
  age: string;
  gender: string;
  courseInterested: string;
  sourceId: string;
  enquiryDate: string;
  assignedTo: string;
  priority: CrmLeadPriority;
  stageId: string;
  nextFollowupDate: string;
  nextFollowupTime: string;
  notes: string;
}

export interface CrmFollowupItem {
  readonly id: string;
  readonly companyId: string;
  readonly leadId: string;
  readonly leadName: string;
  readonly parentName: string;
  readonly primaryPhone: string;
  readonly assignedTo: string | null;
  readonly assignedToName: string;
  readonly followupDate: string;
  readonly scheduledDate: string;
  readonly scheduledTime: string;
  readonly followupType: CrmFollowupType;
  readonly status: CrmFollowupStatus;
  readonly outcome: string;
  readonly notes: string;
  readonly completedAt: string | null;
  readonly createdAt: string;
}

export interface CrmInteractionItem {
  readonly id: string;
  readonly leadId: string;
  readonly employeeId: string | null;
  readonly employeeName: string;
  readonly interactionType: string;
  readonly interactionDate: string;
  readonly outcome: string;
  readonly notes: string;
}

export interface CrmStageHistoryItem {
  readonly id: string;
  readonly leadId: string;
  readonly fromStageName: string;
  readonly toStageName: string;
  readonly changedByName: string;
  readonly changedAt: string;
  readonly reason: string;
}

export interface CrmAssignmentHistoryItem {
  readonly id: string;
  readonly leadId: string;
  readonly assignedToName: string;
  readonly assignedByName: string;
  readonly assignmentType: CrmAssignmentType;
  readonly assignedAt: string;
  readonly reason: string;
}

export interface CrmImportJobRecord {
  readonly id: string;
  readonly fileName: string;
  readonly fileType: "csv" | "xlsx";
  readonly idempotencyKey: string;
  readonly totalRows: number;
  readonly importedCount: number;
  readonly skippedCount: number;
  readonly failedCount: number;
  readonly duplicateCount: number;
  readonly status: "Pending" | "Validated" | "Processing" | "Completed" | "Failed";
  readonly createdAt: string;
  readonly completedAt: string | null;
}

export interface CrmDashboardMetrics {
  readonly totalLeads: number;
  readonly newEnquiries: number;
  readonly contacted: number;
  readonly interested: number;
  readonly followupsDue: number;
  readonly demoBooked: number;
  readonly admissionsConverted: number;
  readonly lostLeads: number;
  readonly conversionRate: number;
  readonly sourceOverview: Array<{ sourceName: string; count: number }>;
  readonly pipelineOverview: Array<{ stageName: string; count: number; sortOrder: number }>;
  readonly employeePerformance: Array<{
    employeeId: string;
    employeeName: string;
    totalLeads: number;
    convertedLeads: number;
    conversionRate: number;
  }>;
  readonly recentActivities: Array<{
    id: string;
    action: string;
    description: string;
    createdAt: string;
  }>;
  readonly todaysFollowups: CrmFollowupItem[];
}

export interface CrmWorkspaceSnapshot {
  readonly schemaReady: boolean;
  readonly isAuthenticated: boolean;
  readonly statusMessage: string;
  readonly companyId: string | null;
  readonly currentUserId: string | null;
  readonly roleKey: CrmRoleKey;
  readonly stages: CrmPipelineStage[];
  readonly sources: CrmLeadSource[];
  readonly employees: CrmEmployeeOption[];
  readonly courses: string[];
  readonly lossReasons: Array<{ id: string; name: string }>;
  readonly leads: CrmLeadRecord[];
  readonly followups: CrmFollowupItem[];
  readonly importJobs: CrmImportJobRecord[];
  readonly metrics: CrmDashboardMetrics;
}

export type CrmMappableFieldKey =
  | "parentName"
  | "primaryPhone"
  | "whatsappNumber"
  | "email"
  | "address"
  | "place"
  | "studentName"
  | "gradeClass"
  | "age"
  | "gender"
  | "courseInterested"
  | "leadSource"
  | "enquiryDate"
  | "assignedEmployee"
  | "priority"
  | "notes";

export type CrmImportColumnMapping = Record<string, CrmMappableFieldKey | "">;

export interface CrmDuplicateMatch {
  readonly leadId: string;
  readonly leadName: string;
  readonly primaryPhone: string;
  readonly studentName: string;
  readonly matchReason: string;
  readonly matchSource?: "lead" | "already_admission" | "current_student";
}

export interface CrmMappedLeadRow {
  readonly parentName: string;
  readonly primaryPhone: string;
  readonly whatsappNumber: string;
  readonly email: string;
  readonly address: string;
  readonly place: string;
  readonly studentName: string;
  readonly gradeClass: string;
  readonly age: string;
  readonly gender: string;
  readonly courseInterested: string;
  readonly leadSource: string;
  readonly enquiryDate: string;
  readonly assignedEmployee: string;
  readonly priority: CrmLeadPriority;
  readonly notes: string;
}

export interface CrmEvaluatedImportRow {
  readonly rowNumber: number;
  readonly raw: Record<string, string>;
  readonly mapped: CrmMappedLeadRow;
  readonly validationErrors: string[];
  readonly inFileDuplicateOfRow: number | null;
  readonly existingDuplicateMatches: CrmDuplicateMatch[];
  readonly bucket: "new" | "duplicate" | "invalid";
  readonly duplicateResolution: "import_as_new_enquiry" | "skip";
}

export interface CrmBatchImportResult {
  readonly jobId: string | null;
  readonly duplicateRetryBlocked: boolean;
  readonly totalRows: number;
  readonly importedCount: number;
  readonly skippedCount: number;
  readonly failedCount: number;
  readonly duplicateCount: number;
  readonly errorRows: Array<{ rowNumber: number; reason: string; raw: Record<string, string> }>;
}

export type TeamChatMessageType = "report_issue" | "request_feature";
export type TeamChatStatus = "Open" | "In Review" | "Resolved";

export interface TeamChatMessageRecord {
  readonly id: string;
  readonly companyId: string;
  readonly senderId: string | null;
  readonly senderName: string;
  readonly senderRole: string;
  readonly messageType: TeamChatMessageType;
  readonly messageText: string;
  readonly status: TeamChatStatus;
  readonly createdAt: string;
}

export interface CrmAdmissionPhoneReference {
  readonly id?: string;
  readonly phone: string;
  readonly studentName?: string;
  readonly sourceLabel?: string;
  readonly kind: "already_admission" | "current_student" | "admission_won";
}

export interface CrmCurrentStudentRecord {
  readonly id: string;
  readonly companyId: string;
  readonly contactId: string | null;
  readonly studentName: string;
  readonly parentName: string;
  readonly phone: string;
  readonly normalizedPhone: string;
  readonly gradeClass: string;
  readonly status: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CrmUnifiedStudentEntry {
  readonly key: string;
  readonly kind: "new_admission" | "already_admission" | "current_student";
  readonly studentName: string;
  readonly parentName: string;
  readonly phone: string;
  readonly normalizedPhone: string;
  readonly courseOrClass: string;
  readonly admissionDate: string;
  readonly counsellorName: string;
  readonly packageAmount: number;
  readonly discountAmount: number;
  readonly feesPaid: number;
  readonly balanceAmount: number;
  readonly paymentMode: string;
  readonly notes: string;
  readonly leadId?: string;
  readonly admissionId?: string;
  readonly invoiceNumber?: string;
  readonly sourceTableId?: string;
}

export interface CrmEvaluatedAdmissionImportRow {
  readonly rowNumber: number;
  readonly raw: Record<string, string>;
  readonly phone: string;
  readonly normalizedPhone: string;
  readonly studentName: string;
  readonly parentName: string;
  readonly courseOrBatch: string;
  readonly gradeClass: string;
  readonly feesPaid: string;
  readonly notes: string;
  readonly bucket: "new" | "duplicate" | "invalid";
  readonly validationErrors: string[];
  readonly duplicateReason: string;
}
