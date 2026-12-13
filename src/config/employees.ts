import type { EmployeeRecord, EmployeeStatus, EmploymentType } from "@/types"

export const EMPLOYEE_DEPARTMENTS = [
  "Executive",
  "Finance",
  "Engineering",
  "Sales & CRM",
  "Operations",
  "Human Resources",
  "Legal & Compliance",
] as const

export const EMPLOYEE_STATUSES: EmployeeStatus[] = [
  "Active",
  "On Leave",
  "Onboarding",
  "Inactive",
]

export const EMPLOYMENT_TYPES: EmploymentType[] = [
  "Full-Time",
  "Part-Time",
  "Contractor",
]

export const demoEmployees: EmployeeRecord[] = []
