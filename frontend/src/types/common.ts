export type PlannedModuleKey =
  | "dashboard"
  | "admissions"
  | "students"
  | "parents"
  | "courses"
  | "batches"
  | "classes"
  | "mentors"
  | "employees"
  | "hr"
  | "attendance"
  | "tasks"
  | "performance"
  | "finance"
  | "fees"
  | "reports"
  | "notifications"

export type WaytoneRoleKey =
  | "director"
  | "center_admin"
  | "admissions_counselor"
  | "mentor"
  | "hr_coordinator"
  | "finance_officer"
  | "staff"

export interface OrganizationIdentity {
  readonly code: "WAYTONE"
  readonly name: "Waytone Skill Development Centre"
  readonly architecture: "single-company"
}

export interface PlannedModuleMetadata {
  readonly key: PlannedModuleKey
  readonly name: string
  readonly description: string
  readonly status: "Planned"
  readonly stepPhase: string
}

export interface SupabaseEnvStatus {
  readonly isConfigured: boolean
  readonly url: string
  readonly anonKey: string
  readonly issue?: "missing" | "invalid_url" | "forbidden_secret_key"
  readonly message: string
}
