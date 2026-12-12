import { initialCompanies } from "@/config/site"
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

export const initialCrmStaff: CrmStaffMember[] = [
  // cmp-01
  {
    id: "stf-01",
    companyId: "cmp-01",
    name: "Sarah Jenkins",
    role: "Admissions & CRM Lead",
    isAvailable: true,
    isActiveMember: true,
  },
  {
    id: "stf-02",
    companyId: "cmp-01",
    name: "Lucas Weber",
    role: "Counsellor",
    isAvailable: true,
    isActiveMember: true,
  },
  {
    id: "stf-03",
    companyId: "cmp-01",
    name: "Priya Nair",
    role: "Demo Specialist",
    isAvailable: false,
    isActiveMember: true,
  },
  // cmp-02
  {
    id: "stf-04",
    companyId: "cmp-02",
    name: "Claire DuPont",
    role: "Academic Counsellor",
    isAvailable: true,
    isActiveMember: true,
  },
  {
    id: "stf-05",
    companyId: "cmp-02",
    name: "Marcus Brody",
    role: "Enrollment Advisor",
    isAvailable: true,
    isActiveMember: true,
  },
  // cmp-03
  {
    id: "stf-06",
    companyId: "cmp-03",
    name: "David Martinez",
    role: "Enterprise Solutions Lead",
    isAvailable: true,
    isActiveMember: true,
  },
  {
    id: "stf-07",
    companyId: "cmp-03",
    name: "Emily Zhang",
    role: "B2B Account Executive",
    isAvailable: true,
    isActiveMember: true,
  },
]

export const initialLeadSources: LeadSourceRecord[] = initialCompanies.flatMap(
  (c) =>
    [
      "Website Enquiry",
      "Referral",
      "Social Media",
      "Walk-In",
      "Partner Network",
      "Cold Outreach",
    ].map((name, idx) => ({
      id: `src-${c.id}-${idx + 1}`,
      companyId: c.id,
      name,
      isActive: true,
      createdAt: "2026-12-01T09:00:00.000Z",
    }))
)

export const initialPipelines: PipelineRecord[] = [
  {
    id: "pip-cmp-01-default",
    companyId: "cmp-01",
    name: "Admissions Pipeline (Waytone Pattern)",
    description:
      "Configurable enquiry-to-demo-to-admission funnel stored as data.",
    isDefault: true,
    isActive: true,
    createdAt: "2026-12-01T09:00:00.000Z",
  },
  {
    id: "pip-cmp-02-default",
    companyId: "cmp-02",
    name: "Counselling Pipeline (Ithra Future Pattern)",
    description:
      "Configurable course interest and counselling pipeline stored as data.",
    isDefault: true,
    isActive: true,
    createdAt: "2026-12-01T09:00:00.000Z",
  },
  {
    id: "pip-cmp-03-default",
    companyId: "cmp-03",
    name: "B2B Sales Pipeline (Bizgroo Pattern)",
    description:
      "Configurable requirement analysis, quotation, and project start funnel.",
    isDefault: true,
    isActive: true,
    createdAt: "2026-12-01T09:00:00.000Z",
  },
]

interface StageSeed {
  name: string
  color: string
  probability: number
  isWonStage?: boolean
  isLostStage?: boolean
}

function buildStages(
  companyId: string,
  pipelineId: string,
  defs: StageSeed[]
): PipelineStageRecord[] {
  return defs.map((s, idx) => ({
    id: `stg-${pipelineId}-${idx + 1}`,
    companyId,
    pipelineId,
    name: s.name,
    color: s.color,
    probability: s.probability,
    sortOrder: idx + 1,
    isWonStage: Boolean(s.isWonStage),
    isLostStage: Boolean(s.isLostStage),
    createdAt: "2026-12-01T09:00:00.000Z",
  }))
}

