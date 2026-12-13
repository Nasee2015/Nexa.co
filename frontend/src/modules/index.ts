import type { PlannedModuleMetadata } from "@/types";
import { CRM_MODULE_META } from "./crm";
import { DASHBOARD_MODULE_META } from "./dashboard";
import { EMPLOYEES_MODULE_META } from "./employees";
import { NOTIFICATIONS_MODULE_META } from "./notifications";
import { PERFORMANCE_MODULE_META } from "./performance";
import { REPORTS_MODULE_META } from "./reports";

export const WAYTONE_PLANNED_MODULES: PlannedModuleMetadata[] = [
  DASHBOARD_MODULE_META,
  CRM_MODULE_META,
  EMPLOYEES_MODULE_META,
  PERFORMANCE_MODULE_META,
  REPORTS_MODULE_META,
  NOTIFICATIONS_MODULE_META,
];
