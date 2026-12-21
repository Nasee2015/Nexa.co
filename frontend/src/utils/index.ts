export {
  hasAuthRolePermission,
  mapAuthRoleToCrmRoleKey,
  resolveWaytoneRoleFromDbName,
  WAYTONE_ROLE_DB_NAMES,
  WAYTONE_ROLE_HOME_PATH,
  WAYTONE_ROLE_LABELS,
  type WaytoneModulePermission,
} from "./auth-roles";
export { cn } from "./cn";
export {
  buildCrmActivitySeries,
  buildMarketingPeriodSeries,
  collectActivityMonths,
  formatIsoMonthLabel,
  type BuildCrmActivitySeriesParams,
  type CrmActivityBucket,
  type CrmActivityMetricMode,
  type CrmActivitySeriesResult,
  type MarketingPerformancePeriod,
  type MarketingPeriodBucket,
  type MarketingPeriodSeriesResult,
} from "./crm-analytics";
export {
  autoSuggestColumnMapping,
  buildCsvDocument,
  buildImportErrorCsv,
  buildLeadImportTemplateCsv,
  buildLeadImportTemplateXlsx,
  buildXlsxWorkbook,
  computeFileIdempotencyKey,
  CRM_IMPORT_TARGET_FIELDS,
  CRM_TEMPLATE_HEADERS,
  CRM_TEMPLATE_SAMPLE_ILLUSTRATION,
  evaluateImportRows,
  findDuplicateLeadsInMemory,
  parseCsvContent,
  parseSpreadsheetFile,
  validateAndNormalizeIndianMobile,
  type EvaluateImportParams,
  type IndianMobileValidationResult,
} from "./crm-import";
export {
  CRM_ROLE_LABELS,
  hasCrmPermission,
  mapDatabaseRoleNameToCrmRole,
  resolveCrmPermissions,
} from "./crm-permissions";
export { formatCurrencyINR } from "./currency";
export {
  computeCounsellorAdmissionLeaderboard,
  computeSourcePieBreakdown,
  filterCollection,
  formatFileSize,
  isLeadClosedForCalling,
  isLeadLostOrNotInterested,
  matchesLeadStatusFilter,
  normalizeErrorMessage,
  paginateItems,
  resolveCompactCardAppearance,
  resolveDefaultDirectContactSourceValue,
  summarizeDemoStudentOutcomes,
  WAYTONE_CALL_OUTCOME_STATUSES,
  WAYTONE_LOST_REASON_PRESETS,
  type CompactCardAppearance,
  type CompactCardStatusTone,
  type CounsellorAdmissionLeaderRow,
  type DemoStudentOutcomeBucket,
  type DemoStudentOutcomesSummary,
  type DemoStudentOutcomeSummaryItem,
  type PaginationSlice,
  type SourcePieBreakdownResult,
  type SourcePieSlice,
} from "./data";
export {
  formatDate,
  formatDateTime,
  getCurrentIstMonthKey,
  getIstDateOffsetIso,
  getIstMonthStartIso,
  getTodayIstIso,
  IST_TIMEZONE,
  toIstDateIso,
} from "./date";
export {
  buildWhatsAppFollowupMessage,
  buildWhatsAppFollowupUrl,
  toTelHref,
  toWhatsAppPhoneDigits,
  WAYTONE_WHATSAPP_FOLLOWUP_TEMPLATE,
} from "@/config/whatsapp";
export { getSupabaseEnvStatus } from "./env";
export { formatPhoneNumber, normalizePhoneNumber } from "./phone";
export {
  validateDateRange,
  validateEmail,
  validateNumberRange,
  validatePhone,
  validateRecordFields,
  validateRequired,
  type FieldValidator,
  type ValidationErrors,
  type ValidationRules,
} from "./validation";