export const initialPipelineStages: PipelineStageRecord[] = [
  ...buildStages("cmp-01", "pip-cmp-01-default", [
    { name: "New Enquiry", color: "#64748b", probability: 10 },
    { name: "Contacted", color: "#3b82f6", probability: 20 },
    { name: "Interested", color: "#6366f1", probability: 35 },
    { name: "Demo Booked", color: "#8b5cf6", probability: 50 },
    { name: "Demo Completed", color: "#0ea5e9", probability: 65 },
    { name: "Follow-up", color: "#f59e0b", probability: 80 },
    { name: "Admission", color: "#10b981", probability: 100, isWonStage: true },
    { name: "Lost", color: "#ef4444", probability: 0, isLostStage: true },
  ]),
  ...buildStages("cmp-02", "pip-cmp-02-default", [
    { name: "New Enquiry", color: "#64748b", probability: 10 },
    { name: "Contacted", color: "#3b82f6", probability: 20 },
    { name: "Course Interested", color: "#6366f1", probability: 35 },
    { name: "Counselling Scheduled", color: "#8b5cf6", probability: 50 },
    { name: "Counselling Completed", color: "#0ea5e9", probability: 65 },
    { name: "Fee Discussion", color: "#f59e0b", probability: 80 },
    { name: "Admission", color: "#10b981", probability: 100, isWonStage: true },
    { name: "Lost", color: "#ef4444", probability: 0, isLostStage: true },
  ]),
  ...buildStages("cmp-03", "pip-cmp-03-default", [
    { name: "New Lead", color: "#64748b", probability: 5 },
    { name: "Contacted", color: "#3b82f6", probability: 15 },
    { name: "Meeting Scheduled", color: "#6366f1", probability: 25 },
    { name: "Meeting Completed", color: "#8b5cf6", probability: 40 },
    { name: "Requirement Analysis", color: "#0ea5e9", probability: 55 },
    { name: "Quotation Sent", color: "#f59e0b", probability: 70 },
    { name: "Negotiation", color: "#f97316", probability: 85 },
    { name: "Client Won", color: "#22c55e", probability: 95 },
    { name: "Project Started", color: "#10b981", probability: 100, isWonStage: true },
    { name: "Lost", color: "#ef4444", probability: 0, isLostStage: true },
  ]),
]

export const initialContacts: ContactRecord[] = [
  {
    id: "cnt-01",
    companyId: "cmp-01",
    contactName: "Ananya Krishnan (Parent)",
    phone: "+1 (212) 555-0188",
    normalizedPhone: "12125550188",
    email: "ananya.krishnan@example.com",
    contactType: "Parent",
    address: "420 Lexington Ave, New York",
    createdAt: "2026-12-08T10:00:00.000Z",
    updatedAt: "2026-12-08T10:00:00.000Z",
  },
  {
    id: "cnt-02",
    companyId: "cmp-01",
    contactName: "Daniel Mercer",
    phone: "+1 (415) 555-0144",
    normalizedPhone: "14155550144",
    email: "d.mercer@mercerlabs.io",
    contactType: "Individual",
    address: "550 Market St, San Francisco",
    createdAt: "2026-12-09T11:30:00.000Z",
    updatedAt: "2026-12-09T11:30:00.000Z",
  },
  {
    id: "cnt-03",
    companyId: "cmp-03",
    contactName: "Henrik Lindqvist",
    phone: "+46 8 555 0190",
    normalizedPhone: "4685550190",
    email: "henrik@nordicfreight.se",
    contactType: "Decision Maker",
    address: "Sveavagen 44, Stockholm",
    createdAt: "2026-12-07T09:00:00.000Z",
    updatedAt: "2026-12-07T09:00:00.000Z",
  },
]

