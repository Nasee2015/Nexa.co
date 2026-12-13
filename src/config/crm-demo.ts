import type {
  ContactRecord,
  CrmStaffMember,
  LeadAssignmentRecord,
  LeadAssignmentRuleRecord,
  LeadConversionRecord,
  LeadFollowupRecord,
  LeadInteractionRecord,
  LeadRecord,
  LeadSourceRecord,
  LeadStageHistoryRecord,
  PipelineRecord,
  PipelineStageRecord,
} from "@/types/crm"

export const initialCrmStaff: CrmStaffMember[] = []
export const initialLeadSources: LeadSourceRecord[] = []
export const initialPipelines: PipelineRecord[] = []
export const initialPipelineStages: PipelineStageRecord[] = []
export const initialContacts: ContactRecord[] = []
export const initialLeads: LeadRecord[] = []
export const initialLeadAssignments: LeadAssignmentRecord[] = []
export const initialLeadFollowups: LeadFollowupRecord[] = []
export const initialLeadInteractions: LeadInteractionRecord[] = []
export const initialLeadStageHistory: LeadStageHistoryRecord[] = []
export const initialAssignmentRules: LeadAssignmentRuleRecord[] = []
export const initialLeadConversions: LeadConversionRecord[] = []
