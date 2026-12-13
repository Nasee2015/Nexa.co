import * as React from "react"
import {
  initialCompanyFeatureStates,
  initialCompanyModuleStates,
  initialFeatureRequests,
  initialModuleAuditLogs,
  initialModuleLibrary,
} from "@/config/modules"
import { useAuth } from "@/hooks/use-auth"
import type {
  CompanyFeatureState,
  CompanyModuleState,
  FeatureRequestRecord,
  FeatureRequestStatus,
  ModuleAuditEntry,
} from "@/types/modules"
import {
  ModuleContext,
  type ModuleContextValue,
  type SubmitFeatureRequestInput,
} from "./module-context"

export interface ModuleProviderProps {
  children: React.ReactNode
}

export const ModuleProvider: React.FC<ModuleProviderProps> = ({ children }) => {
  const { user, hasRole, hasPermission } = useAuth()

  const [modules] = React.useState(initialModuleLibrary)
  const [companyModules, setCompanyModules] = React.useState<CompanyModuleState[]>(
    initialCompanyModuleStates
  )
  const [companyFeatures, setCompanyFeatures] = React.useState<
    CompanyFeatureState[]
  >(initialCompanyFeatureStates)
  const [featureRequests, setFeatureRequests] = React.useState<
    FeatureRequestRecord[]
  >(initialFeatureRequests)
  const [auditLogs, setAuditLogs] = React.useState<ModuleAuditEntry[]>(
    initialModuleAuditLogs
  )

  const isModuleEnabled = React.useCallback(
    (companyId: string, moduleKey: string): boolean => {
      const modDef = modules.find((m) => m.moduleKey === moduleKey)
      if (!modDef || !modDef.isActive) return false

      const entry = companyModules.find(
        (cm) => cm.companyId === companyId && cm.moduleKey === moduleKey
      )
      return entry ? entry.isEnabled : modDef.isActive
    },
    [modules, companyModules]
  )

  const isFeatureEnabled = React.useCallback(
    (companyId: string, moduleKey: string, featureKey: string): boolean => {
      if (!isModuleEnabled(companyId, moduleKey)) return false

      const modDef = modules.find((m) => m.moduleKey === moduleKey)
      if (!modDef) return false

      const featureDef = modDef.subModules
        .flatMap((sm) => sm.features)
        .find((f) => f.featureKey === featureKey)
      if (!featureDef || !featureDef.isActive) return false

      const entry = companyFeatures.find(
        (cf) => cf.companyId === companyId && cf.featureId === featureDef.id
      )
      return entry ? entry.isEnabled : true
    },
    [modules, companyFeatures, isModuleEnabled]
  )

  const toggleCompanyModule = React.useCallback(
    (companyId: string, moduleId: string, isEnabled: boolean) => {
      if (!hasRole(["Super Admin"])) {
        throw new Error(
          "Only Platform Super Admins can enable or disable company modules."
        )
      }

      const modDef = modules.find((m) => m.id === moduleId)
      if (!modDef) return

      const now = new Date().toISOString()
      const actorName = user?.name ?? "Platform Super Admin"

      setCompanyModules((prev) => {
        const exists = prev.some(
          (cm) => cm.companyId === companyId && cm.moduleId === moduleId
        )
        if (!exists) {
          return [
            ...prev,
            {
              companyId,
              moduleId,
              moduleKey: modDef.moduleKey,
              isEnabled,
              enabledBy: actorName,
              enabledAt: isEnabled ? now : null,
            },
          ]
        }
        return prev.map((cm) =>
          cm.companyId === companyId && cm.moduleId === moduleId
            ? {
                ...cm,
                isEnabled,
                enabledBy: actorName,
                enabledAt: isEnabled ? now : cm.enabledAt,
              }
            : cm
        )
      })

      setAuditLogs((prev) => [
        {
          id: `aud-${Date.now()}`,
          companyId,
          moduleKey: modDef.moduleKey,
          action: isEnabled ? "module_enabled" : "module_disabled",
          actorName,
          summary: `${modDef.name} module ${isEnabled ? "enabled" : "disabled"} for company.`,
          createdAt: now,
        },
        ...prev,
      ])
    },
    [hasRole, modules, user]
  )

  const toggleCompanyFeature = React.useCallback(
    (companyId: string, featureId: string, isEnabled: boolean) => {
      if (!hasRole(["Super Admin"])) {
        throw new Error(
          "Only Platform Super Admins can toggle company-level features."
        )
      }

      let foundModuleKey: string | undefined
      let foundFeatureName = featureId
      for (const m of modules) {
        for (const sm of m.subModules) {
          const f = sm.features.find((item) => item.id === featureId)
          if (f) {
            foundModuleKey = m.moduleKey
            foundFeatureName = `${m.name} → ${f.name}`
          }
        }
      }

      const now = new Date().toISOString()
      const actorName = user?.name ?? "Platform Super Admin"

      setCompanyFeatures((prev) => {
        const exists = prev.some(
          (cf) => cf.companyId === companyId && cf.featureId === featureId
        )
        if (!exists) {
          return [
            ...prev,
            {
              companyId,
              featureId,
              isEnabled,
              updatedBy: actorName,
              updatedAt: now,
            },
          ]
        }
        return prev.map((cf) =>
          cf.companyId === companyId && cf.featureId === featureId
            ? { ...cf, isEnabled, updatedBy: actorName, updatedAt: now }
            : cf
        )
      })

      setAuditLogs((prev) => [
        {
          id: `aud-${Date.now()}`,
          companyId,
          moduleKey: foundModuleKey,
          featureKey: featureId,
          action: isEnabled ? "feature_enabled" : "feature_disabled",
          actorName,
          summary: `Feature '${foundFeatureName}' ${isEnabled ? "enabled" : "disabled"}.`,
          createdAt: now,
        },
        ...prev,
      ])
    },
    [hasRole, modules, user]
  )

  const submitFeatureRequest = React.useCallback(
    (input: SubmitFeatureRequestInput): FeatureRequestRecord => {
      if (!hasRole(["Super Admin"]) && !hasPermission("settings:manage")) {
        throw new Error("Unauthorized to submit feature requests.")
      }

      const now = new Date().toISOString()
      const actorName = user?.name ?? "Company Admin"
      const record: FeatureRequestRecord = {
        id: `fr-${Date.now()}`,
        companyId: input.companyId,
        requestedBy: user?.id ?? "usr-admin",
        requestedByName: actorName,
        title: input.title.trim(),
        requestType: input.requestType,
        description: input.description.trim(),
        reason: input.reason.trim(),
        expectedWorkflow: input.expectedWorkflow.trim(),
        status: "Submitted",
        reviewedBy: null,
        reviewNotes: null,
        createdAt: now,
        updatedAt: now,
      }

      setFeatureRequests((prev) => [record, ...prev])
      setAuditLogs((prev) => [
        {
          id: `aud-${Date.now()}`,
          companyId: input.companyId,
          action: "feature_request_submitted",
          actorName,
          summary: `Submitted ${input.requestType}: '${record.title}'.`,
          createdAt: now,
        },
        ...prev,
      ])

      return record
    },
    [hasPermission, hasRole, user]
  )

  const updateFeatureRequestStatus = React.useCallback(
    (requestId: string, status: FeatureRequestStatus, reviewNotes?: string) => {
      if (!hasRole(["Super Admin"])) {
        throw new Error(
          "Only Platform Super Admins can review or update feature request status."
        )
      }

      const now = new Date().toISOString()
      const actorName = user?.name ?? "Platform Super Admin"
      let targetCompanyId = ""
      let targetTitle = ""

      setFeatureRequests((prev) =>
        prev.map((req) => {
          if (req.id !== requestId) return req
          targetCompanyId = req.companyId
          targetTitle = req.title
          return {
            ...req,
            status,
            reviewedBy: actorName,
            reviewNotes: reviewNotes?.trim() || req.reviewNotes || null,
            updatedAt: now,
          }
        })
      )

      if (targetCompanyId) {
        setAuditLogs((prev) => [
          {
            id: `aud-${Date.now()}`,
            companyId: targetCompanyId,
            action: "feature_request_reviewed",
            actorName,
            summary: `Updated '${targetTitle}' status to ${status}.`,
            createdAt: now,
          },
          ...prev,
        ])
      }
    },
    [hasRole, user]
  )

  const value = React.useMemo<ModuleContextValue>(
    () => ({
      modules,
      companyModules,
      companyFeatures,
      featureRequests,
      auditLogs,
      isModuleEnabled,
      isFeatureEnabled,
      toggleCompanyModule,
      toggleCompanyFeature,
      submitFeatureRequest,
      updateFeatureRequestStatus,
    }),
    [
      modules,
      companyModules,
      companyFeatures,
      featureRequests,
      auditLogs,
      isModuleEnabled,
      isFeatureEnabled,
      toggleCompanyModule,
      toggleCompanyFeature,
      submitFeatureRequest,
      updateFeatureRequestStatus,
    ]
  )

  return (
    <ModuleContext.Provider value={value}>{children}</ModuleContext.Provider>
  )
}
