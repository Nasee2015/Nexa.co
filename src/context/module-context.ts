import * as React from "react"
import type {
  CompanyFeatureState,
  CompanyModuleState,
  FeatureRequestRecord,
  FeatureRequestStatus,
  FeatureRequestType,
  ModuleAuditEntry,
  ModuleDefinition,
} from "@/types/modules"

export interface SubmitFeatureRequestInput {
  companyId: string
  title: string
  requestType: FeatureRequestType
  description: string
  reason: string
  expectedWorkflow: string
}

export interface ModuleContextValue {
  modules: ModuleDefinition[]
  companyModules: CompanyModuleState[]
  companyFeatures: CompanyFeatureState[]
  featureRequests: FeatureRequestRecord[]
  auditLogs: ModuleAuditEntry[]
  isModuleEnabled: (companyId: string, moduleKey: string) => boolean
  isFeatureEnabled: (
    companyId: string,
    moduleKey: string,
    featureKey: string
  ) => boolean
  toggleCompanyModule: (
    companyId: string,
    moduleId: string,
    isEnabled: boolean
  ) => void
  toggleCompanyFeature: (
    companyId: string,
    featureId: string,
    isEnabled: boolean
  ) => void
  submitFeatureRequest: (
    input: SubmitFeatureRequestInput
  ) => FeatureRequestRecord
  updateFeatureRequestStatus: (
    requestId: string,
    status: FeatureRequestStatus,
    reviewNotes?: string
  ) => void
}

export const ModuleContext = React.createContext<ModuleContextValue | undefined>(
  undefined
)
ModuleContext.displayName = "ModuleContext"
