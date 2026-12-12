import { normalizePhone } from "@/services/crm"
import type { ContactRecord, CrmStaffMember, LeadRecord } from "@/types/crm"
import type { ImportEntityType, ImportFieldDef, ValidatedImportRow } from "@/types/data-ops"
import type { ClientRecord, ProjectRecord, ServiceRecord } from "@/types/delivery"
import type { ExpenseRecord, IncomeRecord } from "@/types/finance"
import type { TaskRecord } from "@/types/tasks"

export const ENTITY_IMPORT_SCHEMAS: Record<
  ImportEntityType,
  { label: string; fields: ImportFieldDef[] }
> = {
  crm_leads: {
    label: "CRM Leads",
    fields: [
      { key: "leadName", label: "Lead Name", required: true, type: "string" },
      { key: "email", label: "Email", required: false, type: "email" },
      { key: "phone", label: "Phone", required: false, type: "string" },
      { key: "priority", label: "Priority", required: false, type: "string" },
      { key: "notes", label: "Notes", required: false, type: "string" },
    ],
  },
  contacts: {
    label: "Contacts",
    fields: [
      { key: "contactName", label: "Contact Name", required: true, type: "string" },
      { key: "phone", label: "Phone", required: true, type: "string" },
      { key: "email", label: "Email", required: false, type: "email" },
      { key: "contactType", label: "Contact Type", required: false, type: "string" },
      { key: "address", label: "Address", required: false, type: "string" },
    ],
  },
  clients: {
    label: "Clients",
    fields: [
      { key: "clientName", label: "Client Name", required: true, type: "string" },
      { key: "contactPerson", label: "Contact Person", required: true, type: "string" },
      { key: "phone", label: "Phone", required: false, type: "string" },
      { key: "email", label: "Email", required: false, type: "email" },
      { key: "businessCategory", label: "Business Category", required: false, type: "string" },
    ],
  },
  employees: {
    label: "Employees",
    fields: [
      { key: "employeeCode", label: "Employee Code", required: true, type: "string" },
      { key: "name", label: "Full Name", required: true, type: "string" },
      { key: "role", label: "Role / Designation", required: true, type: "string" },
      { key: "email", label: "Email", required: false, type: "email" },
    ],
  },
  services: {
    label: "Services",
    fields: [
      { key: "serviceName", label: "Service Name", required: true, type: "string" },
      { key: "defaultPrice", label: "Default Price", required: true, type: "number" },
      { key: "pricingType", label: "Pricing Type", required: false, type: "string" },
      { key: "description", label: "Description", required: false, type: "string" },
    ],
  },
  projects: {
    label: "Projects",
    fields: [
      { key: "projectName", label: "Project Name", required: true, type: "string" },
      { key: "clientName", label: "Client Name", required: true, type: "string" },
      { key: "budget", label: "Budget", required: false, type: "number" },
      { key: "startDate", label: "Start Date", required: false, type: "date" },
      { key: "endDate", label: "End Date", required: false, type: "date" },
    ],
  },
  tasks: {
    label: "Tasks",
    fields: [
      { key: "title", label: "Task Title", required: true, type: "string" },
      { key: "projectCode", label: "Project Code", required: false, type: "string" },
      { key: "deadline", label: "Deadline (YYYY-MM-DD)", required: false, type: "date" },
      { key: "priority", label: "Priority", required: false, type: "string" },
      { key: "description", label: "Description", required: false, type: "string" },
    ],
  },
  income_records: {
    label: "Income Records",
    fields: [
      { key: "amount", label: "Amount", required: true, type: "number" },
      { key: "receivedDate", label: "Received Date", required: true, type: "date" },
      { key: "referenceNo", label: "Reference No", required: false, type: "string" },
      { key: "notes", label: "Notes", required: false, type: "string" },
    ],
  },
  expense_records: {
    label: "Expense Records",
    fields: [
      { key: "title", label: "Expense Title", required: true, type: "string" },
      { key: "vendorName", label: "Vendor Name", required: true, type: "string" },
      { key: "amount", label: "Amount", required: true, type: "number" },
      { key: "expenseDate", label: "Expense Date", required: true, type: "date" },
      { key: "notes", label: "Notes", required: false, type: "string" },
    ],
  },
}

export function suggestColumnMapping(
  headers: string[],
  entityType: ImportEntityType
): Record<string, string> {
  const fields = ENTITY_IMPORT_SCHEMAS[entityType].fields
  const mapping: Record<string, string> = {}

  for (const field of fields) {
    const cleanField = field.key.toLowerCase()
    const cleanLabel = field.label.toLowerCase().replace(/[^a-z0-9]/g, "")
    const match = headers.find((h) => {
      const norm = h.toLowerCase().replace(/[^a-z0-9]/g, "")
      return (
        norm === cleanField ||
        norm === cleanLabel ||
        norm.includes(cleanField) ||
        cleanLabel.includes(norm)
      )
    })
    mapping[field.key] = match ?? ""
  }

  return mapping
}

