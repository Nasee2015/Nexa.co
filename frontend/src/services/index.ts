export {
  requestPasswordResetEmail,
  resolveStaffSessionFromSupabaseUser,
  signInWithEmailPassword,
  signOutStaffSession,
  updateStaffPassword,
} from "./auth";
export {
  addWaytoneLeadNote,
  changeWaytoneLeadStage,
  completeWaytoneFollowup,
  computeCrmDashboardMetrics,
  createEmptyCrmMetrics,
  createEmptyCrmWorkspaceSnapshot,
  createWaytoneLead,
  executeWaytoneBatchImport,
  exportCrmLeadsToCsv,
  fetchCrmWorkspaceSnapshot,
  fetchWaytoneLeadDetails,
  markWaytoneLeadLost,
  reassignWaytoneLead,
  rescheduleWaytoneFollowup,
  scheduleWaytoneFollowup,
  toggleWaytoneLeadSource,
  updateWaytoneLead,
  upsertWaytoneLeadSource,
} from "./crm";
export {
  assignLeadToMultipleCounsellors,
  createCrmWorkAssignment,
  deleteCrmFaq,
  fetchCrmCallLogs,
  fetchCrmCallStats,
  fetchCrmFaqs,
  fetchCrmLeaderboard,
  fetchCrmPointTransactions,
  fetchCrmStaffDirectory,
  fetchCrmWorkAssignments,
  fetchLeadCounsellors,
  fetchMarketingTeamMembers,
  fetchRoleScopedDemos,
  invokeAdminStaffManagement,
  saveCrmFaq,
  scheduleCrmDemoBooking,
  submitDemoMentorReport,
  toggleCrmFaqActive,
  updateCrmWorkAssignmentStatus,
  type CrmCallStatsSummary,
} from "./crm-operations";
export {
  createEmptyDashboardSnapshot,
  fetchWaytoneDashboardSnapshot,
} from "./dashboard";
export { WAYTONE_ORGANIZATION } from "./organization";
export {
  getSupabaseClient,
  getSupabaseConfigurationSummary,
  supabase,
} from "./supabase";
