import type {
  AssignmentStrategy,
  CrmStaffMember,
  DuplicateMatchResult,
  LeadRecord,
} from "@/types/crm"

/**
 * Normalizes a phone number to digits only for duplicate comparison.
 * Never used to enforce a UNIQUE constraint so shared-contact multi-enquiries remain allowed.
 */
export function normalizePhone(rawPhone?: string | null): string {
  if (!rawPhone) return ""
  return rawPhone.replace(/[^0-9]/g, "")
}

/**
 * Detects potential duplicate leads within the same company using normalized phone
 * or case-insensitive email comparison.
 */
export function detectDuplicateLeads(
  leads: LeadRecord[],
  companyId: string,
  candidatePhone?: string,
  candidateEmail?: string,
  excludeLeadId?: string
): DuplicateMatchResult[] {
  const normPhone = normalizePhone(candidatePhone)
  const normEmail = candidateEmail?.trim().toLowerCase() ?? ""

  if (!normPhone && !normEmail) return []

  const results: DuplicateMatchResult[] = []

  for (const lead of leads) {
    if (lead.companyId !== companyId) continue
    if (lead.status === "Archived") continue
    if (excludeLeadId && lead.id === excludeLeadId) continue

    const phoneMatch = Boolean(
      normPhone.length >= 6 &&
        lead.normalizedPhone &&
        (lead.normalizedPhone === normPhone ||
          lead.normalizedPhone.endsWith(normPhone) ||
          normPhone.endsWith(lead.normalizedPhone))
    )
    const emailMatch = Boolean(
      normEmail && lead.email && lead.email.trim().toLowerCase() === normEmail
    )

    if (phoneMatch && emailMatch) {
      results.push({ lead, matchReason: "phone_and_email" })
    } else if (phoneMatch) {
      results.push({ lead, matchReason: "phone" })
    } else if (emailMatch) {
      results.push({ lead, matchReason: "email" })
    }
  }

  return results
}

/**
 * Selects an eligible assignee within the company using Round Robin or Workload strategy.
 * Validates active company membership and optionally respects availability status.
 */
export function selectAutoAssignee(params: {
  companyId: string
  strategy: AssignmentStrategy
  staff: CrmStaffMember[]
  leads: LeadRecord[]
  roundRobinCursor: number
  respectAvailability?: boolean
  maxActiveLeadsPerUser?: number | null
}): { assignee: CrmStaffMember | null; nextCursor: number } {
  const {
    companyId,
    strategy,
    staff,
    leads,
    roundRobinCursor,
    respectAvailability = true,
    maxActiveLeadsPerUser = null,
  } = params

  const activeLeadsByUser = new Map<string, number>()
  for (const lead of leads) {
    if (
      lead.companyId === companyId &&
      lead.assignedTo &&
      lead.status === "Open"
    ) {
      activeLeadsByUser.set(
        lead.assignedTo,
        (activeLeadsByUser.get(lead.assignedTo) ?? 0) + 1
      )
    }
  }

  const eligible = staff.filter((member) => {
    if (member.companyId !== companyId || !member.isActiveMember) return false
    if (respectAvailability && !member.isAvailable) return false
    if (
      maxActiveLeadsPerUser !== null &&
      (activeLeadsByUser.get(member.id) ?? 0) >= maxActiveLeadsPerUser
    ) {
      return false
    }
    return true
  })

  if (eligible.length === 0) {
    return { assignee: null, nextCursor: roundRobinCursor }
  }

  if (strategy === "Workload") {
    const sorted = [...eligible].sort((a, b) => {
      const loadA = activeLeadsByUser.get(a.id) ?? 0
      const loadB = activeLeadsByUser.get(b.id) ?? 0
      return loadA - loadB
    })
    return { assignee: sorted[0], nextCursor: roundRobinCursor }
  }

  // Round Robin (default auto strategy)
  const index = roundRobinCursor % eligible.length
  return {
    assignee: eligible[index],
    nextCursor: roundRobinCursor + 1,
  }
}
