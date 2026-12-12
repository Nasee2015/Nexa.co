import type { LucideIcon } from "lucide-react"

export interface Company {
  id: string
  name: string
  code: string
  taxId?: string
  currency: string
  status: "active" | "inactive" | "pending"
  role: "Owner" | "Administrator" | "Finance Manager" | "Viewer"
}

export interface UserProfile {
  id: string
  name: string
  email: string
  role: string
  avatarUrl?: string
}

export interface NavItem {
  title: string
  href: string
  icon: LucideIcon
  badge?: string
  disabled?: boolean
  description?: string
}

export interface NavSection {
  title: string
  items: NavItem[]
}

export interface MetricCardData {
  title: string
  value: string
  change: string
  isPositive: boolean
  description: string
  badgeVariant?: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info"
}

export interface ActivityItem {
  id: string
  user: string
  userInitials: string
  action: string
  target: string
  module: string
  timeAgo: string
  badgeVariant: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info"
}

export interface UpcomingTaskItem {
  id: string
  title: string
  project: string
  dueDate: string
  priority: "Low" | "Medium" | "High" | "Critical"
  completed: boolean
  assignedTo: string
}

export type EmployeeStatus = "Active" | "On Leave" | "Onboarding" | "Inactive"

export type EmploymentType = "Full-Time" | "Part-Time" | "Contractor"

export interface EmployeeRecord {
  id: string
  employeeCode: string
  fullName: string
  email: string
  phone: string
  department: string
  jobTitle: string
  location: string
  status: EmployeeStatus
  employmentType: EmploymentType
  joinDate: string
  annualSalary: number
  remoteEligible: boolean
  notes?: string
}

export type {
  AuthActionResult,
  AuthPermission,
  AuthRole,
  AuthUserProfile,
  LoginCredentials,
  ResetPasswordPayload,
  UserSession,
} from "./auth"
