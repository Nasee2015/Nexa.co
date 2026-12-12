export type FeatureRequestType =
  | "New Module"
  | "New Feature"
  | "Modification"

export type FeatureRequestStatus =
  | "Submitted"
  | "Under Review"
  | "More Information Required"
  | "Approved"
  | "In Development"
  | "Testing"
  | "Released"
  | "Rejected"

export type ModuleReleaseStatus =
  | "Planned"
  | "Beta"
  | "Released"
  | "Deprecated"

export interface ModuleFeatureDefinition {
  id: string
  subModuleId: string
  featureKey: string
  name: string
  description: string
  isActive: boolean
}

export interface SubModuleDefinition {
  id: string
  moduleId: string
  subModuleKey: string
  name: string
  description: string
  sortOrder: number
  isActive: boolean
  features: ModuleFeatureDefinition[]
}

export interface ModuleReleaseRecord {
  id: string
  moduleId: string
  version: string
  releaseNotes: string
  releaseStatus: ModuleReleaseStatus
  releaseDate: string
}

export interface ModuleDefinition {
  id: string
  moduleKey: string
  name: string
  description: string
  icon: string
  isActive: boolean
  sortOrder: number
  subModules: SubModuleDefinition[]
  latestRelease: ModuleReleaseRecord
}

export interface CompanyModuleState {
  companyId: string
  moduleId: string
  moduleKey: string
  isEnabled: boolean
  enabledBy: string | null
  enabledAt: string | null
}

export interface CompanyFeatureState {
  companyId: string
  featureId: string
  isEnabled: boolean
  updatedBy: string | null
  updatedAt: string
}

export interface FeatureRequestRecord {
  id: string
  companyId: string
  requestedBy: string
  requestedByName: string
  title: string
  requestType: FeatureRequestType
  description: string
  reason: string
  expectedWorkflow: string
  status: FeatureRequestStatus
  reviewedBy?: string | null
  reviewNotes?: string | null
  createdAt: string
  updatedAt: string
}

export interface ModuleAuditEntry {
  id: string
  companyId: string
  moduleKey?: string
  featureKey?: string
  action:
    | "module_enabled"
    | "module_disabled"
    | "feature_enabled"
    | "feature_disabled"
    | "feature_request_submitted"
    | "feature_request_reviewed"
  actorName: string
  summary: string
  createdAt: string
}
