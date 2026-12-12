import * as React from "react"
import {
  initialAssignmentRules,
  initialContacts,
  initialCrmStaff,
  initialLeadAssignments,
  initialLeadConversions,
  initialLeadFollowups,
  initialLeadInteractions,
  initialLeads,
  initialLeadSources,
  initialLeadStageHistory,
  initialPipelines,
  initialPipelineStages,
} from "@/config/crm-demo"
import { useAuth } from "@/hooks/use-auth"
import { normalizePhone, selectAutoAssignee } from "@/services/crm"
import type {
  AssignmentStrategy,
  AssignmentType,
  ConversionTargetType,
  CrmStaffMember,
  FollowupStatus,
  LeadAssignmentRecord,
  LeadConversionRecord,
  LeadFollowupRecord,
  LeadRecord,
  LeadSourceRecord,
  PipelineRecord,
  PipelineStageRecord,
} from "@/types/crm"
import {
  CrmContext,
  type CreateOrUpdateLeadInput,
  type CreatePipelineInput,
  type CreatePipelineStageInput,
  type CrmContextValue,
  type ScheduleFollowupInput,
} from "./crm-context"

export interface CrmProviderProps {
  children: React.ReactNode
}

export const CrmProvider: React.FC<CrmProviderProps> = ({ children }) => {
  const { user } = useAuth()
  const actorName = user?.name ?? "CRM Admin"

  const [staff, setStaff] = React.useState(initialCrmStaff)
  const [contacts] = React.useState(initialContacts)
  const [sources, setSources] = React.useState(initialLeadSources)
  const [pipelines, setPipelines] = React.useState(initialPipelines)
  const [stages, setStages] = React.useState(initialPipelineStages)
  const [leads, setLeads] = React.useState(initialLeads)
  const [assignments, setAssignments] = React.useState(initialLeadAssignments)
  const [followups, setFollowups] = React.useState(initialLeadFollowups)
  const [interactions] = React.useState(initialLeadInteractions)
  const [stageHistory, setStageHistory] = React.useState(
    initialLeadStageHistory
  )
  const [assignmentRules, setAssignmentRules] = React.useState(
    initialAssignmentRules
  )
  const [conversions, setConversions] = React.useState(initialLeadConversions)

  const saveLead = React.useCallback(
    (input: CreateOrUpdateLeadInput): LeadRecord => {
      const now = new Date().toISOString()

      // Validate assignee belongs as an active member of the same company
      if (input.assignedTo) {
        const validMember = staff.find(
          (s) =>
            s.id === input.assignedTo &&
            s.companyId === input.companyId &&
            s.isActiveMember
        )
        if (!validMember) {
          throw new Error(
            "Assignee must be an active member of the selected company."
          )
        }
      }

      // Validate stage belongs to pipeline & company
      const targetStage = stages.find(
        (st) =>
          st.id === input.stageId &&
          st.pipelineId === input.pipelineId &&
          st.companyId === input.companyId
      )
      if (!targetStage) {
        throw new Error(
          "Selected stage does not belong to the chosen pipeline and company."
        )
      }

      if (input.id) {
        let updatedLead: LeadRecord | null = null
        setLeads((prev) =>
          prev.map((existing) => {
            if (existing.id !== input.id || existing.companyId !== input.companyId) {
              return existing
            }
            updatedLead = {
              ...existing,
              leadName: input.leadName.trim(),
              email: input.email.trim(),
              phone: input.phone.trim(),
              normalizedPhone: normalizePhone(input.phone),
              sourceId: input.sourceId,
              pipelineId: input.pipelineId,
              stageId: input.stageId,
              assignedTo: input.assignedTo,
              priority: input.priority,
              notes: input.notes.trim(),
              updatedAt: now,
            }
            return updatedLead
          })
        )
        if (!updatedLead) {
          throw new Error("Lead not found in active company.")
        }
        return updatedLead
      }

      const newLead: LeadRecord = {
        id: `lead-${Date.now()}`,
        companyId: input.companyId,
        leadName: input.leadName.trim(),
        email: input.email.trim(),
        phone: input.phone.trim(),
        normalizedPhone: normalizePhone(input.phone),
        sourceId: input.sourceId,
        pipelineId: input.pipelineId,
        stageId: input.stageId,
        assignedTo: input.assignedTo,
        priority: input.priority,
        status: targetStage.isWonStage
          ? "Won"
          : targetStage.isLostStage
          ? "Lost"
          : "Open",
        notes: input.notes.trim(),
        createdAt: now,
        updatedAt: now,
      }

      setLeads((prev) => [newLead, ...prev])
      setStageHistory((prev) => [
        {
          id: `sh-${Date.now()}`,
          companyId: input.companyId,
          leadId: newLead.id,
          fromStageId: null,
          toStageId: newLead.stageId,
          changedBy: actorName,
          changedAt: now,
          reason: "Lead created",
        },
        ...prev,
      ])

      if (newLead.assignedTo) {
        setAssignments((prev) => [
          {
            id: `asg-${Date.now()}`,
            companyId: input.companyId,
            leadId: newLead.id,
            assignedTo: newLead.assignedTo as string,
            assignedBy: actorName,
            assignmentType: "Manual",
            assignedAt: now,
            reason: "Initial lead assignment",
          },
          ...prev,
        ])
      }

      return newLead
    },
    [actorName, staff, stages]
  )

  const moveLeadStage = React.useCallback(
    (companyId: string, leadId: string, toStageId: string, reason = "") => {
      const targetStage = stages.find(
        (st) => st.id === toStageId && st.companyId === companyId
      )
      if (!targetStage) {
        throw new Error("Target stage not found for this company.")
      }

      const targetLead = leads.find(
        (l) => l.id === leadId && l.companyId === companyId
      )
      if (!targetLead) {
        throw new Error("Lead not found in active company.")
      }
      if (targetLead.pipelineId !== targetStage.pipelineId) {
        throw new Error("Cannot move lead to a stage in a different pipeline.")
      }
      if (targetLead.stageId === toStageId) return

      const now = new Date().toISOString()
      const nextStatus =
        targetLead.status === "Converted"
          ? "Converted"
          : targetStage.isWonStage
          ? "Won"
          : targetStage.isLostStage
          ? "Lost"
          : "Open"

      setLeads((prev) =>
        prev.map((l) =>
          l.id === leadId && l.companyId === companyId
            ? { ...l, stageId: toStageId, status: nextStatus, updatedAt: now }
            : l
        )
      )

      setStageHistory((prev) => [
        {
          id: `sh-${Date.now()}`,
          companyId,
          leadId,
          fromStageId: targetLead.stageId,
          toStageId,
          changedBy: actorName,
          changedAt: now,
          reason: reason.trim() || `Moved to ${targetStage.name}`,
        },
        ...prev,
      ])
    },
    [actorName, leads, stages]
  )

  const assignLead = React.useCallback(
    (
      companyId: string,
      leadId: string,
      assigneeId: string,
      assignmentType: AssignmentType,
      reason = ""
    ) => {
      const validMember = staff.find(
        (s) =>
          s.id === assigneeId &&
          s.companyId === companyId &&
          s.isActiveMember
      )
      if (!validMember) {
        throw new Error(
          "Cross-company or inactive employee assignment is forbidden."
        )
      }

      const now = new Date().toISOString()
      setLeads((prev) =>
        prev.map((l) =>
          l.id === leadId && l.companyId === companyId
            ? { ...l, assignedTo: assigneeId, updatedAt: now }
            : l
        )
      )

      const record: LeadAssignmentRecord = {
        id: `asg-${Date.now()}`,
        companyId,
        leadId,
        assignedTo: assigneeId,
        assignedBy: actorName,
        assignmentType,
        assignedAt: now,
        reason: reason.trim() || `Assigned via ${assignmentType}`,
      }
      setAssignments((prev) => [record, ...prev])
    },
    [actorName, staff]
  )

  const autoAssignLead = React.useCallback(
    (companyId: string, leadId: string): CrmStaffMember => {
      const rule = assignmentRules.find(
        (r) => r.companyId === companyId && r.isActive
      )
      const strategy: AssignmentStrategy = rule?.strategy ?? "Round Robin"

      const { assignee, nextCursor } = selectAutoAssignee({
        companyId,
        strategy,
        staff,
        leads,
        roundRobinCursor: rule?.roundRobinCursor ?? 0,
        respectAvailability: rule?.respectAvailability ?? true,
        maxActiveLeadsPerUser: rule?.maxActiveLeadsPerUser ?? null,
      })

      if (!assignee) {
        throw new Error(
          "No available active company members found for auto-assignment."
        )
      }

      if (rule) {
        setAssignmentRules((prev) =>
          prev.map((r) =>
            r.id === rule.id ? { ...r, roundRobinCursor: nextCursor } : r
          )
        )
      }

      assignLead(
        companyId,
        leadId,
        assignee.id,
        strategy === "Workload" ? "Workload" : "Round Robin",
        `Auto-assigned via ${strategy} rule`
      )
      return assignee
    },
    [assignLead, assignmentRules, leads, staff]
  )

  const toggleStaffAvailability = React.useCallback(
    (staffId: string, isAvailable: boolean) => {
      setStaff((prev) =>
        prev.map((s) => (s.id === staffId ? { ...s, isAvailable } : s))
      )
    },
    []
  )

  const updateAssignmentStrategy = React.useCallback(
    (
      companyId: string,
      strategy: AssignmentStrategy,
      respectAvailability: boolean
    ) => {
      setAssignmentRules((prev) =>
        prev.map((r) =>
          r.companyId === companyId
            ? { ...r, strategy, respectAvailability }
            : r
        )
      )
    },
    []
  )

  const scheduleFollowup = React.useCallback(
    (input: ScheduleFollowupInput): LeadFollowupRecord => {
      const now = new Date().toISOString()
      const record: LeadFollowupRecord = {
        id: `fu-${Date.now()}`,
        companyId: input.companyId,
        leadId: input.leadId,
        assignedTo: input.assignedTo,
        followupDate: input.followupDate,
        followupType: input.followupType,
        status: "Scheduled",
        outcome: "",
        notes: input.notes.trim(),
        escalatedToManager: false,
        completedAt: null,
        createdBy: actorName,
        createdAt: now,
      }
      setFollowups((prev) => [record, ...prev])
      return record
    },
    [actorName]
  )

  const updateFollowupStatus = React.useCallback(
    (followupId: string, status: FollowupStatus, outcome = "") => {
      const now = new Date().toISOString()
      setFollowups((prev) =>
        prev.map((f) => {
          if (f.id !== followupId) return f
          return {
            ...f,
            status,
            outcome: outcome.trim() || f.outcome,
            escalatedToManager: status === "Missed" ? true : f.escalatedToManager,
            completedAt: status === "Completed" ? now : f.completedAt,
          }
        })
      )
    },
    []
  )

  const convertLead = React.useCallback(
    (
      companyId: string,
      leadId: string,
      targetType: ConversionTargetType,
      notes = ""
    ): LeadConversionRecord => {
      const targetLead = leads.find(
        (l) => l.id === leadId && l.companyId === companyId
      )
      if (!targetLead) {
        throw new Error("Lead not found in active company.")
      }

      if (
        targetLead.status === "Converted" ||
        conversions.some((c) => c.leadId === leadId && c.companyId === companyId)
      ) {
        throw new Error(
          "Duplicate conversion blocked: this lead has already been converted."
        )
      }

      const now = new Date().toISOString()
      const conversion: LeadConversionRecord = {
        id: `conv-${Date.now()}`,
        companyId,
        leadId,
        targetType,
        targetRecordId: null,
        preservedSnapshot: {
          leadName: targetLead.leadName,
          email: targetLead.email,
          phone: targetLead.phone,
          notes: targetLead.notes,
        },
        convertedBy: actorName,
        convertedAt: now,
        notes: notes.trim(),
      }

      setConversions((prev) => [conversion, ...prev])
      setLeads((prev) =>
        prev.map((l) =>
          l.id === leadId && l.companyId === companyId
            ? { ...l, status: "Converted", updatedAt: now }
            : l
        )
      )
      return conversion
    },
    [actorName, conversions, leads]
  )

  const createPipeline = React.useCallback(
    (input: CreatePipelineInput): PipelineRecord => {
      const now = new Date().toISOString()
      const newPipeline: PipelineRecord = {
        id: `pip-${Date.now()}`,
        companyId: input.companyId,
        name: input.name.trim(),
        description: input.description.trim(),
        isDefault: Boolean(input.isDefault),
        isActive: true,
        createdAt: now,
      }

      setPipelines((prev) => {
        const updated = input.isDefault
          ? prev.map((p) =>
              p.companyId === input.companyId ? { ...p, isDefault: false } : p
            )
          : prev
        return [...updated, newPipeline]
      })

      // Seed an initial entry stage so new pipeline is immediately usable
      setStages((prev) => [
        ...prev,
        {
          id: `stg-${Date.now()}`,
          companyId: input.companyId,
          pipelineId: newPipeline.id,
          name: "New Enquiry",
          color: "#3b82f6",
          probability: 10,
          sortOrder: 1,
          isWonStage: false,
          isLostStage: false,
          createdAt: now,
        },
      ])

      return newPipeline
    },
    []
  )

  const addPipelineStage = React.useCallback(
    (input: CreatePipelineStageInput): PipelineStageRecord => {
      const existingStages = stages.filter(
        (s) => s.pipelineId === input.pipelineId && s.companyId === input.companyId
      )
      const nextOrder =
        existingStages.reduce((max, s) => Math.max(max, s.sortOrder), 0) + 1

      const stage: PipelineStageRecord = {
        id: `stg-${Date.now()}`,
        companyId: input.companyId,
        pipelineId: input.pipelineId,
        name: input.name.trim(),
        color: input.color || "#3b82f6",
        probability: Math.max(0, Math.min(100, input.probability)),
        sortOrder: nextOrder,
        isWonStage: Boolean(input.isWonStage),
        isLostStage: Boolean(input.isLostStage),
        createdAt: new Date().toISOString(),
      }
      setStages((prev) => [...prev, stage])
      return stage
    },
    [stages]
  )

  const createLeadSource = React.useCallback(
    (companyId: string, name: string): LeadSourceRecord => {
      const duplicate = sources.find(
        (s) =>
          s.companyId === companyId &&
          s.name.toLowerCase() === name.trim().toLowerCase()
      )
      if (duplicate) {
        throw new Error(`Lead source "${name.trim()}" already exists.`)
      }

      const source: LeadSourceRecord = {
        id: `src-${Date.now()}`,
        companyId,
        name: name.trim(),
        isActive: true,
        createdAt: new Date().toISOString(),
      }
      setSources((prev) => [source, ...prev])
      return source
    },
    [sources]
  )

  const toggleLeadSource = React.useCallback(
    (sourceId: string, isActive: boolean) => {
      setSources((prev) =>
        prev.map((s) => (s.id === sourceId ? { ...s, isActive } : s))
      )
    },
    []
  )

  const value = React.useMemo<CrmContextValue>(
    () => ({
      staff,
      contacts,
      sources,
      pipelines,
      stages,
      leads,
      assignments,
      followups,
      interactions,
      stageHistory,
      assignmentRules,
      conversions,
      saveLead,
      moveLeadStage,
      assignLead,
      autoAssignLead,
      toggleStaffAvailability,
      updateAssignmentStrategy,
      scheduleFollowup,
      updateFollowupStatus,
      convertLead,
      createPipeline,
      addPipelineStage,
      createLeadSource,
      toggleLeadSource,
    }),
    [
      staff,
      contacts,
      sources,
      pipelines,
      stages,
      leads,
      assignments,
      followups,
      interactions,
      stageHistory,
      assignmentRules,
      conversions,
      saveLead,
      moveLeadStage,
      assignLead,
      autoAssignLead,
      toggleStaffAvailability,
      updateAssignmentStrategy,
      scheduleFollowup,
      updateFollowupStatus,
      convertLead,
      createPipeline,
      addPipelineStage,
      createLeadSource,
      toggleLeadSource,
    ]
  )

  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>
}
