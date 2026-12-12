export type ClientStatus =
  | "Onboarding"
  | "Active"
  | "On Hold"
  | "Inactive"
  | "Archived"

export interface ClientRecord {
  id: string
  companyId: string
  contactId: string | null
  convertedFromLeadId: string | null
  clientName: string
  contactPerson: string
  phone: string
  normalizedPhone: string
  email: string
  address: string
  businessCategory: string
  status: ClientStatus
  joiningDate: string
  assignedManagerId: string | null
  notes: string
  createdAt: string
  updatedAt: string
}

export type PricingType = "One-Time" | "Monthly" | "Custom"

export interface ServiceRecord {
  id: string
  companyId: string
  serviceName: string
  description: string
  defaultPrice: number
  pricingType: PricingType
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type ProjectPriority = "Low" | "Medium" | "High" | "Critical"

export type ProjectStatus =
  | "Draft"
  | "Planned"
  | "Active"
  | "On Hold"
  | "Completed"
  | "Cancelled"

export interface ProjectRecord {
  id: string
  companyId: string
  clientId: string
  projectName: string
  projectCode: string
  managerId: string | null
  startDate: string
  endDate: string
  priority: ProjectPriority
  budget: number
  status: ProjectStatus
  description: string
  createdBy: string
  createdAt: string
  updatedAt: string
}

export type ProjectServiceStatus =
  | "Planned"
  | "Active"
  | "Paused"
  | "Completed"
  | "Cancelled"

export interface ProjectServiceRecord {
  id: string
  companyId: string
  projectId: string
  serviceId: string
  agreedPrice: number
  pricingTypeSnapshot: PricingType
  startDate: string
  endDate: string
  status: ProjectServiceStatus
  notes: string
  createdAt: string
  updatedAt: string
}

export type ProjectHistoryEventType =
  | "project_created"
  | "status_changed"
  | "manager_assigned"
  | "service_added"
  | "service_updated"
  | "budget_updated"
  | "schedule_updated"

export interface ProjectHistoryRecord {
  id: string
  companyId: string
  projectId: string
  eventType: ProjectHistoryEventType
  fromStatus?: ProjectStatus
  toStatus?: ProjectStatus
  fromManagerId?: string | null
  toManagerId?: string | null
  changedBy: string
  changedAt: string
  notes: string
}
