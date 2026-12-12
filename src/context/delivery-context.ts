import * as React from "react"
import type {
  ClientRecord,
  ClientStatus,
  PricingType,
  ProjectHistoryRecord,
  ProjectPriority,
  ProjectRecord,
  ProjectServiceRecord,
  ProjectServiceStatus,
  ProjectStatus,
  ServiceRecord,
} from "@/types/delivery"

export interface CreateOrUpdateClientInput {
  id?: string
  companyId: string
  contactId?: string | null
  convertedFromLeadId?: string | null
  clientName: string
  contactPerson: string
  phone: string
  email: string
  address: string
  businessCategory: string
  status: ClientStatus
  joiningDate: string
  assignedManagerId: string | null
  notes: string
}

export interface CreateOrUpdateServiceInput {
  id?: string
  companyId: string
  serviceName: string
  description: string
  defaultPrice: number
  pricingType: PricingType
  isActive: boolean
}

export interface CreateOrUpdateProjectInput {
  id?: string
  companyId: string
  companyCode: string
  clientId: string
  projectName: string
  projectCode?: string
  managerId: string | null
  startDate: string
  endDate: string
  priority: ProjectPriority
  budget: number
  status?: ProjectStatus
  description: string
  initialServiceIds?: string[]
}

export interface AddProjectServiceInput {
  companyId: string
  projectId: string
  serviceId: string
  agreedPrice?: number
  startDate: string
  endDate: string
  status: ProjectServiceStatus
  notes: string
}

export interface DeliveryContextValue {
  clients: ClientRecord[]
  services: ServiceRecord[]
  projects: ProjectRecord[]
  projectServices: ProjectServiceRecord[]
  projectHistory: ProjectHistoryRecord[]
  saveClient: (input: CreateOrUpdateClientInput) => ClientRecord
  saveService: (input: CreateOrUpdateServiceInput) => ServiceRecord
  toggleServiceActive: (companyId: string, serviceId: string) => void
  saveProject: (input: CreateOrUpdateProjectInput) => ProjectRecord
  transitionProjectStatus: (
    companyId: string,
    projectId: string,
    nextStatus: ProjectStatus,
    notes?: string
  ) => void
  assignProjectManager: (
    companyId: string,
    projectId: string,
    managerId: string | null,
    notes?: string
  ) => void
  addProjectService: (input: AddProjectServiceInput) => ProjectServiceRecord
  updateProjectService: (
    companyId: string,
    projectServiceId: string,
    updates: Partial<
      Pick<
        ProjectServiceRecord,
        "agreedPrice" | "status" | "startDate" | "endDate" | "notes"
      >
    >
  ) => void
  removeProjectService: (companyId: string, projectServiceId: string) => void
}

export const DeliveryContext = React.createContext<
  DeliveryContextValue | undefined
>(undefined)
