export type PlannedModuleKey =
  | "dashboard"
  | "crm"
  | "employees"
  | "performance"
  | "reports"
  | "notifications";

export type WaytoneRoleKey =
  | "director"
  | "center_admin"
  | "marketing_manager"
  | "admissions_counselor"
  | "demo_mentor"
  | "staff";

export interface OrganizationIdentity {
  readonly code: "WAYTONE";
  readonly name: "Waytone Skill Development Centre";
  readonly architecture: "single-company";
}

export interface PlannedModuleMetadata {
  readonly key: PlannedModuleKey;
  readonly name: string;
  readonly description: string;
  readonly status: "Planned";
  readonly stepPhase: string;
}

export interface SupabaseEnvStatus {
  readonly isConfigured: boolean;
  readonly url: string;
  readonly anonKey: string;
  readonly issue?: "missing" | "invalid_url" | "forbidden_secret_key";
  readonly message: string;
}
