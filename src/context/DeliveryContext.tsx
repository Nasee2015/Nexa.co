import * as React from "react"
import {
  initialClients,
  initialProjectHistory,
  initialProjects,
  initialProjectServices,
  initialServices,
} from "@/config/delivery-demo"
import { useAuth } from "@/hooks/use-auth"
import { useCrm } from "@/hooks/use-crm"
import { normalizePhone } from "@/services/crm"
import {
  canTransitionProjectStatus,
  findExistingClientMatch,
  generateNextProjectCode,
} from "@/services/delivery"
import type {
  ClientRecord,
  ProjectHistoryRecord,
  ProjectRecord,
  ProjectServiceRecord,
  ProjectStatus,
  ServiceRecord,
} from "@/types/delivery"
import {
  DeliveryContext,
  type AddProjectServiceInput,
  type CreateOrUpdateClientInput,
  type CreateOrUpdateProjectInput,
  type CreateOrUpdateServiceInput,
  type DeliveryContextValue,
} from "./delivery-context"

export interface DeliveryProviderProps {
  children: React.ReactNode
}

export const DeliveryProvider: React.FC<DeliveryProviderProps> = ({
  children,
}) => {
  const { user } = useAuth()
  const { staff } = useCrm()
  const actorName = user?.name ?? "Delivery Manager"

  const [clients, setClients] = React.useState<ClientRecord[]>(initialClients)
  const [services, setServices] =
    React.useState<ServiceRecord[]>(initialServices)
  const [projects, setProjects] =
    React.useState<ProjectRecord[]>(initialProjects)
  const [projectServices, setProjectServices] = React.useState<
    ProjectServiceRecord[]
  >(initialProjectServices)
  const [projectHistory, setProjectHistory] = React.useState<
    ProjectHistoryRecord[]
  >(initialProjectHistory)

  const assertValidCompanyMember = React.useCallback(
    (companyId: string, memberId: string | null) => {
      if (!memberId) return
      const valid = staff.some(
        (m) =>
          m.id === memberId && m.companyId === companyId && m.isActiveMember
      )
      if (!valid) {
        throw new Error(
          "Assigned manager must hold an active membership in the current company."
        )
      }
    },
    [staff]
  )

  const saveClient = React.useCallback(
    (input: CreateOrUpdateClientInput): ClientRecord => {
      assertValidCompanyMember(input.companyId, input.assignedManagerId)
      const now = new Date().toISOString()

      if (input.convertedFromLeadId) {
        const { exactConvertedLeadClient } = findExistingClientMatch(
          clients,
          input.companyId,
          {
            leadId: input.convertedFromLeadId,
            excludeClientId: input.id,
          }
        )
        if (exactConvertedLeadClient) {
          throw new Error(
            `Client "${exactConvertedLeadClient.clientName}" already exists for this converted lead.`
          )
        }
      }

      if (input.id) {
        const existingClient = clients.find(
          (c) => c.id === input.id && c.companyId === input.companyId
        )
        if (!existingClient) {
          throw new Error("Client record not found in active company.")
        }
        const updatedClient: ClientRecord = {
          ...existingClient,
          contactId: input.contactId ?? existingClient.contactId,
          clientName: input.clientName.trim(),
          contactPerson: input.contactPerson.trim(),
          phone: input.phone.trim(),
          normalizedPhone: normalizePhone(input.phone),
          email: input.email.trim(),
          address: input.address.trim(),
          businessCategory: input.businessCategory.trim(),
          status: input.status,
          joiningDate: input.joiningDate,
          assignedManagerId: input.assignedManagerId,
          notes: input.notes.trim(),
          updatedAt: now,
        }
        setClients((prev) =>
          prev.map((c) => (c.id === updatedClient.id ? updatedClient : c))
        )
        return updatedClient
      }

      const created: ClientRecord = {
        id: `cli-${Date.now().toString(36)}`,
        companyId: input.companyId,
        contactId: input.contactId ?? null,
        convertedFromLeadId: input.convertedFromLeadId ?? null,
        clientName: input.clientName.trim(),
        contactPerson: input.contactPerson.trim(),
        phone: input.phone.trim(),
        normalizedPhone: normalizePhone(input.phone),
        email: input.email.trim(),
        address: input.address.trim(),
        businessCategory: input.businessCategory.trim(),
        status: input.status,
        joiningDate: input.joiningDate,
        assignedManagerId: input.assignedManagerId,
        notes: input.notes.trim(),
        createdAt: now,
        updatedAt: now,
      }
      setClients((prev) => [created, ...prev])
      return created
    },
    [clients, assertValidCompanyMember]
  )

  const saveService = React.useCallback(
    (input: CreateOrUpdateServiceInput): ServiceRecord => {
      const now = new Date().toISOString()
      const duplicateName = services.some(
        (s) =>
          s.companyId === input.companyId &&
          s.id !== input.id &&
          s.serviceName.trim().toLowerCase() ===
            input.serviceName.trim().toLowerCase()
      )
      if (duplicateName) {
        throw new Error(
          `A service named "${input.serviceName.trim()}" already exists in this company catalog.`
        )
      }

      if (input.id) {
        const existingService = services.find(
          (s) => s.id === input.id && s.companyId === input.companyId
        )
        if (!existingService) {
          throw new Error("Service not found in active company.")
        }
        // Updating catalog defaultPrice preserves existing project_services.agreedPrice snapshots
        const updated: ServiceRecord = {
          ...existingService,
          serviceName: input.serviceName.trim(),
          description: input.description.trim(),
          defaultPrice: Math.max(0, input.defaultPrice),
          pricingType: input.pricingType,
          isActive: input.isActive,
          updatedAt: now,
        }
        setServices((prev) =>
          prev.map((s) => (s.id === updated.id ? updated : s))
        )
        return updated
      }

      const created: ServiceRecord = {
        id: `srv-${Date.now().toString(36)}`,
        companyId: input.companyId,
        serviceName: input.serviceName.trim(),
        description: input.description.trim(),
        defaultPrice: Math.max(0, input.defaultPrice),
        pricingType: input.pricingType,
        isActive: input.isActive,
        createdAt: now,
        updatedAt: now,
      }
      setServices((prev) => [created, ...prev])
      return created
    },
    [services]
  )

  const toggleServiceActive = React.useCallback(
    (companyId: string, serviceId: string) => {
      const now = new Date().toISOString()
      setServices((prev) =>
        prev.map((s) =>
          s.id === serviceId && s.companyId === companyId
            ? { ...s, isActive: !s.isActive, updatedAt: now }
            : s
        )
      )
    },
    []
  )

  const saveProject = React.useCallback(
    (input: CreateOrUpdateProjectInput): ProjectRecord => {
      assertValidCompanyMember(input.companyId, input.managerId)

      const clientValid = clients.some(
        (c) => c.id === input.clientId && c.companyId === input.companyId
      )
      if (!clientValid) {
        throw new Error("Selected client does not belong to the active company.")
      }

      const now = new Date().toISOString()

      if (input.id) {
        const existing = projects.find(
          (p) => p.id === input.id && p.companyId === input.companyId
        )
        if (!existing) {
          throw new Error("Project not found in active company.")
        }

        const nextCode = (input.projectCode?.trim() || existing.projectCode)
          .toUpperCase()
        const codeCollision = projects.some(
          (p) =>
            p.companyId === input.companyId &&
            p.id !== existing.id &&
            p.projectCode.toUpperCase() === nextCode
        )
        if (codeCollision) {
          throw new Error(`Project code ${nextCode} already exists in company.`)
        }

        const nextStatus = input.status ?? existing.status
        if (!canTransitionProjectStatus(existing.status, nextStatus)) {
          throw new Error(
            `Controlled workflow blocks transitioning from ${existing.status} directly to ${nextStatus}.`
          )
        }

        const updated: ProjectRecord = {
          ...existing,
          clientId: input.clientId,
          projectName: input.projectName.trim(),
          projectCode: nextCode,
          managerId: input.managerId,
          startDate: input.startDate,
          endDate: input.endDate,
          priority: input.priority,
          budget: Math.max(0, input.budget),
          status: nextStatus,
          description: input.description.trim(),
          updatedAt: now,
        }

        setProjects((prev) =>
          prev.map((p) => (p.id === updated.id ? updated : p))
        )

        const historyEntries: ProjectHistoryRecord[] = []
        if (existing.status !== nextStatus) {
          historyEntries.push({
            id: `ph-${Date.now().toString(36)}-st`,
            companyId: input.companyId,
            projectId: existing.id,
            eventType: "status_changed",
            fromStatus: existing.status,
            toStatus: nextStatus,
            changedBy: actorName,
            changedAt: now,
            notes: `Status transitioned from ${existing.status} to ${nextStatus}.`,
          })
        }
        if (existing.managerId !== input.managerId) {
          historyEntries.push({
            id: `ph-${Date.now().toString(36)}-mg`,
            companyId: input.companyId,
            projectId: existing.id,
            eventType: "manager_assigned",
            fromManagerId: existing.managerId,
            toManagerId: input.managerId,
            changedBy: actorName,
            changedAt: now,
            notes: input.managerId
              ? "Project manager updated."
              : "Project manager unassigned.",
          })
        }
        if (historyEntries.length > 0) {
          setProjectHistory((prev) => [...historyEntries, ...prev])
        }

        return updated
      }

      const generatedCode = input.projectCode?.trim()
        ? input.projectCode.trim().toUpperCase()
        : generateNextProjectCode(input.companyId, input.companyCode, projects)

      const duplicateCode = projects.some(
        (p) =>
          p.companyId === input.companyId &&
          p.projectCode.toUpperCase() === generatedCode
      )
      if (duplicateCode) {
        throw new Error(
          `Project code ${generatedCode} already exists in this company.`
        )
      }

      const initialStatus: ProjectStatus = input.status ?? "Planned"
      const created: ProjectRecord = {
        id: `prj-${Date.now().toString(36)}`,
        companyId: input.companyId,
        clientId: input.clientId,
        projectName: input.projectName.trim(),
        projectCode: generatedCode,
        managerId: input.managerId,
        startDate: input.startDate,
        endDate: input.endDate,
        priority: input.priority,
        budget: Math.max(0, input.budget),
        status: initialStatus,
        description: input.description.trim(),
        createdBy: actorName,
        createdAt: now,
        updatedAt: now,
      }

      setProjects((prev) => [created, ...prev])

      const historyLogs: ProjectHistoryRecord[] = [
        {
          id: `ph-${Date.now().toString(36)}`,
          companyId: input.companyId,
          projectId: created.id,
          eventType: "project_created",
          toStatus: initialStatus,
          toManagerId: created.managerId,
          changedBy: actorName,
          changedAt: now,
          notes: `Project created with code ${created.projectCode}.`,
        },
      ]

      if (input.initialServiceIds && input.initialServiceIds.length > 0) {
        const addedItems: ProjectServiceRecord[] = []
        for (const srvId of input.initialServiceIds) {
          const srv = services.find(
            (s) => s.id === srvId && s.companyId === input.companyId
          )
          if (!srv) continue
          addedItems.push({
            id: `ps-${Date.now().toString(36)}-${srv.id}`,
            companyId: input.companyId,
            projectId: created.id,
            serviceId: srv.id,
            agreedPrice: srv.defaultPrice,
            pricingTypeSnapshot: srv.pricingType,
            startDate: created.startDate,
            endDate: created.endDate,
            status: "Planned",
            notes: `Added at initial catalog rate (${srv.defaultPrice}).`,
            createdAt: now,
            updatedAt: now,
          })
          historyLogs.unshift({
            id: `ph-${Date.now().toString(36)}-${srv.id}`,
            companyId: input.companyId,
            projectId: created.id,
            eventType: "service_added",
            changedBy: actorName,
            changedAt: now,
            notes: `Added ${srv.serviceName} at agreed price $${srv.defaultPrice}.`,
          })
        }
        if (addedItems.length > 0) {
          setProjectServices((prev) => [...addedItems, ...prev])
        }
      }

      setProjectHistory((prev) => [...historyLogs, ...prev])
      return created
    },
    [clients, projects, services, actorName, assertValidCompanyMember]
  )

  const transitionProjectStatus = React.useCallback(
    (
      companyId: string,
      projectId: string,
      nextStatus: ProjectStatus,
      notes?: string
    ) => {
      const target = projects.find(
        (p) => p.id === projectId && p.companyId === companyId
      )
      if (!target) {
        throw new Error("Project not found in active company.")
      }
      if (!canTransitionProjectStatus(target.status, nextStatus)) {
        throw new Error(
          `Controlled transition denied: ${target.status} -> ${nextStatus}.`
        )
      }
      if (target.status === nextStatus) return

      const now = new Date().toISOString()
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId && p.companyId === companyId
            ? { ...p, status: nextStatus, updatedAt: now }
            : p
        )
      )
      setProjectHistory((prev) => [
        {
          id: `ph-${Date.now().toString(36)}`,
          companyId,
          projectId,
          eventType: "status_changed",
          fromStatus: target.status,
          toStatus: nextStatus,
          changedBy: actorName,
          changedAt: now,
          notes:
            notes?.trim() ||
            `Status transitioned from ${target.status} to ${nextStatus}.`,
        },
        ...prev,
      ])
    },
    [projects, actorName]
  )

  const assignProjectManager = React.useCallback(
    (
      companyId: string,
      projectId: string,
      managerId: string | null,
      notes?: string
    ) => {
      assertValidCompanyMember(companyId, managerId)
      const target = projects.find(
        (p) => p.id === projectId && p.companyId === companyId
      )
      if (!target) {
        throw new Error("Project not found in active company.")
      }

      const now = new Date().toISOString()
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId && p.companyId === companyId
            ? { ...p, managerId, updatedAt: now }
            : p
        )
      )
      setProjectHistory((prev) => [
        {
          id: `ph-${Date.now().toString(36)}`,
          companyId,
          projectId,
          eventType: "manager_assigned",
          fromManagerId: target.managerId,
          toManagerId: managerId,
          changedBy: actorName,
          changedAt: now,
          notes:
            notes?.trim() ||
            (managerId
              ? "Project manager assigned."
              : "Project manager unassigned."),
        },
        ...prev,
      ])
    },
    [projects, actorName, assertValidCompanyMember]
  )

  const addProjectService = React.useCallback(
    (input: AddProjectServiceInput): ProjectServiceRecord => {
      const proj = projects.find(
        (p) => p.id === input.projectId && p.companyId === input.companyId
      )
      if (!proj) {
        throw new Error("Project does not belong to the active company.")
      }
      const srv = services.find(
        (s) => s.id === input.serviceId && s.companyId === input.companyId
      )
      if (!srv) {
        throw new Error("Selected service does not belong to the active company.")
      }

      const now = new Date().toISOString()
      const finalPrice =
        input.agreedPrice !== undefined
          ? Math.max(0, input.agreedPrice)
          : srv.defaultPrice

      const created: ProjectServiceRecord = {
        id: `ps-${Date.now().toString(36)}`,
        companyId: input.companyId,
        projectId: input.projectId,
        serviceId: input.serviceId,
        agreedPrice: finalPrice,
        pricingTypeSnapshot: srv.pricingType,
        startDate: input.startDate,
        endDate: input.endDate,
        status: input.status,
        notes: input.notes.trim(),
        createdAt: now,
        updatedAt: now,
      }

      setProjectServices((prev) => [created, ...prev])
      setProjectHistory((prev) => [
        {
          id: `ph-${Date.now().toString(36)}`,
          companyId: input.companyId,
          projectId: input.projectId,
          eventType: "service_added",
          changedBy: actorName,
          changedAt: now,
          notes: `Added ${srv.serviceName} (${srv.pricingType}) at agreed price $${finalPrice.toLocaleString()}.`,
        },
        ...prev,
      ])
      return created
    },
    [projects, services, actorName]
  )

  const updateProjectService = React.useCallback(
    (
      companyId: string,
      projectServiceId: string,
      updates: Partial<
        Pick<
          ProjectServiceRecord,
          "agreedPrice" | "status" | "startDate" | "endDate" | "notes"
        >
      >
    ) => {
      const target = projectServices.find(
        (ps) => ps.id === projectServiceId && ps.companyId === companyId
      )
      if (!target) return

      const now = new Date().toISOString()
      setProjectServices((prev) =>
        prev.map((ps) =>
          ps.id === projectServiceId && ps.companyId === companyId
            ? {
                ...ps,
                ...updates,
                agreedPrice:
                  updates.agreedPrice !== undefined
                    ? Math.max(0, updates.agreedPrice)
                    : ps.agreedPrice,
                updatedAt: now,
              }
            : ps
        )
      )
      setProjectHistory((prev) => [
        {
          id: `ph-${Date.now().toString(36)}`,
          companyId,
          projectId: target.projectId,
          eventType: "service_updated",
          changedBy: actorName,
          changedAt: now,
          notes: `Updated project service (${updates.status ?? target.status}, agreed price $${(updates.agreedPrice ?? target.agreedPrice).toLocaleString()}).`,
        },
        ...prev,
      ])
    },
    [projectServices, actorName]
  )

  const removeProjectService = React.useCallback(
    (companyId: string, projectServiceId: string) => {
      setProjectServices((prev) =>
        prev.filter(
          (ps) => !(ps.id === projectServiceId && ps.companyId === companyId)
        )
      )
    },
    []
  )

  const value = React.useMemo<DeliveryContextValue>(
    () => ({
      clients,
      services,
      projects,
      projectServices,
      projectHistory,
      saveClient,
      saveService,
      toggleServiceActive,
      saveProject,
      transitionProjectStatus,
      assignProjectManager,
      addProjectService,
      updateProjectService,
      removeProjectService,
    }),
    [
      clients,
      services,
      projects,
      projectServices,
      projectHistory,
      saveClient,
      saveService,
      toggleServiceActive,
      saveProject,
      transitionProjectStatus,
      assignProjectManager,
      addProjectService,
      updateProjectService,
      removeProjectService,
    ]
  )

  return (
    <DeliveryContext.Provider value={value}>
      {children}
    </DeliveryContext.Provider>
  )
}
