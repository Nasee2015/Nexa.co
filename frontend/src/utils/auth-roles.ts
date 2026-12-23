import type { CrmRoleKey, WaytoneAuthRole } from "@/types";

export const WAYTONE_ROLE_LABELS: Record<WaytoneAuthRole, string> = {
  ceo: "CEO",
  marketing_manager: "Marketing Manager",
  academic_counsellor: "Academic Counsellor",
  demo_mentor: "Demo Mentor",
};

export const WAYTONE_ROLE_DB_NAMES: Record<WaytoneAuthRole, string> = {
  ceo: "Company CEO",
  marketing_manager: "Marketing Manager",
  academic_counsellor: "Academic Counsellor",
  demo_mentor: "Demo Mentor",
};

export const WAYTONE_ROLE_HOME_PATH: Record<WaytoneAuthRole, string> = {
  ceo: "/dashboard/ceo",
  marketing_manager: "/dashboard/marketing",
  academic_counsellor: "/dashboard/counsellor",
  demo_mentor: "/dashboard/mentor",
};

export type WaytoneModulePermission =
  | "view_ceo_dashboard"
  | "view_marketing_dashboard"
  | "view_counsellor_dashboard"
  | "view_mentor_dashboard"
  | "view_all_leads"
  | "view_assigned_leads"
  | "create_lead"
  | "edit_lead"
  | "assign_lead"
  | "import_leads"
  | "export_leads"
  | "manage_faqs"
  | "view_faqs"
  | "manage_users"
  | "view_all_points"
  | "view_own_points"
  | "view_leaderboard"
  | "schedule_demo"
  | "submit_demo_report"
  | "view_ceo_reports";

const AUTH_ROLE_CAPABILITIES: Record<
  WaytoneAuthRole,
  Record<WaytoneModulePermission, boolean>
> = {
  ceo: {
    view_ceo_dashboard: true,
    view_marketing_dashboard: true,
    view_counsellor_dashboard: false,
    view_mentor_dashboard: false,
    view_all_leads: true,
    view_assigned_leads: true,
    create_lead: true,
    edit_lead: true,
    assign_lead: true,
    import_leads: true,
    export_leads: true,
    manage_faqs: true,
    view_faqs: true,
    manage_users: true,
    view_all_points: true,
    view_own_points: true,
    view_leaderboard: true,
    schedule_demo: true,
    submit_demo_report: true,
    view_ceo_reports: true,
  },
  marketing_manager: {
    view_ceo_dashboard: false,
    view_marketing_dashboard: true,
    view_counsellor_dashboard: false,
    view_mentor_dashboard: false,
    view_all_leads: true,
    view_assigned_leads: true,
    create_lead: true,
    edit_lead: true,
    assign_lead: true,
    import_leads: true,
    export_leads: true,
    manage_faqs: true,
    view_faqs: true,
    manage_users: false,
    view_all_points: true,
    view_own_points: true,
    view_leaderboard: true,
    schedule_demo: true,
    submit_demo_report: false,
    view_ceo_reports: false,
  },
  academic_counsellor: {
    view_ceo_dashboard: false,
    view_marketing_dashboard: false,
    view_counsellor_dashboard: true,
    view_mentor_dashboard: false,
    view_all_leads: false,
    view_assigned_leads: true,
    create_lead: true,
    edit_lead: true,
    assign_lead: false,
    import_leads: false,
    export_leads: false,
    manage_faqs: false,
    view_faqs: true,
    manage_users: false,
    view_all_points: false,
    view_own_points: true,
    view_leaderboard: true,
    schedule_demo: true,
    submit_demo_report: false,
    view_ceo_reports: false,
  },
  demo_mentor: {
    view_ceo_dashboard: false,
    view_marketing_dashboard: false,
    view_counsellor_dashboard: false,
    view_mentor_dashboard: true,
    view_all_leads: false,
    view_assigned_leads: false,
    create_lead: false,
    edit_lead: false,
    assign_lead: false,
    import_leads: false,
    export_leads: false,
    manage_faqs: false,
    view_faqs: true,
    manage_users: false,
    view_all_points: false,
    view_own_points: true,
    view_leaderboard: true,
    schedule_demo: false,
    submit_demo_report: true,
    view_ceo_reports: false,
  },
};

export function hasAuthRolePermission(
  role: WaytoneAuthRole,
  permission: WaytoneModulePermission,
): boolean {
  return AUTH_ROLE_CAPABILITIES[role][permission];
}

export function resolveWaytoneRoleFromDbName(
  roleName: string | null | undefined,
  isPlatformAdmin = false,
): WaytoneAuthRole {
  if (isPlatformAdmin) {
    return "ceo";
  }
  const normalized = (roleName ?? "").trim().toLowerCase();
  if (normalized === "company ceo" || normalized === "company admin" || normalized === "ceo") {
    return "ceo";
  }
  if (
    normalized === "marketing manager" ||
    normalized === "marketing head" ||
    normalized === "crm manager" ||
    normalized === "manager"
  ) {
    return "marketing_manager";
  }
  if (normalized === "demo mentor" || normalized === "mentor") {
    return "demo_mentor";
  }
  if (normalized === "admission counsellor" || normalized === "academic counsellor") {
    return "academic_counsellor";
  }
  return "academic_counsellor";
}

export function mapAuthRoleToCrmRoleKey(role: WaytoneAuthRole): CrmRoleKey {
  if (role === "ceo") return "company_ceo";
  if (role === "marketing_manager") return "crm_manager";
  return "crm_employee";
}

export function resolveStaffDashboardPath(
  role: WaytoneAuthRole,
  userId?: string | null,
): string {
  const basePath = WAYTONE_ROLE_HOME_PATH[role] ?? "/dashboard/counsellor";
  if (role === "ceo" || !userId || !userId.trim()) {
    return basePath;
  }
  return `${basePath}?staffId=${encodeURIComponent(userId.trim())}`;
}
