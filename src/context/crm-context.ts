import * as React from "react"
import type {
  AssignmentStrategy,
  AssignmentType,
  ContactRecord,
  ConversionTargetType,
  CrmStaffMember,
  FollowupStatus,
  FollowupType,
  LeadAssignmentRecord,
  LeadAssignmentRuleRecord,
  LeadConversionRecord,
  LeadFollowupRecord,
  LeadInteractionRecord,
  LeadPriority,
  LeadRecord,
  LeadSourceRecord,
  LeadStageHistoryRecord,
  PipelineRecord,
  PipelineStageRecord,
} from "@/types/crm"

export interface CreateOrUpdateLeadInput {
  id?: string
  companyId: string
  leadName: string
  email: string
  phone: string
  sourceId: string | null
  pipelineId: string
  stageId: string
  assignedTo: string | null
  priority: LeadPriority
  notes: string
}

export interface ScheduleFollowupInput {
  companyId: string
  leadId: string
  assignedTo: string | null
  followupDate: string
  followupType: FollowupType
  notes: string
}

export interface CreatePipelineInput {
  companyId: string
  name: string
  description: string
  isDefault?: boolean
}

export interface CreatePipelineStageInput {
  companyId: string
  pipelineId: string
  name: string
  color: string
  probability: number
  isWonStage?: boolean
  isLostStage?: boolean
}

export interface CrmContextValue {
  staff: CrmStaffMember[]
  contacts: ContactRecord[]
  sources: LeadSourceRecord[]
  pipelines: PipelineRecord[]
  stages: PipelineStageRecord[]
  leads: LeadRecord[]
  assignments: LeadAssignmentRecord[]
  followups: LeadFollowupRecord[]
  interactions: LeadInteractionRecord[]
  stageHistory: LeadStageHistoryRecord[]
  assignmentRules: LeadAssignmentRuleRecord[]
  conversions: LeadConversionRecord[]

  saveLead: (input: CreateOrUpdateLeadInput) => LeadRecord
  moveLeadStage: (
    companyId: string,
    leadId: string,
    toStageId: string,
    reason?: string
  ) => void
  assignLead: (
    companyId: string,
    leadId: string,
    assigneeId: string,
    assignmentType: AssignmentType,
    reason?: string
  ) => void
  autoAssignLead: (companyId: string, leadId: string) => CrmStaffMember
  toggleStaffAvailability: (staffId: string, isAvailable: boolean) => void
  updateAssignmentStrategy: (
    companyId: string,
    strategy: AssignmentStrategy,
    respectAvailability: boolean
  ) => void
  scheduleFollowup: (input: ScheduleFollowupInput) => LeadFollowupRecord
  updateFollowupStatus: (
    followupId: string,
    status: FollowupStatus,
    outcome?: string
  ) => void
  convertLead: (
    companyId: string,
    leadId: string,
    targetType: ConversionTargetType,
    notes?: string
  ) => LeadConversionRecord
  createPipeline: (input: CreatePipelineInput) => PipelineRecord
  addPipelineStage: (input: CreatePipelineStageInput) => PipelineStageRecord
  createLeadSource: (companyId: string, name: string) => LeadSourceRecord
  toggleLeadSource: (sourceId: string, isActive: boolean) => void
}

export const CrmContext = React.createContext<CrmContextValue | undefined>(
  undefined
)
CrmContext.displayName = "CrmContext"