export const initialLeads: LeadRecord[] = [
  {
    id: "lead-101",
    companyId: "cmp-01",
    leadName: "Rohan Krishnan (Grade 8 Track)",
    email: "ananya.krishnan@example.com",
    phone: "+1 (212) 555-0188",
    normalizedPhone: "12125550188",
    sourceId: "src-cmp-01-1",
    pipelineId: "pip-cmp-01-default",
    stageId: "stg-pip-cmp-01-default-4", // Demo Booked
    assignedTo: "stf-01",
    priority: "High",
    status: "Open",
    notes: "First child enquiry linked to parent Ananya Krishnan.",
    contactId: "cnt-01",
    createdAt: "2026-12-08T10:05:00.000Z",
    updatedAt: "2026-12-11T14:20:00.000Z",
  },
  {
    id: "lead-102",
    companyId: "cmp-01",
    leadName: "Meera Krishnan (Grade 5 Track)",
    email: "ananya.krishnan@example.com",
    phone: "+1 (212) 555-0188",
    normalizedPhone: "12125550188",
    sourceId: "src-cmp-01-2",
    pipelineId: "pip-cmp-01-default",
    stageId: "stg-pip-cmp-01-default-2", // Contacted
    assignedTo: "stf-02",
    priority: "Medium",
    status: "Open",
    notes: "Second child enquiry from same parent phone number (valid multi-enquiry).",
    contactId: "cnt-01",
    createdAt: "2026-12-09T09:30:00.000Z",
    updatedAt: "2026-12-10T11:00:00.000Z",
  },
  {
    id: "lead-103",
    companyId: "cmp-01",
    leadName: "Daniel Mercer — Executive Cohort",
    email: "d.mercer@mercerlabs.io",
    phone: "+1 (415) 555-0144",
    normalizedPhone: "14155550144",
    sourceId: "src-cmp-01-3",
    pipelineId: "pip-cmp-01-default",
    stageId: "stg-pip-cmp-01-default-6", // Follow-up
    assignedTo: "stf-01",
    priority: "Urgent",
    status: "Open",
    notes: "Demo completed positively; awaiting fee schedule confirmation.",
    contactId: "cnt-02",
    createdAt: "2026-12-05T15:10:00.000Z",
    updatedAt: "2026-12-12T10:00:00.000Z",
  },
  {
    id: "lead-104",
    companyId: "cmp-01",
    leadName: "Sophia Alverez",
    email: "sophia.a@example.org",
    phone: "+1 (305) 555-0133",
    normalizedPhone: "13055550133",
    sourceId: "src-cmp-01-4",
    pipelineId: "pip-cmp-01-default",
    stageId: "stg-pip-cmp-01-default-7", // Admission
    assignedTo: "stf-02",
    priority: "High",
    status: "Converted",
    notes: "Completed demo & converted to admission record.",
    createdAt: "2026-12-02T08:00:00.000Z",
    updatedAt: "2026-12-10T16:30:00.000Z",
  },
  {
    id: "lead-105",
    companyId: "cmp-01",
    leadName: "Liam O'Connor",
    email: "liam.oconnor@example.net",
    phone: "+1 (617) 555-0177",
    normalizedPhone: "16175550177",
    sourceId: "src-cmp-01-1",
    pipelineId: "pip-cmp-01-default",
    stageId: "stg-pip-cmp-01-default-1", // New Enquiry
    assignedTo: null,
    priority: "Low",
    status: "Open",
    notes: "Unassigned web enquiry waiting for Round Robin assignment.",
    createdAt: "2026-12-12T18:00:00.000Z",
    updatedAt: "2026-12-12T18:00:00.000Z",
  },
  // cmp-02
  {
    id: "lead-201",
    companyId: "cmp-02",
    leadName: "Amira Hassan — Data Analytics Track",
    email: "amira.h@example.eu",
    phone: "+31 20 555 0198",
    normalizedPhone: "31205550198",
    sourceId: "src-cmp-02-1",
    pipelineId: "pip-cmp-02-default",
    stageId: "stg-pip-cmp-02-default-4", // Counselling Scheduled
    assignedTo: "stf-04",
    priority: "High",
    status: "Open",
    notes: "Counselling session scheduled with Claire DuPont.",
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-12T09:00:00.000Z",
  },
  // cmp-03
  {
    id: "lead-301",
    companyId: "cmp-03",
    leadName: "Nordic Freight ERP Modernization",
    email: "henrik@nordicfreight.se",
    phone: "+46 8 555 0190",
    normalizedPhone: "4685550190",
    sourceId: "src-cmp-03-5",
    pipelineId: "pip-cmp-03-default",
    stageId: "stg-pip-cmp-03-default-6", // Quotation Sent
    assignedTo: "stf-06",
    priority: "Urgent",
    status: "Open",
    notes: "Multi-warehouse ERP quotation sent for review.",
    contactId: "cnt-03",
    createdAt: "2026-12-06T09:00:00.000Z",
    updatedAt: "2026-12-12T14:00:00.000Z",
  },
]

export const initialLeadAssignments: LeadAssignmentRecord[] = [
  {
    id: "asg-1",
    companyId: "cmp-01",
    leadId: "lead-101",
    assignedTo: "stf-01",
    assignedBy: "Platform Admin",
    assignmentType: "Manual",
    assignedAt: "2026-12-08T10:06:00.000Z",
    reason: "Priority family enquiry routed to Admissions Lead.",
  },
  {
    id: "asg-2",
    companyId: "cmp-01",
    leadId: "lead-102",
    assignedTo: "stf-02",
    assignedBy: "System Rule",
    assignmentType: "Round Robin",
    assignedAt: "2026-12-09T09:31:00.000Z",
    reason: "Assigned via Default Round Robin Intake.",
  },
]

