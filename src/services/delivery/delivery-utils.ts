import { normalizePhone } from "@/services/crm/crm-utils"
import type { ClientRecord, ProjectRecord, ProjectStatus } from "@/types/delivery"

/**
 * Controlled project workflow transition matrix matching PostgreSQL trigger
 * `enforce_project_status_transition()`.
 */
export const PROJECT_STATUS_TRANSITIONS: Record<ProjectStatus, ProjectStatus[]> =
  {
    Draft: ["Planned", "Active", "On Hold", "Cancelled"],
    Planned: ["Active", "On Hold", "Cancelled"],
    Active: ["On Hold", "Completed", "Cancelled"],
    "On Hold": ["Active", "Completed", "Cancelled"],
    Completed: [],
    Cancelled: [],
  }

export function canTransitionProjectStatus(
  fromStatus: ProjectStatus,
  toStatus: ProjectStatus
): boolean {
  if (fromStatus === toStatus) return true
  return PROJECT_STATUS_TRANSITIONS[fromStatus].includes(toStatus)
}

export function getAllowedNextProjectStatuses(
  fromStatus: ProjectStatus
): ProjectStatus[] {
  return PROJECT_STATUS_TRANSITIONS[fromStatus]
}

/**
 * Safely generates the next unique company-scoped project code (e.g. PRJ-TECH-101).
 */
export function generateNextProjectCode(
  companyId: string,
  companyCode: string,
  existingProjects: ProjectRecord[]
): string {
  const cleanCode =
    companyCode
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase()
      .slice(0, 6) || "COMP"
  const prefix = `PRJ-${cleanCode}-`

  let maxNum = 100
  const usedCodes = new Set<string>()
  for (const project of existingProjects) {
    if (project.companyId !== companyId) continue
    const upper = project.projectCode.trim().toUpperCase()
    usedCodes.add(upper)
    if (upper.startsWith(prefix)) {
      const parsed = Number.parseInt(upper.slice(prefix.length), 10)
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed
      }
    }
  }

  let candidateNum = maxNum + 1
  while (usedCodes.has(`${prefix}${candidateNum}`)) {
    candidateNum += 1
  }

  return `${prefix}${candidateNum}`
}

/**
 * Checks if a converted lead or matching client already exists in the same company
 * to prevent accidental duplicate client creation during lead conversion.
 */
export function findExistingClientMatch(
  clients: ClientRecord[],
  companyId: string,
  params: {
    leadId?: string | null
    phone?: string
    email?: string
    excludeClientId?: string
  }
): {
  exactConvertedLeadClient: ClientRecord | null
  possibleDuplicateClients: ClientRecord[]
} {
  const normPhone = normalizePhone(params.phone)
  const normEmail = params.email?.trim().toLowerCase() ?? ""

  let exactConvertedLeadClient: ClientRecord | null = null
  const possibleDuplicateClients: ClientRecord[] = []

  for (const client of clients) {
    if (client.companyId !== companyId) continue
    if (params.excludeClientId && client.id === params.excludeClientId) continue

    if (params.leadId && client.convertedFromLeadId === params.leadId) {
      exactConvertedLeadClient = client
      continue
    }

    if (client.status === "Archived") continue

    const phoneMatch = Boolean(
      normPhone.length >= 6 &&
        client.normalizedPhone &&
        (client.normalizedPhone === normPhone ||
          client.normalizedPhone.endsWith(normPhone) ||
          normPhone.endsWith(client.normalizedPhone))
    )
    const emailMatch = Boolean(
      normEmail &&
        client.email &&
        client.email.trim().toLowerCase() === normEmail
    )

    if (phoneMatch || emailMatch) {
      possibleDuplicateClients.push(client)
    }
  }

  return { exactConvertedLeadClient, possibleDuplicateClients }
}
