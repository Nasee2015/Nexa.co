import type { PlannedModuleMetadata } from "@/types"
import { ADMISSIONS_MODULE_META } from "./admissions"
import { ATTENDANCE_MODULE_META } from "./attendance"
import { BATCHES_MODULE_META } from "./batches"
import { CLASSES_MODULE_META } from "./classes"
import { COURSES_MODULE_META } from "./courses"
import { DASHBOARD_MODULE_META } from "./dashboard"
import { EMPLOYEES_MODULE_META } from "./employees"
import { FEES_MODULE_META } from "./fees"
import { FINANCE_MODULE_META } from "./finance"
import { HR_MODULE_META } from "./hr"
import { MENTORS_MODULE_META } from "./mentors"
import { NOTIFICATIONS_MODULE_META } from "./notifications"
import { PARENTS_MODULE_META } from "./parents"
import { PERFORMANCE_MODULE_META } from "./performance"
import { REPORTS_MODULE_META } from "./reports"
import { STUDENTS_MODULE_META } from "./students"
import { TASKS_MODULE_META } from "./tasks"

export const WAYTONE_PLANNED_MODULES: PlannedModuleMetadata[] = [
  DASHBOARD_MODULE_META,
  ADMISSIONS_MODULE_META,
  STUDENTS_MODULE_META,
  PARENTS_MODULE_META,
  COURSES_MODULE_META,
  BATCHES_MODULE_META,
  CLASSES_MODULE_META,
  MENTORS_MODULE_META,
  EMPLOYEES_MODULE_META,
  HR_MODULE_META,
  ATTENDANCE_MODULE_META,
  TASKS_MODULE_META,
  PERFORMANCE_MODULE_META,
  FINANCE_MODULE_META,
  FEES_MODULE_META,
  REPORTS_MODULE_META,
  NOTIFICATIONS_MODULE_META,
]