export const initialLeadFollowups: LeadFollowupRecord[] = [
  {
    id: "fu-1",
    companyId: "cmp-01",
    leadId: "lead-101",
    assignedTo: "stf-01",
    followupDate: "2026-12-13T15:00:00.000Z",
    followupType: "Demo",
    status: "Scheduled",
    outcome: "",
    notes: "Conduct live curriculum demo with parent and student.",
    escalatedToManager: false,
    completedAt: null,
    createdBy: "Sarah Jenkins",
    createdAt: "2026-12-11T14:25:00.000Z",
  },
  {
    id: "fu-2",
    companyId: "cmp-01",
    leadId: "lead-103",
    assignedTo: "stf-01",
    followupDate: "2026-12-11T10:00:00.000Z",
    followupType: "Call",
    status: "Missed",
    outcome: "No answer; voicemail left.",
    notes: "Follow-up missed; flagged for manager escalation.",
    escalatedToManager: true,
    completedAt: null,
    createdBy: "Sarah Jenkins",
    createdAt: "2026-12-09T16:00:00.000Z",
  },
  {
    id: "fu-3",
    companyId: "cmp-01",
    leadId: "lead-102",
    assignedTo: "stf-02",
    followupDate: "2026-12-10T11:00:00.000Z",
    followupType: "Email",
    status: "Completed",
    outcome: "Sent Grade 5 brochure and demo slots.",
    notes: "Parent confirmed availability next week.",
    escalatedToManager: false,
    completedAt: "2026-12-10T11:15:00.000Z",
    createdBy: "Lucas Weber",
    createdAt: "2026-12-09T10:00:00.000Z",
  },
  {
    id: "fu-4",
    companyId: "cmp-03",
    leadId: "lead-301",
    assignedTo: "stf-06",
    followupDate: "2026-12-14T13:30:00.000Z",
    followupType: "Meeting",
    status: "Rescheduled",
    outcome: "Client asked to move review to Monday afternoon.",
    notes: "Reviewing quotation line items with procurement.",
    escalatedToManager: false,
    completedAt: null,
    createdBy: "David Martinez",
    createdAt: "2026-12-11T09:00:00.000Z",
  },
]

export const initialLeadInteractions: LeadInteractionRecord[] = [
  {
    id: "int-1",
    companyId: "cmp-01",
    leadId: "lead-101",
    employeeId: "stf-01",
    interactionType: "Call",
    interactionDate: "2026-12-08T11:30:00.000Z",
    outcome: "Interested in Grade 8 STEM cohort",
    notes: "Discussed schedule and requested demo booking.",
    createdAt: "2026-12-08T11:35:00.000Z",
  },
  {
    id: "int-2",
    companyId: "cmp-01",
    leadId: "lead-103",
    employeeId: "stf-01",
    interactionType: "Demo",
    interactionDate: "2026-12-08T16:00:00.000Z",
    outcome: "Demo completed successfully",
    notes: "Prospect requested corporate billing invoice option.",
    createdAt: "2026-12-08T17:00:00.000Z",
  },
]

export const initialLeadStageHistory: LeadStageHistoryRecord[] = [
  {
    id: "sh-1",
    companyId: "cmp-01",
    leadId: "lead-101",
    fromStageId: null,
    toStageId: "stg-pip-cmp-01-default-1",
    changedBy: "System",
    changedAt: "2026-12-08T10:05:00.000Z",
    reason: "Lead created",
  },
  {
    id: "sh-2",
    companyId: "cmp-01",
    leadId: "lead-101",
    fromStageId: "stg-pip-cmp-01-default-1",
    toStageId: "stg-pip-cmp-01-default-4",
    changedBy: "Sarah Jenkins",
    changedAt: "2026-12-11T14:20:00.000Z",
    reason: "Demo scheduled with family",
  },
]

export const initialAssignmentRules: LeadAssignmentRuleRecord[] =
  initialCompanies.map((c, idx) => ({
    id: `rule-${c.id}`,
    companyId: c.id,
    name: `${c.code} Intake Rule`,
    strategy: idx === 1 ? "Workload" : "Round Robin",
    roundRobinCursor: 0,
    maxActiveLeadsPerUser: 25,
    respectAvailability: true,
    isActive: true,
  }))

export const initialLeadConversions: LeadConversionRecord[] = [
  {
    id: "conv-1",
    companyId: "cmp-01",
    leadId: "lead-104",
    targetType: "StudentAdmission",
    targetRecordId: null,
    preservedSnapshot: {
      leadName: "Sophia Alverez",
      email: "sophia.a@example.org",
      phone: "+1 (305) 555-0133",
      notes: "Completed demo & converted to admission record.",
    },
    convertedBy: "Lucas Weber",
    convertedAt: "2026-12-10T16:30:00.000Z",
    notes: "Original lead preserved; awaiting Admissions module table link.",
  },
]
