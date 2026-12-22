export type WaytoneAuthRole =
  | "ceo"
  | "marketing_manager"
  | "academic_counsellor"
  | "demo_mentor";

export interface AuthenticatedStaffSession {
  readonly userId: string;
  readonly email: string;
  readonly fullName: string;
  readonly phone: string;
  readonly companyId: string;
  readonly membershipId: string | null;
  readonly role: WaytoneAuthRole;
  readonly roleLabel: string;
  readonly isPlatformAdmin: boolean;
  readonly accountStatus: "active" | "inactive" | "suspended";
}

export interface StaffAccountRecord {
  readonly userId: string;
  readonly membershipId: string;
  readonly fullName: string;
  readonly email: string;
  readonly phone: string;
  readonly role: WaytoneAuthRole;
  readonly roleName: string;
  readonly teamName: string;
  readonly reportingManagerId: string | null;
  readonly reportingManagerName: string;
  readonly accountStatus: "active" | "inactive" | "suspended";
  readonly lastLoginAt: string | null;
  readonly createdAt: string;
}

export interface StaffAccountAuditRecord {
  readonly id: string;
  readonly action: string;
  readonly actorId: string | null;
  readonly actorName: string;
  readonly targetUserId: string | null;
  readonly targetUserName: string;
  readonly details: Record<string, unknown>;
  readonly createdAt: string;
}

