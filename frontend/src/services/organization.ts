import type { OrganizationIdentity } from "@/types"

/**
 * Single-company platform identity for Waytone Skill Development Centre.
 * Multi-tenant switching is intentionally excluded by architecture.
 */
export const WAYTONE_ORGANIZATION: OrganizationIdentity = {
  code: "WAYTONE",
  name: "Waytone Skill Development Centre",
  architecture: "single-company",
}
