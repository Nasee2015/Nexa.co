export type LeadPriority = "Low" | "Medium" | "High" | "Urgent"

export type LeadStatus = "Open" | "Won" | "Lost" | "Converted" | "Archived"

export type ContactType =
  | "Individual"
  | "Parent"
  | "Guardian"
  | "Corporate"
  | "Partner"
  | "Decision Maker"
  | "Other"

export type AssignmentStrategy = "Manual" | "Round Robin" | "Workload"

export type AssignmentType =
  | "Manual"
  | "Round Robin"
  | "Workload"
  | "Reassignment"
  | "Auto Rule"

export type FollowupType =
  | "Call"
  | "Email"
  | "Meeting"
  | "Demo"
  | "Counselling"
  | "WhatsApp"
  | "Site Visit"
  | "Other"

export type FollowupStatus =
  | "Scheduled"
  | "Completed"
  | "Missed"
  | "Rescheduled"
  | "Cancelled"

export type InteractionType =
  | "Call"
  | "Email"
  | "Meeting"
  | "Demo"
  | "Counselling"
  | "Note"
  | "WhatsApp"
  | "Other"

export type ConversionTargetType =
  | "StudentAdmission"
  | "BusinessClient"
  | "Project"

export interface CrmStaffMember {
  id: string
  companyId: string
  name: string
  role: string
  isAvailable: boolean
  isActiveMember: boolean
}

export interface ContactRecord {
  id: string
  companyId: string
  contactName: string
  phone: string
  normalizedPhone: string
  email: string
  contactType: ContactType
  address: string
  createdAt: string
  updatedAt: string
}

export interface LeadSourceRecord {
  id: string
  companyId: string
  name: string
  isActive: boolean
  createdAt: string
}

export interface PipelineRecord {
  id: string
  companyId: string
  name: string
  description: string
  isDefault: boolean
  isActive: boolean
  createdAt: string
}

export interface PipelineStageRecord {
  id: string
  companyId: string
  pipelineId: string
  name: string
  color: string
  probability: number
  sortOrder: number
  isWonStage: boolean
  isLostStage: boolean
  createdAt: string
}

export interface LeadRecord {
  id: string
  companyId: string
  leadName: string
  email: string
  phone: string
  normalizedPhone: string
  sourceId: string | null
  pipelineId: string
  stageId: string
  assignedTo: string | null
  priority: LeadPriority
  status: LeadStatus
  notes: string
  contactId?: string | null
  createdAt: string
  updatedAt: string
}

export interface LeadAssignmentRecord {
  id: string
  companyId: string
  leadId: string
  assignedTo: string
  assignedBy: string
  assignmentType: AssignmentType
  assignedAt: string
  reason: string
}

export interface LeadFollowupRecord {
  id: string
  companyId: string
  leadId: string
  assignedTo: string | null
  followupDate: string
  followupType: FollowupType
  status: FollowupStatus
  outcome: string
  notes: string
  escalatedToManager: boolean
  completedAt: string | null
  createdBy: string
  createdAt: string
}

export interface LeadInteractionRecord {
  id: string
  companyId: string
  leadId: string
  employeeId: string
  interactionType: InteractionType
  interactionDate: string
  outcome: string
  notes: string
  createdAt: string
}

export interface LeadStageHistoryRecord {
  id: string
  companyId: string
  leadId: string
  fromStageId: string | null
  toStageId: string
  changedBy: string
  changedAt: string
  reason: string
}

export interface LeadAssignmentRuleRecord {
  id: string
  companyId: string
  name: string
  strategy: AssignmentStrategy
  roundRobinCursor: number
  maxActiveLeadsPerUser: number | null
  respectAvailability: boolean
  isActive: boolean
}

export interface LeadConversionRecord {
  id: string
  companyId: string
  leadId: string
  targetType: ConversionTargetType
  targetRecordId: string | null
  preservedSnapshot: {
    leadName: string
    email: string
    phone: string
    notes: string
  }
  convertedBy: string
  convertedAt: string
  notes: string
}

export interface DuplicateMatchResult {
  lead: LeadRecord
  matchReason: "phone" | "email" | "phone_and_email"
}