export interface CrmFaqRecord {
  readonly id: string;
  readonly companyId: string;
  readonly category: string;
  readonly question: string;
  readonly answer: string;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export type DemoSessionStatus =
  | "Not Started"
  | "Scheduled"
  | "In Progress"
  | "Completed"
  | "Rescheduled"
  | "Cancelled"
  | "Student Absent"
  | "Attended"
  | "No Show";

export interface CrmDemoBookingRecord {
  readonly demoId: string;
  readonly leadId: string;
  readonly studentId: string | null;
  readonly mentorId: string;
  readonly mentorName: string;
  readonly counsellorId: string | null;
  readonly counsellorName: string;
  readonly studentName: string;
  readonly parentName: string;
  readonly primaryPhone: string;
  readonly courseInterested: string;
  readonly assignedDate: string;
  readonly scheduledDate: string;
  readonly scheduledTime: string;
  readonly status: DemoSessionStatus;
  readonly admissionStatus: "Confirmed" | "Lost" | "Pending";
  readonly notes: string;
  readonly hasReport: boolean;
}

export interface CrmDemoReportInput {
  demoId: string;
  studentName: string;
  parentName: string;
  demoDate: string;
  demoStatus: DemoSessionStatus;
  studentParticipation: string;
  learningLevel: string;
  speakingConfidence: string;
  studentResponse: string;
  parentFeedback: string;
  mentorRemarks: string;
  admissionRecommendation: string;
  nextFollowupRequirement: string;
}

export interface CrmDemoReportRecord extends CrmDemoReportInput {
  readonly id: string;
  readonly companyId: string;
  readonly submittedBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CrmDemoReportHistoryRecord {
  readonly id: string;
  readonly reportId: string;
  readonly demoId: string;
  readonly versionNumber: number;
  readonly snapshot: {
    readonly demoDate: string;
    readonly demoStatus: string;
    readonly studentParticipation: string;
    readonly learningLevel: string;
    readonly speakingConfidence: string;
    readonly studentResponse: string;
    readonly parentFeedback: string;
    readonly mentorRemarks: string;
    readonly admissionRecommendation: string;
    readonly nextFollowupRequirement: string;
  };
  readonly editedBy: string | null;
  readonly recordedAt: string;
}

export interface CrmDemoStatusHistoryRecord {
  readonly id: string;
  readonly demoId: string;
  readonly fromStatus: string | null;
  readonly toStatus: string;
  readonly changedBy: string | null;
  readonly changedAt: string;
  readonly notes: string;
}

export type DemoLeaderboardPeriod = "weekly" | "monthly" | "all_time";

export interface CrmDemoMentorLeaderboardEntry {
  readonly rank: number;
  readonly userId: string;
  readonly mentorName: string;
  readonly completedDemos: number;
  readonly admissionsWon: number;
  readonly totalPoints: number;
}

export interface CrmPointTransactionRecord {
  readonly id: string;
  readonly membershipId: string;
  readonly staffName: string;
  readonly pointCategory: "Task" | "Counsellor" | "DemoMentor";
  readonly transactionType: "Earned" | "Deduction" | "Adjustment" | "Bonus Points" | "Reversal";
  readonly points: number;
  readonly status: "Pending" | "Approved" | "Rejected" | "Reversed";
  readonly reason: string;
  readonly demoId: string | null;
  readonly studentId: string | null;
  readonly mentorId: string | null;
  readonly admissionId: string | null;
  readonly leadId: string | null;
  readonly createdAt: string;
}

export interface CrmLeaderboardEntry {
  readonly membershipId: string;
  readonly userId: string;
  readonly fullName: string;
  readonly roleName: string;
  readonly counsellorPoints: number;
  readonly demoMentorPoints: number;
  readonly totalPoints: number;
}

export type CrmScoreboardPeriod = "live" | "yesterday" | "week" | "month";

export interface CrmScoreboardEntry {
  readonly rank: number;
  readonly membershipId: string;
  readonly userId: string;
  readonly fullName: string;
  readonly roleName: string;
  readonly demosCount: number;
  readonly admissionsCount: number;
  readonly counsellorPoints: number;
  readonly demoMentorPoints: number;
  readonly totalPoints: number;
}

export type CounsellorReportPeriod = "day" | "week" | "month" | "total" | "custom";

export type MarketingDateFilterPreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "this_month"
  | "custom";

export interface CrmTeamMemberRecord {
  readonly id: string;
  readonly companyId: string;
  readonly managerUserId: string;
  readonly memberUserId: string;
  readonly isActive: boolean;
}

export interface CrmLeadCounsellorRecord {
  readonly id: string;
  readonly leadId: string;
  readonly counsellorUserId: string;
  readonly counsellorName: string;
  readonly assignmentRole: "Primary" | "Supporting";
  readonly assignedAt: string;
}

export interface CrmWorkAssignmentAssigneeRecord {
  readonly id: string;
  readonly assignmentId: string;
  readonly assigneeUserId: string;
  readonly assigneeName: string;
  readonly progressStatus: "Pending" | "In Progress" | "Completed" | "Reviewed";
  readonly completionNotes: string;
  readonly completedAt: string | null;
}

export interface CrmWorkAssignmentRecord {
  readonly id: string;
  readonly companyId: string;
  readonly leadId: string | null;
  readonly title: string;
  readonly instructions: string;
  readonly priority: "Low" | "Medium" | "High" | "Urgent";
  readonly dueDate: string | null;
  readonly status: "Pending" | "In Progress" | "Completed" | "Reviewed" | "Cancelled";
  readonly createdBy: string | null;
  readonly reviewNotes: string;
  readonly reviewedAt: string | null;
  readonly createdAt: string;
  readonly assignees: CrmWorkAssignmentAssigneeRecord[];
}

export interface CrmCallLogRecord {
  readonly id: string;
  readonly leadId: string;
  readonly employeeId: string;
  readonly employeeName: string;
  readonly interactionDate: string;
  readonly outcome: string;
  readonly notes: string;
}

export interface CrmAvailableUnassignedLead {
  readonly leadId: string;
  readonly leadName: string;
  readonly parentName: string;
  readonly phone: string;
  readonly studentName: string;
  readonly gradeClass: string;
  readonly courseInterested: string;
  readonly sourceName: string;
  readonly stageName: string;
  readonly priority: string;
  readonly notes: string;
  readonly createdAt: string;
}

export interface CrmPackageOption {
  readonly id: string;
  readonly name: string;
  readonly defaultAmount: number;
  readonly description: string;
}

export type CrmAdmissionPaymentMode = "Cash" | "UPI" | "Bank Transfer" | "Other";

export interface CrmAdmissionRecord {
  readonly id: string;
  readonly leadId: string;
  readonly counsellorId: string | null;
  readonly counsellorName: string;
  readonly studentName: string;
  readonly parentName: string;
  readonly packageName: string;
  readonly packageAmount: number;
  readonly paidAmount: number;
  readonly balanceAmount: number;
  readonly paymentDate: string;
  readonly paymentMode: CrmAdmissionPaymentMode;
  readonly transactionReference: string;
  readonly admissionNotes: string;
  readonly confirmedAt: string;
}

export interface CrmFaqQuestionRecord {
  readonly id: string;
  readonly askedBy: string;
  readonly askedByName: string;
  readonly category: string;
  readonly question: string;
  readonly details: string;
  readonly status: "Submitted" | "Under Review" | "Answered" | "Closed";
  readonly answerText: string;
  readonly answeredBy: string | null;
  readonly answeredAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CrmLeadAcquisitionCostRecord {
  readonly id: string;
  readonly leadId: string;
  readonly costAmount: number;
  readonly costCategory: string;
  readonly costDescription: string;
  readonly recordedDate: string;
  readonly recordedBy: string | null;
  readonly recordedByName: string;
  readonly updatedByName: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CrmLeadCostAuditRecord {
  readonly id: string;
  readonly costId: string;
  readonly leadId: string;
  readonly action: "Created" | "Updated";
  readonly oldValues: Record<string, unknown> | null;
  readonly newValues: Record<string, unknown>;
  readonly changedByName: string;
  readonly changedAt: string;
}

export interface CrmSourcePerformanceRow {
  readonly sourceName: string;
  readonly totalLeads: number;
  readonly connectedLeads: number;
  readonly demoCompleted: number;
  readonly admissionWon: number;
  readonly lostLeads: number;
  readonly closingRate: number;
  readonly recordedCostCount: number;
  readonly totalRecordedCost: number | null;
  readonly avgCostPerAdmission: number | null;
}

export interface CrmLeadDeleteRequestRecord {
  readonly id: string;
  readonly companyId: string;
  readonly leadId: string | null;
  readonly leadName: string;
  readonly leadPhone: string;
  readonly leadStage: string;
  readonly requestedBy: string | null;
  readonly requestedByName: string;
  readonly requesterRole: string;
  readonly reason: string;
  readonly status: "Pending" | "Approved" | "Rejected";
  readonly reviewedBy: string | null;
  readonly reviewedByName: string;
  readonly reviewNotes: string;
  readonly reviewedAt: string | null;
  readonly createdAt: string;
}

export interface CrmAvailableDemoBookedStudent {
  readonly leadId: string;
  readonly studentId: string | null;
  readonly counsellorId: string | null;
  readonly counsellorName: string;
  readonly studentName: string;
  readonly parentName: string;
  readonly primaryPhone: string;
  readonly courseInterested: string;
  readonly priority: string;
  readonly enquiryDate: string;
  readonly createdAt: string;
  readonly notes: string;
}

export type MarketingCampaignStatus = "Active" | "Inactive";

export type MarketingCampaignTypePreset =
  | "Lead / Admission"
  | "Followers Increase"
  | "Branding"
  | string;

export interface MarketingCampaignAimItem {
  readonly id: string;
  readonly aimType: string;
  readonly aim: string;
  readonly sourceId?: string | null;
  readonly sourceName?: string;
}

export interface MarketingCampaignAimReportUpdate {
  readonly aimId: string;
  readonly aimType: string;
  readonly count: number;
}

export interface CrmMarketingCampaignRecord {
  readonly id: string;
  readonly companyId: string;
  readonly campaignName: string;
  readonly campaignType: string;
  readonly sourceId: string | null;
  readonly sourceName: string;
  readonly status: MarketingCampaignStatus;
  readonly startingDate: string;
  readonly endingDate: string | null;
  readonly budget: number;
  readonly spendingLimit: number | null;
  readonly numericalGoal: number | null;
  readonly targetRoi: number;
  readonly objective: string;
  readonly aim: string;
  readonly aimType: string;
  readonly additionalAims: readonly MarketingCampaignAimItem[];
  readonly responsibleUserId: string | null;
  readonly responsibleName: string;
  readonly amountSpent: number;
  readonly dataCollectedManual: number;
  readonly revenueGenerated: number;
  readonly createdBy: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CrmMarketingCampaignReportRecord {
  readonly id: string;
  readonly companyId: string;
  readonly campaignId: string;
  readonly reportDate: string;
  readonly dataCollected: number;
  readonly amountSpent: number;
  readonly revenueGenerated: number;
  readonly roi: number;
  readonly notes: string;
  readonly aimUpdates: readonly MarketingCampaignAimReportUpdate[];
  readonly recordedBy: string | null;
  readonly recordedByName: string;
  readonly createdAt: string;
}
