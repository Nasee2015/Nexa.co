import type { CrmPermissionKey, CrmRoleKey } from "@/types";

export const CRM_ROLE_LABELS: Record<CrmRoleKey, string> = {
  super_admin: "Super Admin",
  company_ceo: "Company CEO",
  crm_manager: "CRM Manager",
  crm_employee: "CRM Employee",
};

const ROLE_PERMISSION_MATRIX: Record<CrmRoleKey, Record<CrmPermissionKey, boolean>> = {
  super_admin: {
    view_all_leads: true,
    view_assigned_leads: true,
    create_lead: true,
    edit_lead: true,
    assign_lead: true,
    import_leads: true,
    export_leads: true,
    delete_lead: true,
    manage_sources: true,
    view_reports: true,
  },
  company_ceo: {
    view_all_leads: true,
    view_assigned_leads: true,
    create_lead: true,
    edit_lead: true,
    assign_lead: true,
    import_leads: true,
    export_leads: true,
    delete_lead: true,
    manage_sources: true,
    view_reports: true,
  },
  crm_manager: {
    view_all_leads: true,
    view_assigned_leads: true,
    create_lead: true,
    edit_lead: true,
    assign_lead: true,
    import_leads: true,
    export_leads: true,
    delete_lead: false,
    manage_sources: true,
    view_reports: true,
  },
  crm_employee: {
    view_all_leads: false,
    view_assigned_leads: true,
    create_lead: true,
    edit_lead: true,
    assign_lead: false,
    import_leads: false,
    export_leads: false,
    delete_lead: false,
    manage_sources: false,
    view_reports: false,
  },
};

export function resolveCrmPermissions(role: CrmRoleKey): Record<CrmPermissionKey, boolean> {
  return ROLE_PERMISSION_MATRIX[role];
}

export function hasCrmPermission(role: CrmRoleKey, permission: CrmPermissionKey): boolean {
  return ROLE_PERMISSION_MATRIX[role][permission];
}

export function mapDatabaseRoleNameToCrmRole(roleName: string | null | undefined, isPlatformAdmin = false): CrmRoleKey {
  if (isPlatformAdmin) {
    return "super_admin";
  }
  const normalized = (roleName ?? "").trim().toLowerCase();
  if (normalized === "company ceo" || normalized === "company admin") {
    return "company_ceo";
  }
  if (
    normalized === "crm manager" ||
    normalized === "manager" ||
    normalized === "marketing manager" ||
    normalized === "marketing head"
  ) {
    return "crm_manager";
  }
  return "crm_employee";
}