export function validateAndDetectImportDuplicates(params: {
  companyId: string
  entityType: ImportEntityType
  rows: Array<Record<string, string>>
  mapping: Record<string, string>
  existingLeads: LeadRecord[]
  existingContacts: ContactRecord[]
  existingClients: ClientRecord[]
  existingStaff: CrmStaffMember[]
  existingServices: ServiceRecord[]
  existingProjects: ProjectRecord[]
  existingTasks: TaskRecord[]
  existingIncome: IncomeRecord[]
  existingExpenses: ExpenseRecord[]
}): ValidatedImportRow[] {
  const {
    companyId,
    entityType,
    rows,
    mapping,
    existingLeads,
    existingContacts,
    existingClients,
    existingStaff,
    existingServices,
    existingProjects,
    existingTasks,
    existingIncome,
    existingExpenses,
  } = params

  const schema = ENTITY_IMPORT_SCHEMAS[entityType]

  return rows.map((rawRow, idx) => {
    const rowNumber = idx + 2
    const mapped: Record<string, string> = {}
    for (const f of schema.fields) {
      const col = mapping[f.key]
      mapped[f.key] = col ? (rawRow[col] ?? "").trim() : ""
    }

    let errorMessage: string | null = null
    for (const f of schema.fields) {
      const val = mapped[f.key]
      if (f.required && !val) {
        errorMessage = `Missing required field "${f.label}".`
        break
      }
      if (val && f.type === "number") {
        const num = Number(val)
        if (!Number.isFinite(num) || num <= 0) {
          errorMessage = `Field "${f.label}" must be a positive number.`
          break
        }
      }
      if (val && f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
        errorMessage = `Invalid email address "${val}".`
        break
      }
      if (val && f.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(val)) {
        errorMessage = `Field "${f.label}" must use YYYY-MM-DD format.`
        break
      }
    }

    let duplicateMatchLabel: string | null = null
    if (!errorMessage) {
      if (entityType === "crm_leads") {
        const np = normalizePhone(mapped.phone)
        const em = mapped.email.toLowerCase()
        const match = existingLeads.find(
          (l) =>
            l.companyId === companyId &&
            ((np.length >= 6 && l.normalizedPhone === np) ||
              (em && l.email.toLowerCase() === em))
        )
        if (match) {
          duplicateMatchLabel = `Possible duplicate lead: ${match.leadName} (${match.phone || match.email})`
        }
      } else if (entityType === "contacts") {
        const np = normalizePhone(mapped.phone)
        const match = existingContacts.find(
          (c) =>
            c.companyId === companyId &&
            np.length >= 6 &&
            c.normalizedPhone === np
        )
        if (match) {
          duplicateMatchLabel = `Matching contact: ${match.contactName}`
        }
      } else if (entityType === "clients") {
        const nameLower = mapped.clientName.toLowerCase()
        const np = normalizePhone(mapped.phone)
        const match = existingClients.find(
          (c) =>
            c.companyId === companyId &&
            (c.clientName.toLowerCase() === nameLower ||
              (np.length >= 6 && c.normalizedPhone === np))
        )
        if (match) {
          duplicateMatchLabel = `Existing client: ${match.clientName}`
        }
      } else if (entityType === "employees") {
        const nameLower = mapped.name.toLowerCase()
        const codeLower = mapped.employeeCode.toLowerCase()
        const match = existingStaff.find(
          (s) =>
            s.companyId === companyId &&
            (s.name.toLowerCase() === nameLower ||
              s.id.toLowerCase() === codeLower)
        )
        if (match) {
          duplicateMatchLabel = `Existing employee record: ${match.name}`
        }
      } else if (entityType === "services") {
        const sLower = mapped.serviceName.toLowerCase()
        const match = existingServices.find(
          (s) =>
            s.companyId === companyId && s.serviceName.toLowerCase() === sLower
        )
        if (match) {
          duplicateMatchLabel = `Existing service: ${match.serviceName}`
        }
      } else if (entityType === "projects") {
        const pLower = mapped.projectName.toLowerCase()
        const match = existingProjects.find(
          (p) =>
            p.companyId === companyId && p.projectName.toLowerCase() === pLower
        )
        if (match) {
          duplicateMatchLabel = `Existing project: ${match.projectCode} ${match.projectName}`
        }
      } else if (entityType === "tasks") {
        const tLower = mapped.title.toLowerCase()
        const match = existingTasks.find(
          (t) => t.companyId === companyId && t.title.toLowerCase() === tLower
        )
        if (match) {
          duplicateMatchLabel = `Similar task exists: ${match.title}`
        }
      } else if (entityType === "income_records") {
        const amt = Number(mapped.amount)
        const match = existingIncome.find(
          (i) =>
            i.companyId === companyId &&
            i.receivedDate === mapped.receivedDate &&
            i.amount === amt
        )
        if (match) {
          duplicateMatchLabel = `Matching income receipt on ${match.receivedDate}`
        }
      } else if (entityType === "expense_records") {
        const amt = Number(mapped.amount)
        const match = existingExpenses.find(
          (e) =>
            e.companyId === companyId &&
            e.expenseDate === mapped.expenseDate &&
            e.amount === amt &&
            e.vendorName.toLowerCase() === mapped.vendorName.toLowerCase()
        )
        if (match) {
          duplicateMatchLabel = `Matching vendor bill: ${match.title}`
        }
      }
    }

    return {
      rowNumber,
      rawRow,
      mapped,
      isValid: errorMessage === null,
      isDuplicate: duplicateMatchLabel !== null,
      duplicateMatchLabel,
      errorMessage,
    }
  })
}
