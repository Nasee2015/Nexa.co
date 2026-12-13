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
  readonly accountStatus: "active" | "inactive" | "suspended";
  readonly lastLoginAt: string | null;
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
  readonly scheduledDate: string;
  readonly scheduledTime: string;
  readonly status:
    | "Scheduled"
    | "Attended"
    | "Completed"
    | "No Show"
    | "Cancelled"
    | "Rescheduled";
  readonly notes: string;
  readonly hasReport: boolean;
}

export interface CrmDemoReportInput {
  demoId: string;
  studentName: string;
  parentName: string;
  demoDate: string;
  demoStatus: CrmDemoBookingRecord["status"];
  studentParticipation: string;
  learningLevel: string;
  parentFeedback: string;
  mentorRemarks: string;
  admissionRecommendation: string;
  nextFollowupRequirement: string;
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
