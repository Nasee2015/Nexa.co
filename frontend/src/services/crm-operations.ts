import type {
  AuthenticatedStaffSession,
  CrmAdmissionPaymentMode,
  CrmAdmissionRecord,
  CrmAvailableDemoBookedStudent,
  CrmAvailableUnassignedLead,
  CrmCallLogRecord,
  CrmCurrentStudentRecord,
  CrmDemoBookingRecord,
  CrmDemoMentorLeaderboardEntry,
  CrmDemoReportHistoryRecord,
  CrmDemoReportInput,
  CrmDemoReportRecord,
  CrmDemoStatusHistoryRecord,
  CrmEmployeeOption,
  CrmEvaluatedAdmissionImportRow,
  CrmFaqQuestionRecord,
  CrmFaqRecord,
  CrmLeadAcquisitionCostRecord,
  CrmLeadCostAuditRecord,
  CrmLeadCounsellorRecord,
  CrmLeadDeleteRequestRecord,
  CrmLeaderboardEntry,
  CrmLeadPriority,
  CrmLeadRecord,
  CrmLeadSource,
  CrmMarketingCampaignRecord,
  CrmMarketingCampaignReportRecord,
  CrmPackageOption,
  CrmPointTransactionRecord,
  CrmScoreboardEntry,
  CrmScoreboardPeriod,
  CrmSourcePerformanceRow,
  CrmTeamMemberRecord,
  CrmWorkAssignmentRecord,
  DemoLeaderboardPeriod,
  DemoSessionStatus,
  MarketingCampaignAimItem,
  MarketingCampaignAimReportUpdate,
  MarketingCampaignStatus,
  StaffAccountAuditRecord,
  StaffAccountRecord,
  TeamChatMessageRecord,
  TeamChatMessageType,
  TeamChatStatus,
  WaytoneAuthRole,
} from "@/types";
import {
  getTodayIstIso,
  isLeadGrabLockedForUser,
  resolveLeadCanonicalStage,
  resolveWaytoneRoleFromDbName,
  toIstDateIso,
  WAYTONE_ROLE_DB_NAMES,
  WAYTONE_ROLE_LABELS,
  type CounsellorOverallScoreboardRow,
  type CounsellorRankingCriterion,
} from "@/utils";
import { changeWaytoneLeadStage } from "./crm";
import { supabase } from "./supabase";

export interface CrmCallStatsSummary {
  readonly totalCalls: number;
  readonly connectedCalls: number;
  readonly staffCallCounts: Array<{
    employeeId: string;
    totalCalls: number;
    connectedCalls: number;
  }>;
  readonly myTotalCallsToday: number;
  readonly myConnectedCalls: number;
}

export async function fetchCrmCallStats(
  companyId: string,
  userId: string | null,
): Promise<CrmCallStatsSummary> {
  if (!supabase) {
    return {
      totalCalls: 0,
      connectedCalls: 0,
      staffCallCounts: [],
      myTotalCallsToday: 0,
      myConnectedCalls: 0,
    };
  }

  const { data, error } = await supabase
    .from("lead_interactions")
    .select("employee_id, interaction_type, outcome, interaction_date")
    .eq("company_id", companyId)
    .eq("interaction_type", "Call");

  if (error || !data) {
    return {
      totalCalls: 0,
      connectedCalls: 0,
      staffCallCounts: [],
      myTotalCallsToday: 0,
      myConnectedCalls: 0,
    };
  }

  const todayIso = getTodayIstIso();
  const perStaff = new Map<string, { totalCalls: number; connectedCalls: number }>();
  let connectedCalls = 0;
  let myTotalCallsToday = 0;
  let myConnectedCalls = 0;

  for (const row of data) {
    const isConnected = (row.outcome ?? "").trim().toLowerCase() === "connected";
    if (isConnected) {
      connectedCalls += 1;
    }

    const empKey = row.employee_id ?? "unassigned";
    const entry = perStaff.get(empKey) ?? { totalCalls: 0, connectedCalls: 0 };
    entry.totalCalls += 1;
    if (isConnected) entry.connectedCalls += 1;
    perStaff.set(empKey, entry);

    if (userId && row.employee_id === userId) {
      if (toIstDateIso(row.interaction_date) === todayIso) {
        myTotalCallsToday += 1;
      }
      if (isConnected) {
        myConnectedCalls += 1;
      }
    }
  }

  return {
    totalCalls: data.length,
    connectedCalls,
    staffCallCounts: Array.from(perStaff.entries()).map(([employeeId, counts]) => ({
      employeeId,
      ...counts,
    })),
    myTotalCallsToday,
    myConnectedCalls,
  };
}

export async function fetchCrmLeaderboard(
  companyId: string,
): Promise<CrmLeaderboardEntry[]> {
  if (!supabase) return [];

  const { data, error } = await supabase.rpc("get_crm_leaderboard", {
    p_company_id: companyId,
  });
  if (error || !Array.isArray(data)) {
    return [];
  }

  return data.map((row) => ({
    membershipId: String(row.membership_id),
    userId: String(row.user_id),
    fullName: String(row.full_name ?? "Staff"),
    roleName: String(row.role_name ?? "Staff"),
    counsellorPoints: Number(row.counsellor_points ?? 0),
    demoMentorPoints: Number(row.demo_mentor_points ?? 0),
    totalPoints: Number(row.total_points ?? 0),
  }));
}

export async function fetchCrmActivityMonths(companyId: string): Promise<string[]> {
  if (!supabase) return [];

  const { data, error } = await supabase.rpc("get_crm_activity_months", {
    p_company_id: companyId,
  });
  if (error || !Array.isArray(data)) {
    return [];
  }

  return data
    .map((row) => String(row.month_key ?? ""))
    .filter((m) => /^\d{4}-\d{2}$/.test(m));
}

export async function fetchCounsellorLeadingPointsScoreboard(
  companyId: string,
  startIso: string,
  endIso: string,
  criterion: CounsellorRankingCriterion = "call_connected",
): Promise<CounsellorOverallScoreboardRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase.rpc("get_counsellor_leading_points_scoreboard", {
    p_company_id: companyId,
    p_start_date: startIso,
    p_end_date: endIso,
    p_criterion: criterion,
  });
  if (error || !Array.isArray(data)) {
    throw new Error(error?.message ?? "Failed to load Academic Counsellor Leading Points.");
  }

  return data.map((row) => ({
    rank: Number(row.rank_position ?? 1),
    userId: String(row.user_id),
    fullName: String(row.full_name ?? "Counsellor"),
    callConnected: Number(row.call_connected ?? 0),
    processingStageCount: Number(row.processing_stage_count ?? 0),
    demoConverted: Number(row.demo_converted ?? 0),
    stuckStageCount: Number(row.stuck_stage_count ?? 0),
    deadStageCount: Number(row.dead_stage_count ?? 0),
    admissions: Number(row.admissions ?? 0),
    score: Number(row.score ?? 0),
    criterionValue: Number(row.criterion_value ?? 0),
  }));
}

export async function fetchCrmScoreboard(
  companyId: string,
  period: CrmScoreboardPeriod = "live",
): Promise<CrmScoreboardEntry[]> {
  if (!supabase) return [];

  const { data, error } = await supabase.rpc("get_crm_scoreboard", {
    p_company_id: companyId,
    p_period: period,
  });
  if (error || !Array.isArray(data)) {
    return [];
  }

  return data.map((row) => ({
    rank: Number(row.rank_position ?? 1),
    membershipId: String(row.membership_id),
    userId: String(row.user_id),
    fullName: String(row.full_name ?? "Staff"),
    roleName: String(row.role_name ?? "Staff"),
    demosCount: Number(row.demos_count ?? 0),
    admissionsCount: Number(row.admissions_count ?? 0),
    counsellorPoints: Number(row.counsellor_points ?? 0),
    demoMentorPoints: Number(row.demo_mentor_points ?? 0),
    totalPoints: Number(row.total_points ?? 0),
  }));
}

export async function fetchCrmPointTransactions(
  companyId: string,
  employees: readonly CrmEmployeeOption[],
): Promise<CrmPointTransactionRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("point_transactions")
    .select(
      "id, membership_id, point_category, transaction_type, points, status, reason, demo_id, student_id, mentor_id, admission_id, lead_id, created_at",
    )
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error || !data) {
    return [];
  }

  const byMembership = new Map(employees.map((e) => [e.membershipId, e.fullName]));
  const byUser = new Map(employees.map((e) => [e.userId, e.fullName]));

  return data.map((row) => ({
    id: row.id,
    membershipId: row.membership_id,
    staffName:
      (row.mentor_id ? byUser.get(row.mentor_id) : undefined) ??
      byMembership.get(row.membership_id) ??
      "Staff Member",
    pointCategory: row.point_category ?? "Task",
    transactionType: row.transaction_type,
    points: Number(row.points ?? 0),
    status: row.status,
    reason: row.reason ?? "",
    demoId: row.demo_id ?? null,
    studentId: row.student_id ?? null,
    mentorId: row.mentor_id ?? null,
    admissionId: row.admission_id ?? null,
    leadId: row.lead_id ?? null,
    createdAt: row.created_at,
  }));
}

export async function fetchRoleScopedDemos(
  companyId: string,
  session: AuthenticatedStaffSession | null,
  employees: readonly CrmEmployeeOption[],
): Promise<CrmDemoBookingRecord[]> {
  if (!supabase || !session) return [];

  const empMap = new Map(employees.map((e) => [e.userId, e.fullName]));

  // Uses SECURITY DEFINER RPC so Demo Mentors only see strictly assigned demo details without accessing full leads table
  const [{ data: rpcRows, error: rpcErr }, { data: reportRows }] = await Promise.all([
    supabase.rpc("get_demo_mentor_assigned_demos", { p_company_id: companyId }),
    supabase.from("crm_demo_reports").select("demo_id").eq("company_id", companyId),
  ]);

  if (rpcErr || !Array.isArray(rpcRows)) {
    return [];
  }

  const reportedDemoIds = new Set((reportRows ?? []).map((r) => String(r.demo_id)));

  // Supplement mentor/counsellor names if accessible
  const { data: demoMetaRows } = await supabase
    .from("crm_demos")
    .select("id, mentor_id, counsellor_id")
    .eq("company_id", companyId);
  const metaMap = new Map((demoMetaRows ?? []).map((m) => [m.id, m]));

  return rpcRows.map((row) => {
    const meta = metaMap.get(row.demo_id);
    const rawMentorId = (row.mentor_id ?? meta?.mentor_id ?? null) as string | null;
    const mentorId = rawMentorId ? String(rawMentorId) : "";
    const counsellorId = (row.counsellor_id ?? meta?.counsellor_id ?? null) as string | null;
    return {
      demoId: row.demo_id,
      leadId: row.lead_id,
      studentId: row.student_id ?? null,
      mentorId,
      mentorName: rawMentorId ? empMap.get(String(rawMentorId)) ?? "Mentor" : "Unassigned",
      counsellorId,
      counsellorName: counsellorId ? empMap.get(counsellorId) ?? "Counsellor" : "—",
      studentName: row.student_name ?? "",
      parentName: row.parent_name ?? "",
      primaryPhone: row.primary_phone ?? "",
      courseInterested: row.course_interested ?? "",
      assignedDate: String(row.assigned_date ?? row.scheduled_date ?? ""),
      scheduledDate: row.scheduled_date,
      scheduledTime: row.scheduled_time ?? "",
      status: row.status,
      admissionStatus: (row.admission_status ?? "Pending") as CrmDemoBookingRecord["admissionStatus"],
      notes: row.notes ?? "",
      hasReport: reportedDemoIds.has(row.demo_id),
    };
  });
}

export async function updateDemoBookingStatus(
  companyId: string,
  demoId: string,
  status: DemoSessionStatus,
  notes?: string,
): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const payload: { status: DemoSessionStatus; notes?: string } = { status };
  if (typeof notes === "string" && notes.trim()) {
    payload.notes = notes.trim();
  }

  const { error } = await supabase
    .from("crm_demos")
    .update(payload)
    .eq("id", demoId)
    .eq("company_id", companyId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchDemoReports(companyId: string): Promise<CrmDemoReportRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("crm_demo_reports")
    .select(
      "id, company_id, demo_id, student_name, parent_name, demo_date, demo_status, student_participation, learning_level, speaking_confidence, student_response, parent_feedback, mentor_remarks, admission_recommendation, next_followup_requirement, submitted_by, created_at, updated_at",
    )
    .eq("company_id", companyId)
    .order("updated_at", { ascending: false });

  if (error || !data) return [];

  return data.map((r) => ({
    id: r.id,
    companyId: r.company_id,
    demoId: r.demo_id,
    studentName: r.student_name ?? "",
    parentName: r.parent_name ?? "",
    demoDate: r.demo_date,
    demoStatus: r.demo_status as DemoSessionStatus,
    studentParticipation: r.student_participation ?? "",
    learningLevel: r.learning_level ?? "",
    speakingConfidence: r.speaking_confidence ?? "",
    studentResponse: r.student_response ?? "",
    parentFeedback: r.parent_feedback ?? "",
    mentorRemarks: r.mentor_remarks ?? "",
    admissionRecommendation: r.admission_recommendation ?? "",
    nextFollowupRequirement: r.next_followup_requirement ?? "",
    submittedBy: r.submitted_by ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function fetchDemoReportHistory(
  companyId: string,
  demoId: string,
): Promise<CrmDemoReportHistoryRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("crm_demo_report_history")
    .select("id, report_id, demo_id, version_number, snapshot, edited_by, recorded_at")
    .eq("company_id", companyId)
    .eq("demo_id", demoId)
    .order("version_number", { ascending: false })
    .limit(20);

  if (error || !data) return [];

  return data.map((row) => {
    const snap = (row.snapshot ?? {}) as Record<string, unknown>;
    return {
      id: String(row.id),
      reportId: String(row.report_id),
      demoId: String(row.demo_id),
      versionNumber: Number(row.version_number ?? 1),
      snapshot: {
        demoDate: String(snap.demo_date ?? ""),
        demoStatus: String(snap.demo_status ?? ""),
        studentParticipation: String(snap.student_participation ?? ""),
        learningLevel: String(snap.learning_level ?? ""),
        speakingConfidence: String(snap.speaking_confidence ?? ""),
        studentResponse: String(snap.student_response ?? ""),
        parentFeedback: String(snap.parent_feedback ?? ""),
        mentorRemarks: String(snap.mentor_remarks ?? ""),
        admissionRecommendation: String(snap.admission_recommendation ?? ""),
        nextFollowupRequirement: String(snap.next_followup_requirement ?? ""),
      },
      editedBy: row.edited_by ? String(row.edited_by) : null,
      recordedAt: String(row.recorded_at ?? ""),
    };
  });
}

export async function fetchDemoStatusHistory(
  companyId: string,
): Promise<CrmDemoStatusHistoryRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("crm_demo_status_history")
    .select("id, demo_id, from_status, to_status, changed_by, changed_at, notes")
    .eq("company_id", companyId)
    .order("changed_at", { ascending: false })
    .limit(100);

  if (error || !data) return [];

  return data.map((row) => ({
    id: row.id,
    demoId: row.demo_id,
    fromStatus: row.from_status ?? null,
    toStatus: row.to_status,
    changedBy: row.changed_by ?? null,
    changedAt: row.changed_at,
    notes: row.notes ?? "",
  }));
}

export async function fetchDemoMentorLeaderboard(
  companyId: string,
  period: DemoLeaderboardPeriod,
): Promise<CrmDemoMentorLeaderboardEntry[]> {
  if (!supabase) return [];

  const { data, error } = await supabase.rpc("get_demo_mentor_leaderboard", {
    p_company_id: companyId,
    p_period: period,
  });

  if (error || !Array.isArray(data)) return [];

  return data.map((row) => ({
    rank: Number(row.rank_position ?? 1),
    userId: String(row.user_id),
    mentorName: String(row.mentor_name ?? "Demo Mentor"),
    completedDemos: Number(row.completed_demos ?? 0),
    admissionsWon: Number(row.admissions_won ?? 0),
    totalPoints: Number(row.total_points ?? 0),
  }));
}

export async function scheduleCrmDemoBooking(params: {
  companyId: string;
  leadId: string;
  studentId: string | null;
  mentorId?: string | null;
  counsellorId: string | null;
  scheduledDate: string;
  scheduledTime: string;
  notes: string;
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: userData } = await supabase.auth.getUser();

  const { error } = await supabase.from("crm_demos").insert({
    company_id: params.companyId,
    lead_id: params.leadId,
    student_id: params.studentId,
    mentor_id: params.mentorId?.trim() || null,
    counsellor_id: params.counsellorId,
    scheduled_date: params.scheduledDate,
    scheduled_time: params.scheduledTime.trim(),
    status: "Scheduled",
    notes: params.notes.trim(),
    created_by: userData.user?.id ?? null,
  });

  if (error) throw new Error(error.message);
}

export async function submitDemoMentorReport(
  companyId: string,
  report: CrmDemoReportInput,
): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: userData } = await supabase.auth.getUser();

  const { error: demoErr } = await supabase
    .from("crm_demos")
    .update({ status: report.demoStatus })
    .eq("id", report.demoId)
    .eq("company_id", companyId);
  if (demoErr) throw new Error(demoErr.message);

  const { error: reportErr } = await supabase.from("crm_demo_reports").upsert(
    {
      company_id: companyId,
      demo_id: report.demoId,
      student_name: report.studentName.trim(),
      parent_name: report.parentName.trim(),
      demo_date: report.demoDate,
      demo_status: report.demoStatus,
      student_participation: report.studentParticipation.trim(),
      learning_level: report.learningLevel.trim(),
      speaking_confidence: report.speakingConfidence.trim(),
      student_response: report.studentResponse.trim(),
      parent_feedback: report.parentFeedback.trim(),
      mentor_remarks: report.mentorRemarks.trim(),
      admission_recommendation: report.admissionRecommendation.trim(),
      next_followup_requirement: report.nextFollowupRequirement.trim(),
      submitted_by: userData.user?.id ?? null,
    },
    { onConflict: "demo_id" },
  );

  if (reportErr) throw new Error(reportErr.message);
}

export async function fetchCrmFaqs(companyId: string): Promise<CrmFaqRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("crm_faqs")
    .select("id, company_id, category, question, answer, is_active, created_at, updated_at")
    .eq("company_id", companyId)
    .order("category", { ascending: true })
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  return data.map((row) => ({
    id: row.id,
    companyId: row.company_id,
    category: row.category,
    question: row.question,
    answer: row.answer,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function saveCrmFaq(params: {
  companyId: string;
  id?: string;
  category: string;
  question: string;
  answer: string;
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: userData } = await supabase.auth.getUser();

  if (params.id) {
    const { error } = await supabase
      .from("crm_faqs")
      .update({
        category: params.category.trim(),
        question: params.question.trim(),
        answer: params.answer.trim(),
        updated_by: userData.user?.id ?? null,
      })
      .eq("id", params.id)
      .eq("company_id", params.companyId);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await supabase.from("crm_faqs").insert({
    company_id: params.companyId,
    category: params.category.trim(),
    question: params.question.trim(),
    answer: params.answer.trim(),
    is_active: true,
    created_by: userData.user?.id ?? null,
    updated_by: userData.user?.id ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function toggleCrmFaqActive(
  companyId: string,
  faqId: string,
  isActive: boolean,
): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase
    .from("crm_faqs")
    .update({ is_active: isActive })
    .eq("id", faqId)
    .eq("company_id", companyId);
  if (error) throw new Error(error.message);
}

export async function deleteCrmFaq(companyId: string, faqId: string): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase
    .from("crm_faqs")
    .delete()
    .eq("id", faqId)
    .eq("company_id", companyId);
  if (error) throw new Error(error.message);
}

export async function fetchCrmStaffDirectory(
  companyId: string,
): Promise<StaffAccountRecord[]> {
  if (!supabase) return [];

  const [{ data, error }, { data: profiles }] = await Promise.all([
    supabase
      .from("company_memberships")
      .select("id, user_id, designation, team_name, reporting_manager_id, status, created_at, roles(name)")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("user_profiles")
      .select("id, full_name, email, phone, alternate_phone, account_status, last_login_at"),
  ]);

  if (error || !data) return [];

  const profileById = new Map(
    (profiles ?? []).map((p) => [
      p.id as string,
      p as {
        id: string;
        full_name?: string;
        email?: string;
        phone?: string;
        alternate_phone?: string;
        account_status?: string;
        last_login_at?: string | null;
      },
    ]),
  );

  const nameByUserId = new Map<string, string>();
  for (const row of data) {
    const profile = profileById.get(row.user_id);
    if (profile?.full_name || profile?.email) {
      nameByUserId.set(row.user_id, profile.full_name || profile.email || "Staff Member");
    }
  }

  return data.map((row) => {
    const profile = profileById.get(row.user_id) ?? null;
    const roleRel = row.roles as { name?: string } | null;
    const roleName = roleRel?.name ?? row.designation ?? "Academic Counsellor";
    const resolvedRole = resolveWaytoneRoleFromDbName(roleName, false);
    const managerId = (row.reporting_manager_id as string | null | undefined) ?? null;

    return {
      userId: row.user_id,
      membershipId: row.id,
      fullName: profile?.full_name || "Staff Member",
      email: profile?.email || "",
      phone: profile?.phone || profile?.alternate_phone || "",
      role: resolvedRole,
      roleName: WAYTONE_ROLE_LABELS[resolvedRole],
      teamName: (row.team_name as string | null | undefined) ?? "",
      reportingManagerId: managerId,
      reportingManagerName: managerId ? nameByUserId.get(managerId) ?? "Manager" : "—",
      accountStatus:
        row.status === "active" && (profile?.account_status ?? "active") === "active"
          ? "active"
          : "inactive",
      lastLoginAt: profile?.last_login_at ?? null,
      createdAt: row.created_at,
    };
  });
}

export async function invokeAdminStaffManagement(payload: {
  action: "create_staff" | "update_staff" | "toggle_status" | "reset_password" | "set_password";
  companyId: string;
  userId?: string;
  email?: string;
  password?: string;
  fullName?: string;
  phone?: string;
  role?: WaytoneAuthRole;
  teamName?: string;
  reportingManagerId?: string | null;
  accountStatus?: "active" | "inactive";
  isActive?: boolean;
  redirectTo?: string;
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data, error } = await supabase.functions.invoke("crm-admin-users", {
    body: {
      ...payload,
      roleName: payload.role ? WAYTONE_ROLE_DB_NAMES[payload.role] : undefined,
    },
  });

  if (error) {
    throw new Error(error.message);
  }
  const respError = (data as { error?: string } | null)?.error;
  if (respError) {
    throw new Error(respError);
  }
}

export async function fetchStaffAccountAuditLogs(
  companyId: string,
  staffDirectory: readonly StaffAccountRecord[] = [],
): Promise<StaffAccountAuditRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase.rpc("get_staff_account_audit_logs", {
    p_company_id: companyId,
  });

  if (error || !Array.isArray(data)) return [];

  const nameMap = new Map(staffDirectory.map((s) => [s.userId, s.fullName]));
  return data.map((row) => ({
    id: String(row.id),
    action: String(row.action ?? ""),
    actorId: row.actor_id ? String(row.actor_id) : null,
    actorName: String(row.actor_name ?? "Administrator"),
    targetUserId: row.target_user_id ? String(row.target_user_id) : null,
    targetUserName: row.target_user_id
      ? nameMap.get(String(row.target_user_id)) ?? String(row.details?.full_name ?? "Staff Member")
      : "—",
    details: (row.details as Record<string, unknown>) ?? {},
    createdAt: String(row.created_at ?? ""),
  }));
}

export async function fetchMarketingTeamMembers(
  companyId: string,
  managerUserId: string | null,
): Promise<CrmTeamMemberRecord[]> {
  if (!supabase) return [];

  let query = supabase
    .from("crm_team_members")
    .select("id, company_id, manager_user_id, member_user_id, is_active")
    .eq("company_id", companyId)
    .eq("is_active", true);

  if (managerUserId) {
    query = query.eq("manager_user_id", managerUserId);
  }

  const { data, error } = await query;
  if (error || !data) return [];

  return data.map((row) => ({
    id: row.id,
    companyId: row.company_id,
    managerUserId: row.manager_user_id,
    memberUserId: row.member_user_id,
    isActive: row.is_active,
  }));
}

export async function fetchLeadCounsellors(
  companyId: string,
  staffDirectory: readonly StaffAccountRecord[] | readonly CrmEmployeeOption[],
): Promise<CrmLeadCounsellorRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("lead_counsellors")
    .select("id, lead_id, counsellor_user_id, assignment_role, assigned_at")
    .eq("company_id", companyId)
    .eq("is_active", true)
    .order("assigned_at", { ascending: false });

  if (error || !data) return [];

  const nameMap = new Map(staffDirectory.map((s) => [s.userId, s.fullName]));
  return data.map((row) => ({
    id: row.id,
    leadId: row.lead_id,
    counsellorUserId: row.counsellor_user_id,
    counsellorName: nameMap.get(row.counsellor_user_id) ?? "Counsellor",
    assignmentRole: row.assignment_role as "Primary" | "Supporting",
    assignedAt: row.assigned_at,
  }));
}

export async function assignLeadToMultipleCounsellors(input: {
  companyId: string;
  leadId: string;
  primaryUserId: string;
  supportingUserIds: string[];
  reason?: string;
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { error } = await supabase.rpc("assign_lead_counsellors", {
    p_company_id: input.companyId,
    p_lead_id: input.leadId,
    p_primary_user_id: input.primaryUserId,
    p_supporting_user_ids: input.supportingUserIds,
    p_reason: input.reason ?? "Assigned by Marketing Head",
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchCrmWorkAssignments(
  companyId: string,
  staffDirectory: readonly StaffAccountRecord[] | readonly CrmEmployeeOption[],
): Promise<CrmWorkAssignmentRecord[]> {
  if (!supabase) return [];

  const { data: rows, error } = await supabase
    .from("crm_work_assignments")
    .select(
      "id, company_id, lead_id, title, instructions, priority, due_date, status, created_by, review_notes, reviewed_at, created_at, crm_work_assignment_assignees(id, assignment_id, assignee_user_id, progress_status, completion_notes, completed_at)",
    )
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (error || !rows) return [];

  const nameMap = new Map(staffDirectory.map((s) => [s.userId, s.fullName]));

  return rows.map((row) => {
    const rawAssignees = Array.isArray(row.crm_work_assignment_assignees)
      ? (row.crm_work_assignment_assignees as Array<{
          id: string;
          assignment_id: string;
          assignee_user_id: string;
          progress_status: "Pending" | "In Progress" | "Completed" | "Reviewed";
          completion_notes: string;
          completed_at: string | null;
        }>)
      : [];

    return {
      id: row.id,
      companyId: row.company_id,
      leadId: row.lead_id,
      title: row.title,
      instructions: row.instructions ?? "",
      priority: row.priority as CrmWorkAssignmentRecord["priority"],
      dueDate: row.due_date,
      status: row.status as CrmWorkAssignmentRecord["status"],
      createdBy: row.created_by,
      reviewNotes: row.review_notes ?? "",
      reviewedAt: row.reviewed_at,
      createdAt: row.created_at,
      assignees: rawAssignees.map((a) => ({
        id: a.id,
        assignmentId: a.assignment_id,
        assigneeUserId: a.assignee_user_id,
        assigneeName: nameMap.get(a.assignee_user_id) ?? "Counsellor",
        progressStatus: a.progress_status,
        completionNotes: a.completion_notes ?? "",
        completedAt: a.completed_at,
      })),
    };
  });
}

export async function createCrmWorkAssignment(input: {
  companyId: string;
  leadId?: string | null;
  title: string;
  instructions: string;
  priority: "Low" | "Medium" | "High" | "Urgent";
  dueDate: string | null;
  assigneeUserIds: string[];
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  if (input.assigneeUserIds.length === 0) {
    throw new Error("Select at least one counsellor to assign this work.");
  }

  const { data: userData } = await supabase.auth.getUser();

  const { data: created, error: createErr } = await supabase
    .from("crm_work_assignments")
    .insert({
      company_id: input.companyId,
      lead_id: input.leadId || null,
      title: input.title.trim(),
      instructions: input.instructions.trim(),
      priority: input.priority,
      due_date: input.dueDate || null,
      status: "Pending",
      created_by: userData.user?.id ?? null,
    })
    .select("id")
    .single();

  if (createErr || !created) {
    throw new Error(createErr?.message ?? "Failed to create work assignment.");
  }

  const uniqueAssignees = Array.from(new Set(input.assigneeUserIds.filter(Boolean)));
  const { error: assignErr } = await supabase.from("crm_work_assignment_assignees").insert(
    uniqueAssignees.map((uid) => ({
      company_id: input.companyId,
      assignment_id: created.id,
      assignee_user_id: uid,
      progress_status: "Pending",
    })),
  );

  if (assignErr) {
    throw new Error(assignErr.message);
  }
}

export async function updateCrmWorkAssignmentStatus(input: {
  companyId: string;
  assignmentId: string;
  status: CrmWorkAssignmentRecord["status"];
  reviewNotes?: string;
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: userData } = await supabase.auth.getUser();

  const { error } = await supabase
    .from("crm_work_assignments")
    .update({
      status: input.status,
      review_notes: input.reviewNotes ?? "",
      reviewed_by: input.status === "Reviewed" ? userData.user?.id ?? null : null,
      reviewed_at: input.status === "Reviewed" ? new Date().toISOString() : null,
    })
    .eq("id", input.assignmentId)
    .eq("company_id", input.companyId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchCrmCallLogs(
  companyId: string,
  staffDirectory: readonly StaffAccountRecord[] | readonly CrmEmployeeOption[],
): Promise<CrmCallLogRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("lead_interactions")
    .select("id, lead_id, employee_id, interaction_date, outcome, notes")
    .eq("company_id", companyId)
    .eq("interaction_type", "Call")
    .order("interaction_date", { ascending: false })
    .limit(500);

  if (error || !data) return [];

  const nameMap = new Map(staffDirectory.map((s) => [s.userId, s.fullName]));
  return data.map((row) => ({
    id: row.id,
    leadId: row.lead_id,
    employeeId: row.employee_id ?? "",
    employeeName: row.employee_id ? nameMap.get(row.employee_id) ?? "Counsellor" : "Staff",
    interactionDate: row.interaction_date,
    outcome: row.outcome ?? "",
    notes: row.notes ?? "",
  }));
}

export async function fetchCrmInteractionNotes(
  companyId: string,
): Promise<Array<{ id: string; leadId: string; employeeId: string; interactionDate: string; notes: string }>> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("lead_interactions")
    .select("id, lead_id, employee_id, interaction_date, notes")
    .eq("company_id", companyId)
    .order("interaction_date", { ascending: false })
    .limit(500);

  if (error || !data) return [];

  return data
    .filter((row) => typeof row.notes === "string" && row.notes.trim().length > 0)
    .map((row) => ({
      id: row.id,
      leadId: row.lead_id,
      employeeId: row.employee_id ?? "",
      interactionDate: row.interaction_date,
      notes: row.notes ?? "",
    }));
}

export async function fetchAvailableUnassignedLeads(
  companyId: string,
  limit = 5000,
): Promise<CrmAvailableUnassignedLead[]> {
  if (!supabase) return [];

  const { data, error } = await supabase.rpc("get_available_unassigned_leads", {
    p_company_id: companyId,
    p_limit: limit,
  });

  if (error || !Array.isArray(data)) return [];

  return data.map((row) => ({
    leadId: String(row.lead_id),
    leadName: String(row.lead_name ?? ""),
    parentName: String(row.parent_name ?? ""),
    phone: String(row.phone ?? ""),
    studentName: String(row.student_name ?? ""),
    gradeClass: String(row.grade_class ?? ""),
    courseInterested: String(row.course_interested ?? ""),
    sourceName: String(row.source_name ?? "Direct"),
    stageName: String(row.stage_name ?? "New Enquiry"),
    priority: String(row.priority ?? "NORMAL"),
    notes: String(row.notes ?? ""),
    createdAt: String(row.created_at ?? ""),
  }));
}

export async function grabNextUnassignedLeads(
  companyId: string,
  count = 10,
): Promise<Array<{ leadId: string; leadName: string }>> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data, error } = await supabase.rpc("grab_next_unassigned_leads", {
    p_company_id: companyId,
    p_limit: count,
  });

  if (error) throw new Error(error.message);
  if (!Array.isArray(data)) return [];

  return data.map((row) => ({
    leadId: String(row.assigned_lead_id),
    leadName: String(row.lead_name ?? "Lead"),
  }));
}

export async function selfAssignAvailableLead(
  companyId: string,
  leadId: string,
): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { error } = await supabase.rpc("self_assign_available_lead", {
    p_company_id: companyId,
    p_lead_id: leadId,
  });
  if (error) throw new Error(error.message);
}

/**
 * Assigns up to `limit` (default 10) available unassigned leads matching a chosen
 * Lead Source / Course selection atomically via `self_assign_available_lead`.
 * Skips any lead claimed concurrently by another counsellor cleanly.
 */
export async function grabAvailableLeadsBySelection(params: {
  companyId: string;
  candidates: ReadonlyArray<{ leadId: string; leadName: string; notes?: string | null }>;
  limit?: number;
  currentUserId?: string | null;
}): Promise<Array<{ leadId: string; leadName: string }>> {
  const { companyId, candidates, limit = 10, currentUserId = null } = params;
  if (!supabase) throw new Error("Supabase is not configured.");
  const targetCount = Math.min(Math.max(limit, 1), 10);
  const assigned: Array<{ leadId: string; leadName: string }> = [];

  for (const candidate of candidates) {
    if (assigned.length >= targetCount) break;
    if (currentUserId && isLeadGrabLockedForUser(candidate, currentUserId)) {
      continue;
    }
    try {
      await selfAssignAvailableLead(companyId, candidate.leadId);
      assigned.push({ leadId: candidate.leadId, leadName: candidate.leadName || "Lead" });
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : "";
      if (msg.includes("already been assigned") || msg.includes("unique_violation")) {
        continue;
      }
      throw err;
    }
  }

  return assigned;
}

export async function fetchAvailableDemoBookedStudents(
  companyId: string,
  limit = 50,
): Promise<CrmAvailableDemoBookedStudent[]> {
  if (!supabase) return [];

  const { data, error } = await supabase.rpc("get_available_demo_booked_students", {
    p_company_id: companyId,
    p_limit: limit,
  });

  if (error || !Array.isArray(data)) return [];

  return data.map((row) => ({
    leadId: String(row.lead_id),
    studentId: (row.student_id as string | null | undefined) ?? null,
    counsellorId: (row.counsellor_id as string | null | undefined) ?? null,
    counsellorName: String(row.counsellor_name ?? "Counsellor"),
    studentName: String(row.student_name ?? ""),
    parentName: String(row.parent_name ?? ""),
    primaryPhone: String(row.primary_phone ?? ""),
    courseInterested: String(row.course_interested ?? ""),
    priority: String(row.priority ?? "NORMAL"),
    enquiryDate: String(row.enquiry_date ?? ""),
    createdAt: String(row.created_at ?? ""),
    notes: String(row.notes ?? ""),
  }));
}

export async function grabDemoBookedStudents(
  companyId: string,
  limit = 5,
): Promise<Array<{ demoId: string; leadId: string; studentName: string }>> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data, error } = await supabase.rpc("grab_demo_students", {
    p_company_id: companyId,
    p_limit: limit,
  });

  if (error) throw new Error(error.message);
  if (!Array.isArray(data)) return [];

  return data.map((row) => ({
    demoId: String(row.demo_id),
    leadId: String(row.lead_id),
    studentName: String(row.student_name ?? "Student"),
  }));
}

export async function selfAssignDemoBookedStudent(
  companyId: string,
  leadId: string,
  scheduledDate?: string | null,
  scheduledTime = "10:30 AM",
): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data, error } = await supabase.rpc("self_assign_demo_student", {
    p_company_id: companyId,
    p_lead_id: leadId,
    p_scheduled_date: scheduledDate || null,
    p_scheduled_time: scheduledTime,
  });

  if (error) throw new Error(error.message);
  return String(data ?? "");
}

export async function submitCounsellorCallReport(input: {
  companyId: string;
  leadId: string;
  callResult: string;
  parentResponse: string;
  studentRequirement: string;
  courseDiscussed: string;
  notes: string;
  followupRequired: boolean;
  nextFollowupDate: string | null;
  nextFollowupTime: string;
}): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data, error } = await supabase.rpc("submit_counsellor_call_report", {
    p_company_id: input.companyId,
    p_lead_id: input.leadId,
    p_call_result: input.callResult,
    p_parent_response: input.parentResponse,
    p_student_requirement: input.studentRequirement,
    p_course_discussed: input.courseDiscussed,
    p_notes: input.notes,
    p_followup_required: input.followupRequired,
    p_next_followup_date: input.nextFollowupDate || null,
    p_next_followup_time: input.nextFollowupTime,
  });

  if (error) throw new Error(error.message);
  return String(data ?? "");
}

export async function scheduleCounsellorDemoBooking(input: {
  companyId: string;
  leadId: string;
  studentName: string;
  parentName: string;
  scheduledDate: string;
  scheduledTime: string;
  preferredTimeSlot: string;
  mentorId?: string | null;
  priority: CrmLeadPriority;
  notes?: string;
}): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data, error } = await supabase.rpc("schedule_counsellor_demo_booking", {
    p_company_id: input.companyId,
    p_lead_id: input.leadId,
    p_student_name: input.studentName,
    p_parent_name: input.parentName,
    p_scheduled_date: input.scheduledDate,
    p_scheduled_time: input.scheduledTime,
    p_preferred_time_slot: input.preferredTimeSlot,
    p_mentor_id: input.mentorId?.trim() || null,
    p_priority: input.priority,
    p_notes: input.notes ?? "",
  });

  if (error) throw new Error(error.message);
  return String(data ?? "");
}

export async function updateLeadPriorityValue(
  companyId: string,
  leadId: string,
  priority: CrmLeadPriority,
): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { error } = await supabase
    .from("leads")
    .update({ priority })
    .eq("id", leadId)
    .eq("company_id", companyId);
  if (error) throw new Error(error.message);
}

export async function fetchCrmPackages(companyId: string): Promise<CrmPackageOption[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("crm_packages")
    .select("id, name, default_amount, description")
    .eq("company_id", companyId)
    .eq("is_active", true)
    .order("name", { ascending: true });

  if (error || !data) return [];

  return data.map((r) => ({
    id: r.id,
    name: r.name,
    defaultAmount: Number(r.default_amount ?? 0),
    description: r.description ?? "",
  }));
}

export async function fetchCrmAdmissionRecords(
  companyId: string,
  staffDirectory: readonly StaffAccountRecord[] | readonly CrmEmployeeOption[],
): Promise<CrmAdmissionRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("crm_admission_records")
    .select(
      "id, lead_id, counsellor_id, student_name, parent_name, package_name, package_amount, paid_amount, balance_amount, payment_date, payment_mode, transaction_reference, admission_notes, confirmed_at",
    )
    .eq("company_id", companyId)
    .order("confirmed_at", { ascending: false });

  if (error || !data) return [];

  const nameMap = new Map(staffDirectory.map((s) => [s.userId, s.fullName]));
  return data.map((r) => ({
    id: r.id,
    leadId: r.lead_id,
    counsellorId: r.counsellor_id ?? null,
    counsellorName: r.counsellor_id ? nameMap.get(r.counsellor_id) ?? "Counsellor" : "—",
    studentName: r.student_name ?? "",
    parentName: r.parent_name ?? "",
    packageName: r.package_name ?? "",
    packageAmount: Number(r.package_amount ?? 0),
    paidAmount: Number(r.paid_amount ?? 0),
    balanceAmount: Number(r.balance_amount ?? 0),
    paymentDate: r.payment_date ?? "",
    paymentMode: r.payment_mode as CrmAdmissionPaymentMode,
    transactionReference: r.transaction_reference ?? "",
    admissionNotes: r.admission_notes ?? "",
    confirmedAt: r.confirmed_at ?? "",
  }));
}

export async function confirmCounsellorAdmission(input: {
  companyId: string;
  leadId: string;
  studentName: string;
  parentName: string;
  packageId: string | null;
  packageName: string;
  packageAmount: number;
  paidAmount: number;
  paymentDate: string;
  paymentMode: CrmAdmissionPaymentMode;
  transactionReference?: string;
  admissionNotes?: string;
  costAmount?: number | null;
  costCategory?: string;
  costDescription?: string;
  costRecordedDate?: string;
}): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const hasValidCost =
    input.costAmount !== undefined &&
    input.costAmount !== null &&
    Number.isFinite(input.costAmount) &&
    input.costAmount >= 0;

  const { data, error } = await supabase.rpc("confirm_counsellor_admission", {
    p_company_id: input.companyId,
    p_lead_id: input.leadId,
    p_student_name: input.studentName,
    p_parent_name: input.parentName,
    p_package_id: input.packageId,
    p_package_name: input.packageName,
    p_package_amount: input.packageAmount,
    p_paid_amount: input.paidAmount,
    p_payment_date: input.paymentDate,
    p_payment_mode: input.paymentMode,
    p_transaction_reference: input.transactionReference ?? "",
    p_admission_notes: input.admissionNotes ?? "",
    p_cost_amount: hasValidCost ? input.costAmount : null,
    p_cost_category: input.costCategory?.trim() ?? "",
    p_cost_description: input.costDescription?.trim() ?? "",
    p_cost_recorded_date:
      input.costRecordedDate?.trim() || getTodayIstIso(),
  });

  if (error) throw new Error(error.message);
  return String(data ?? "");
}

export async function fetchLeadAcquisitionCosts(
  companyId: string,
  staffDirectory: readonly StaffAccountRecord[] | readonly CrmEmployeeOption[] = [],
  leadId?: string,
): Promise<CrmLeadAcquisitionCostRecord[]> {
  if (!supabase) return [];

  let query = supabase
    .from("crm_lead_acquisition_costs")
    .select(
      "id, lead_id, cost_amount, cost_category, cost_description, recorded_date, recorded_by, updated_by, created_at, updated_at",
    )
    .eq("company_id", companyId);

  if (leadId) {
    query = query.eq("lead_id", leadId);
  }

  const { data, error } = await query;
  if (error || !data) return [];

  const nameMap = new Map(staffDirectory.map((s) => [s.userId, s.fullName]));
  return data.map((row) => ({
    id: row.id,
    leadId: row.lead_id,
    costAmount: Number(row.cost_amount),
    costCategory: row.cost_category ?? "",
    costDescription: row.cost_description ?? "",
    recordedDate: row.recorded_date ?? "",
    recordedBy: row.recorded_by ?? null,
    recordedByName: row.recorded_by
      ? nameMap.get(row.recorded_by) ?? "Authorized Staff"
      : "System",
    updatedByName: row.updated_by
      ? nameMap.get(row.updated_by) ?? "Authorized Staff"
      : row.recorded_by
        ? nameMap.get(row.recorded_by) ?? "Authorized Staff"
        : "System",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function fetchLeadCostAuditHistory(
  companyId: string,
  leadId: string,
  staffDirectory: readonly StaffAccountRecord[] | readonly CrmEmployeeOption[] = [],
): Promise<CrmLeadCostAuditRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("crm_lead_cost_audit_logs")
    .select("id, cost_id, lead_id, action, old_values, new_values, changed_by, changed_at")
    .eq("company_id", companyId)
    .eq("lead_id", leadId)
    .order("changed_at", { ascending: false });

  if (error || !data) return [];

  const nameMap = new Map(staffDirectory.map((s) => [s.userId, s.fullName]));
  return data.map((row) => ({
    id: row.id,
    costId: row.cost_id,
    leadId: row.lead_id,
    action: row.action as CrmLeadCostAuditRecord["action"],
    oldValues: (row.old_values as Record<string, unknown> | null) ?? null,
    newValues: (row.new_values as Record<string, unknown>) ?? {},
    changedByName: row.changed_by
      ? nameMap.get(row.changed_by) ?? "Authorized Staff"
      : "System",
    changedAt: row.changed_at,
  }));
}

export async function upsertAdmissionLeadCost(input: {
  companyId: string;
  leadId: string;
  costAmount: number;
  costCategory?: string;
  costDescription?: string;
  recordedDate?: string;
}): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data, error } = await supabase.rpc("upsert_admission_lead_cost", {
    p_company_id: input.companyId,
    p_lead_id: input.leadId,
    p_cost_amount: input.costAmount,
    p_cost_category: input.costCategory?.trim() ?? "",
    p_cost_description: input.costDescription?.trim() ?? "",
    p_recorded_date:
      input.recordedDate?.trim() || getTodayIstIso(),
  });

  if (error) throw new Error(error.message);
  return String(data ?? "");
}

const CONNECTED_STAGE_NAMES = new Set([
  "contacted",
  "interested",
  "demo booked",
  "demo completed",
  "follow-up",
  "admission",
]);

export function computeSourcePerformanceRows(input: {
  leads: readonly CrmLeadRecord[];
  sources: readonly CrmLeadSource[];
  connectedLeadIds?: ReadonlySet<string>;
  demoCompletedLeadIds?: ReadonlySet<string>;
  acquisitionCosts?: readonly Pick<CrmLeadAcquisitionCostRecord, "leadId" | "costAmount">[];
}): CrmSourcePerformanceRow[] {
  const costByLeadId = new Map<string, number>();
  for (const c of input.acquisitionCosts ?? []) {
    costByLeadId.set(c.leadId, c.costAmount);
  }

  const buckets = new Map<
    string,
    {
      hasSourceDef: boolean;
      sourceName: string;
      totalLeads: number;
      connectedLeads: number;
      demoCompleted: number;
      admissionWon: number;
      lostLeads: number;
      recordedCostSum: number;
      recordedCostCount: number;
    }
  >();

  for (const src of input.sources) {
    buckets.set(src.id, {
      hasSourceDef: true,
      sourceName: src.name,
      totalLeads: 0,
      connectedLeads: 0,
      demoCompleted: 0,
      admissionWon: 0,
      lostLeads: 0,
      recordedCostSum: 0,
      recordedCostCount: 0,
    });
  }

  for (const lead of input.leads) {
    const key =
      lead.sourceId && buckets.has(lead.sourceId)
        ? lead.sourceId
        : `label:${(lead.sourceName || "Unattributed").trim().toLowerCase()}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        hasSourceDef: false,
        sourceName: lead.sourceName || "Unattributed",
        totalLeads: 0,
        connectedLeads: 0,
        demoCompleted: 0,
        admissionWon: 0,
        lostLeads: 0,
        recordedCostSum: 0,
        recordedCostCount: 0,
      };
      buckets.set(key, bucket);
    }

    bucket.totalLeads += 1;

    const normalizedStage = lead.stageName.trim().toLowerCase();
    const isConnected =
      Boolean(input.connectedLeadIds?.has(lead.id)) ||
      CONNECTED_STAGE_NAMES.has(normalizedStage) ||
      lead.status === "Won" ||
      lead.status === "Converted";
    if (isConnected) {
      bucket.connectedLeads += 1;
    }

    const isDemoCompleted =
      Boolean(input.demoCompletedLeadIds?.has(lead.id)) ||
      normalizedStage === "demo completed";
    if (isDemoCompleted) {
      bucket.demoCompleted += 1;
    }

    const isWon =
      lead.status === "Won" ||
      lead.status === "Converted" ||
      normalizedStage === "admission";
    if (isWon) {
      bucket.admissionWon += 1;
    }

    if (lead.status === "Lost" || normalizedStage === "lost") {
      bucket.lostLeads += 1;
    }

    const recordedCost = costByLeadId.get(lead.id);
    if (recordedCost !== undefined) {
      bucket.recordedCostSum += recordedCost;
      bucket.recordedCostCount += 1;
    }
  }

  return Array.from(buckets.values())
    .filter((b) => b.totalLeads > 0 || b.hasSourceDef)
    .map((b) => {
      const closingRate =
        b.totalLeads > 0 ? Math.round((b.admissionWon / b.totalLeads) * 1000) / 10 : 0;
      const totalRecordedCost = b.recordedCostCount > 0 ? b.recordedCostSum : null;
      const avgCostPerAdmission =
        totalRecordedCost !== null && b.admissionWon > 0
          ? Math.round((totalRecordedCost / b.admissionWon) * 100) / 100
          : null;
      return {
        sourceName: b.sourceName,
        totalLeads: b.totalLeads,
        connectedLeads: b.connectedLeads,
        demoCompleted: b.demoCompleted,
        admissionWon: b.admissionWon,
        lostLeads: b.lostLeads,
        closingRate,
        recordedCostCount: b.recordedCostCount,
        totalRecordedCost,
        avgCostPerAdmission,
      };
    })
    .sort((a, b) => b.totalLeads - a.totalLeads || b.admissionWon - a.admissionWon);
}

export async function fetchSourcePerformanceMetrics(
  companyId: string,
  leads: readonly CrmLeadRecord[],
  sources: readonly CrmLeadSource[],
): Promise<CrmSourcePerformanceRow[]> {
  if (!supabase) {
    return computeSourcePerformanceRows({ leads, sources });
  }

  const [callsRes, demosRes, costs] = await Promise.all([
    supabase
      .from("lead_interactions")
      .select("lead_id, outcome")
      .eq("company_id", companyId)
      .eq("interaction_type", "Call"),
    supabase
      .from("crm_demos")
      .select("lead_id, status")
      .eq("company_id", companyId)
      .in("status", ["Completed", "Attended"]),
    fetchLeadAcquisitionCosts(companyId),
  ]);

  const connectedLeadIds = new Set(
    (callsRes.data ?? [])
      .filter((row) => String(row.outcome ?? "").trim().toLowerCase() === "connected")
      .map((row) => String(row.lead_id)),
  );
  const demoCompletedLeadIds = new Set(
    (demosRes.data ?? []).map((row) => String(row.lead_id)),
  );

  return computeSourcePerformanceRows({
    leads,
    sources,
    connectedLeadIds,
    demoCompletedLeadIds,
    acquisitionCosts: costs,
  });
}

export async function fetchCrmFaqQuestions(
  companyId: string,
  staffDirectory: readonly StaffAccountRecord[] | readonly CrmEmployeeOption[],
): Promise<CrmFaqQuestionRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("crm_faq_questions")
    .select(
      "id, asked_by, category, question, details, status, answer_text, answered_by, answered_at, created_at, updated_at",
    )
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  const nameMap = new Map(staffDirectory.map((s) => [s.userId, s.fullName]));
  return data.map((r) => ({
    id: r.id,
    askedBy: r.asked_by,
    askedByName: nameMap.get(r.asked_by) ?? "Counsellor",
    category: r.category,
    question: r.question,
    details: r.details ?? "",
    status: r.status as CrmFaqQuestionRecord["status"],
    answerText: r.answer_text ?? "",
    answeredBy: r.answered_by ?? null,
    answeredAt: r.answered_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function submitCrmFaqQuestion(input: {
  companyId: string;
  category: string;
  question: string;
  details: string;
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error("Active session required to submit FAQ question.");

  const { error } = await supabase.from("crm_faq_questions").insert({
    company_id: input.companyId,
    asked_by: userData.user.id,
    category: input.category.trim(),
    question: input.question.trim(),
    details: input.details.trim(),
    status: "Submitted",
  });

  if (error) throw new Error(error.message);
}

export async function answerCrmFaqQuestion(input: {
  companyId: string;
  questionId: string;
  status: CrmFaqQuestionRecord["status"];
  answerText: string;
  publishToFaqs?: { category: string; question: string } | null;
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: userData } = await supabase.auth.getUser();

  const { error } = await supabase
    .from("crm_faq_questions")
    .update({
      status: input.status,
      answer_text: input.answerText.trim(),
      answered_by: userData.user?.id ?? null,
      answered_at:
        input.status === "Answered" || input.status === "Closed"
          ? new Date().toISOString()
          : null,
    })
    .eq("id", input.questionId)
    .eq("company_id", input.companyId);

  if (error) throw new Error(error.message);

  if (input.publishToFaqs && input.answerText.trim()) {
    await saveCrmFaq({
      companyId: input.companyId,
      category: input.publishToFaqs.category,
      question: input.publishToFaqs.question,
      answer: input.answerText.trim(),
    });
  }
}

export async function fetchLeadDeleteRequests(
  companyId: string,
  staffDirectory: readonly StaffAccountRecord[] | readonly CrmEmployeeOption[] = [],
): Promise<CrmLeadDeleteRequestRecord[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("lead_delete_requests")
    .select(
      "id, company_id, lead_id, lead_name, lead_phone, lead_stage, requested_by, requester_role, reason, status, reviewed_by, review_notes, reviewed_at, created_at",
    )
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error || !data) return [];

  const nameMap = new Map(staffDirectory.map((s) => [s.userId, s.fullName]));
  const formatRoleLabel = (roleKey: string): string => {
    if (roleKey === "ceo") return "CEO";
    if (roleKey === "marketing_manager") return "Marketing Head";
    if (roleKey === "academic_counsellor") return "Academic Counsellor";
    if (roleKey === "demo_mentor") return "Demo Mentor";
    return roleKey || "Staff";
  };

  return data.map((row) => ({
    id: String(row.id),
    companyId: String(row.company_id),
    leadId: (row.lead_id as string | null) ?? null,
    leadName: String(row.lead_name ?? "Lead"),
    leadPhone: String(row.lead_phone ?? ""),
    leadStage: String(row.lead_stage ?? ""),
    requestedBy: (row.requested_by as string | null) ?? null,
    requestedByName: row.requested_by
      ? nameMap.get(row.requested_by) ?? "Staff Member"
      : "Staff Member",
    requesterRole: formatRoleLabel(String(row.requester_role ?? "")),
    reason: String(row.reason ?? ""),
    status: (row.status ?? "Pending") as CrmLeadDeleteRequestRecord["status"],
    reviewedBy: (row.reviewed_by as string | null) ?? null,
    reviewedByName: row.reviewed_by
      ? nameMap.get(row.reviewed_by) ?? "CEO"
      : "",
    reviewNotes: String(row.review_notes ?? ""),
    reviewedAt: (row.reviewed_at as string | null) ?? null,
    createdAt: String(row.created_at ?? ""),
  }));
}

export async function requestLeadDeletion(input: {
  companyId: string;
  leadId: string;
  reason: string;
}): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const cleanReason = input.reason.trim();
  if (!cleanReason) {
    throw new Error("Please enter a reason for deleting this lead.");
  }

  const { data, error } = await supabase.rpc("request_lead_deletion", {
    p_company_id: input.companyId,
    p_lead_id: input.leadId,
    p_reason: cleanReason,
  });

  if (error) throw new Error(error.message);
  return String(data ?? "");
}

function isMissingRpcError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = (err.message ?? "").toLowerCase();
  return (
    err.code === "PGRST202" ||
    err.code === "42883" ||
    msg.includes("could not find the function") ||
    msg.includes("schema cache")
  );
}

export async function approveLeadDeletionRequest(input: {
  companyId: string;
  requestId: string;
  reviewNotes?: string;
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { error } = await supabase.rpc("approve_lead_deletion_request", {
    p_company_id: input.companyId,
    p_request_id: input.requestId,
    p_review_notes: input.reviewNotes?.trim() ?? "",
  });

  if (error) throw new Error(error.message);
}

export async function rejectLeadDeletionRequest(input: {
  companyId: string;
  requestId: string;
  reviewNotes?: string;
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { error } = await supabase.rpc("reject_lead_deletion_request", {
    p_company_id: input.companyId,
    p_request_id: input.requestId,
    p_review_notes: input.reviewNotes?.trim() ?? "",
  });

  if (error) throw new Error(error.message);
}

export async function ceoPermanentlyDeleteLead(input: {
  companyId: string;
  leadId: string;
  reason?: string;
}): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");

  const { error } = await supabase.rpc("ceo_permanently_delete_lead", {
    p_company_id: input.companyId,
    p_lead_id: input.leadId,
    p_reason: input.reason?.trim() ?? "",
  });

  if (!error) {
    return;
  }

  // Fallback for CEO when migration RPC is not yet in PostgREST schema cache:
  // relies on existing `leads_delete_ceo` RLS policy (CEO-only permanent DELETE).
  if (!isMissingRpcError(error)) {
    throw new Error(error.message);
  }

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    throw new Error("Active CEO session required.");
  }

  // Best-effort audit log before deleting
  try {
    await supabase.from("crm_audit_logs").insert({
      company_id: input.companyId,
      lead_id: input.leadId,
      action: "lead_permanently_deleted",
      actor_id: userData.user.id,
      metadata: {
        reason: input.reason?.trim() || "Permanently deleted directly by CEO",
      },
    });
  } catch {
    // Non-blocking if audit table policy differs
  }

  const { error: deleteErr } = await supabase
    .from("leads")
    .delete()
    .eq("id", input.leadId)
    .eq("company_id", input.companyId);

  if (deleteErr) {
    if (deleteErr.message.toLowerCase().includes("foreign key") || deleteErr.code === "23503") {
      throw new Error(
        "This converted lead has linked admission/conversion records. Run the latest SQL migration in Supabase SQL Editor so CEO deletion cleans linked admission records safely.",
      );
    }
    throw new Error(deleteErr.message);
  }
}

/* -------------------------------------------------------------------------- */
/* Marketing Campaign Report & Tracking CRUD                                  */
/* -------------------------------------------------------------------------- */

function parseAdditionalAimsJson(raw: unknown): MarketingCampaignAimItem[] {
  if (!Array.isArray(raw)) return [];
  const items: MarketingCampaignAimItem[] = [];
  raw.forEach((entry, idx) => {
    if (!entry || typeof entry !== "object") return;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === "string" && obj.id.trim() ? obj.id.trim() : `aim-${idx + 2}`;
    const aimType = typeof obj.aimType === "string" && obj.aimType.trim() ? obj.aimType.trim() : "Count";
    const aim = typeof obj.aim === "string" ? obj.aim.trim() : "";
    const sourceId = typeof obj.sourceId === "string" && obj.sourceId.trim() ? obj.sourceId.trim() : null;
    const sourceName = typeof obj.sourceName === "string" ? obj.sourceName.trim() : "";
    items.push({ id, aimType, aim, sourceId, sourceName });
  });
  return items;
}

function parseAimUpdatesJson(raw: unknown): MarketingCampaignAimReportUpdate[] {
  if (!Array.isArray(raw)) return [];
  const items: MarketingCampaignAimReportUpdate[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const aimId = typeof obj.aimId === "string" ? obj.aimId.trim() : "";
    if (!aimId) continue;
    items.push({
      aimId,
      aimType: typeof obj.aimType === "string" ? obj.aimType.trim() : "",
      count: Math.max(0, Math.round(Number(obj.count ?? 0) || 0)),
    });
  }
  return items;
}

export async function fetchMarketingCampaigns(
  companyId: string,
): Promise<CrmMarketingCampaignRecord[]> {
  if (!supabase) return [];

  const res = await supabase
    .from("crm_marketing_campaigns")
    .select(
      "id, company_id, campaign_name, campaign_type, source_id, source_name, status, starting_date, ending_date, budget, spending_limit, numerical_goal, target_roi, objective, aim, aim_type, additional_aims, responsible_user_id, responsible_name, amount_spent, data_collected_manual, revenue_generated, created_by, created_at, updated_at",
    )
    .eq("company_id", companyId)
    .order("starting_date", { ascending: false })
    .order("created_at", { ascending: false });

  let rawRows: Array<Record<string, unknown>> | null = res.data as Array<Record<string, unknown>> | null;

  // Safe fallback if migration 202612220007_marketing_campaign_multiple_aims has not been run yet
  if (res.error && (res.error.code === "42703" || res.error.message.includes("additional_aims"))) {
    const legacy = await supabase
      .from("crm_marketing_campaigns")
      .select(
        "id, company_id, campaign_name, campaign_type, source_id, source_name, status, starting_date, ending_date, budget, spending_limit, numerical_goal, target_roi, objective, aim, aim_type, responsible_user_id, responsible_name, amount_spent, data_collected_manual, revenue_generated, created_by, created_at, updated_at",
      )
      .eq("company_id", companyId)
      .order("starting_date", { ascending: false })
      .order("created_at", { ascending: false });
    if (legacy.error || !legacy.data) return [];
    rawRows = legacy.data.map((r) => ({ ...r, additional_aims: [] }));
  } else if (res.error) {
    return [];
  }

  if (!rawRows) {
    return [];
  }

  return rawRows.map((row) => ({
    id: String(row.id),
    companyId: String(row.company_id),
    campaignName: String(row.campaign_name ?? ""),
    campaignType: String(row.campaign_type ?? "") || "Lead / Admission",
    sourceId: (row.source_id as string | null) ?? null,
    sourceName: String(row.source_name ?? ""),
    status: row.status === "Inactive" ? "Inactive" : "Active",
    startingDate: String(row.starting_date ?? ""),
    endingDate: (row.ending_date as string | null) ?? null,
    budget: Number(row.budget ?? 0),
    spendingLimit:
      row.spending_limit === null || row.spending_limit === undefined
        ? null
        : Number(row.spending_limit),
    numericalGoal:
      row.numerical_goal === null || row.numerical_goal === undefined
        ? null
        : Number(row.numerical_goal),
    targetRoi: Number(row.target_roi ?? 0),
    objective: String(row.objective ?? ""),
    aim: String(row.aim ?? ""),
    aimType: String(row.aim_type ?? "") || "Admissions",
    additionalAims: parseAdditionalAimsJson(row.additional_aims),
    responsibleUserId: (row.responsible_user_id as string | null) ?? null,
    responsibleName: String(row.responsible_name ?? ""),
    amountSpent: Number(row.amount_spent ?? 0),
    dataCollectedManual: Number(row.data_collected_manual ?? 0),
    revenueGenerated: Number(row.revenue_generated ?? 0),
    createdBy: (row.created_by as string | null) ?? null,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  }));
}

export async function fetchMarketingCampaignReports(
  companyId: string,
  employees: readonly CrmEmployeeOption[] = [],
): Promise<CrmMarketingCampaignReportRecord[]> {
  if (!supabase) return [];

  const res = await supabase
    .from("crm_marketing_campaign_reports")
    .select(
      "id, company_id, campaign_id, report_date, data_collected, amount_spent, revenue_generated, roi, notes, aim_updates, recorded_by, created_at",
    )
    .eq("company_id", companyId)
    .order("report_date", { ascending: true })
    .order("created_at", { ascending: true });

  let rawRows: Array<Record<string, unknown>> | null = res.data as Array<Record<string, unknown>> | null;

  if (res.error && (res.error.code === "42703" || res.error.message.includes("aim_updates"))) {
    const legacy = await supabase
      .from("crm_marketing_campaign_reports")
      .select(
        "id, company_id, campaign_id, report_date, data_collected, amount_spent, revenue_generated, roi, notes, recorded_by, created_at",
      )
      .eq("company_id", companyId)
      .order("report_date", { ascending: true })
      .order("created_at", { ascending: true });
    if (legacy.error || !legacy.data) return [];
    rawRows = legacy.data.map((r) => ({ ...r, aim_updates: [] }));
  } else if (res.error) {
    return [];
  }

  if (!rawRows) {
    return [];
  }

  const nameByUser = new Map(employees.map((e) => [e.userId, e.fullName]));

  return rawRows.map((row) => ({
    id: String(row.id),
    companyId: String(row.company_id),
    campaignId: String(row.campaign_id),
    reportDate: String(row.report_date ?? ""),
    dataCollected: Number(row.data_collected ?? 0),
    amountSpent: Number(row.amount_spent ?? 0),
    revenueGenerated: Number(row.revenue_generated ?? 0),
    roi: Number(row.roi ?? 0),
    notes: String(row.notes ?? ""),
    aimUpdates: parseAimUpdatesJson(row.aim_updates),
    recordedBy: (row.recorded_by as string | null) ?? null,
    recordedByName:
      (typeof row.recorded_by === "string" ? nameByUser.get(row.recorded_by) : undefined) ??
      "Marketing Head",
    createdAt: String(row.created_at ?? ""),
  }));
}

export interface CreateMarketingCampaignInput {
  companyId: string;
  campaignName: string;
  campaignType: string;
  sourceId?: string | null;
  sourceName?: string;
  status: MarketingCampaignStatus;
  startingDate: string;
  endingDate?: string | null;
  budget: number;
  spendingLimit?: number | null;
  numericalGoal?: number | null;
  targetRoi: number;
  objective: string;
  aim: string;
  aimType: string;
  additionalAims?: readonly MarketingCampaignAimItem[];
  responsibleUserId?: string | null;
  responsibleName: string;
}

export async function createMarketingCampaign(
  input: CreateMarketingCampaignInput,
): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const trimmedName = input.campaignName.trim();
  if (!trimmedName) throw new Error("Marketing Campaign Name is required.");
  if (!input.startingDate) throw new Error("Starting Date is required.");

  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id ?? null;

  const { data, error } = await supabase
    .from("crm_marketing_campaigns")
    .insert({
      company_id: input.companyId,
      campaign_name: trimmedName,
      campaign_type: input.campaignType.trim() || "Lead / Admission",
      source_id: input.sourceId || null,
      source_name: input.sourceName?.trim() ?? "",
      status: input.status,
      starting_date: input.startingDate,
      ending_date: input.endingDate ? input.endingDate : null,
      budget: Math.max(0, Number(input.budget) || 0),
      spending_limit:
        input.spendingLimit === null || input.spendingLimit === undefined
          ? null
          : Math.max(0, Number(input.spendingLimit)),
      numerical_goal:
        input.numericalGoal === null || input.numericalGoal === undefined
          ? null
          : Math.max(0, Math.round(Number(input.numericalGoal))),
      target_roi: Number(input.targetRoi) || 0,
      objective: input.objective.trim(),
      aim: input.aim.trim(),
      aim_type: input.aimType.trim() || "Admissions",
      additional_aims: input.additionalAims ?? [],
      responsible_user_id: input.responsibleUserId || null,
      responsible_name: input.responsibleName.trim(),
      created_by: uid,
      updated_by: uid,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to create Marketing Campaign.");
  }

  return data.id;
}

export async function updateMarketingCampaign(
  campaignId: string,
  input: CreateMarketingCampaignInput,
): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const trimmedName = input.campaignName.trim();
  if (!trimmedName) throw new Error("Marketing Campaign Name is required.");
  if (!input.startingDate) throw new Error("Starting Date is required.");

  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id ?? null;

  const { error } = await supabase
    .from("crm_marketing_campaigns")
    .update({
      campaign_name: trimmedName,
      campaign_type: input.campaignType.trim() || "Lead / Admission",
      source_id: input.sourceId || null,
      source_name: input.sourceName?.trim() ?? "",
      status: input.status,
      starting_date: input.startingDate,
      ending_date: input.endingDate ? input.endingDate : null,
      budget: Math.max(0, Number(input.budget) || 0),
      spending_limit:
        input.spendingLimit === null || input.spendingLimit === undefined
          ? null
          : Math.max(0, Number(input.spendingLimit)),
      numerical_goal:
        input.numericalGoal === null || input.numericalGoal === undefined
          ? null
          : Math.max(0, Math.round(Number(input.numericalGoal))),
      target_roi: Number(input.targetRoi) || 0,
      objective: input.objective.trim(),
      aim: input.aim.trim(),
      aim_type: input.aimType.trim() || "Admissions",
      additional_aims: input.additionalAims ?? [],
      responsible_user_id: input.responsibleUserId || null,
      responsible_name: input.responsibleName.trim(),
      updated_by: uid,
    })
    .eq("company_id", input.companyId)
    .eq("id", campaignId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function updateMarketingCampaignStatus(
  companyId: string,
  campaignId: string,
  status: MarketingCampaignStatus,
): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  const { data: userData } = await supabase.auth.getUser();

  const { error } = await supabase
    .from("crm_marketing_campaigns")
    .update({
      status,
      updated_by: userData.user?.id ?? null,
    })
    .eq("company_id", companyId)
    .eq("id", campaignId);

  if (error) {
    throw new Error(error.message);
  }
}

export interface RecordCampaignReportUpdateInput {
  companyId: string;
  campaignId: string;
  reportDate: string;
  dataCollected: number;
  amountSpent: number;
  revenueGenerated: number;
  roi: number;
  budget?: number;
  spendingLimit?: number | null;
  status?: MarketingCampaignStatus;
  endingDate?: string | null;
  notes?: string;
  aimUpdates?: readonly MarketingCampaignAimReportUpdate[];
}

export async function recordMarketingCampaignReportUpdate(
  input: RecordCampaignReportUpdateInput,
): Promise<void> {
  if (!supabase) throw new Error("Supabase is not configured.");
  if (!input.reportDate) throw new Error("Report Date is required.");

  const { data: userData } = await supabase.auth.getUser();
  const uid = userData.user?.id ?? null;

  const { error: insertErr } = await supabase.from("crm_marketing_campaign_reports").insert({
    company_id: input.companyId,
    campaign_id: input.campaignId,
    report_date: input.reportDate,
    data_collected: Math.max(0, Math.round(Number(input.dataCollected) || 0)),
    amount_spent: Math.max(0, Number(input.amountSpent) || 0),
    revenue_generated: Math.max(0, Number(input.revenueGenerated) || 0),
    roi: Number(input.roi) || 0,
    notes: input.notes?.trim() ?? "",
    aim_updates: input.aimUpdates ?? [],
    recorded_by: uid,
  });

  if (insertErr) {
    throw new Error(insertErr.message);
  }

  // Recompute cumulative summary onto crm_marketing_campaigns from all report snapshots
  const { data: reportRows } = await supabase
    .from("crm_marketing_campaign_reports")
    .select("data_collected, amount_spent, revenue_generated")
    .eq("company_id", input.companyId)
    .eq("campaign_id", input.campaignId);

  const sumData = (reportRows ?? []).reduce((s, r) => s + Number(r.data_collected ?? 0), 0);
  const sumSpent = (reportRows ?? []).reduce((s, r) => s + Number(r.amount_spent ?? 0), 0);
  const sumRev = (reportRows ?? []).reduce((s, r) => s + Number(r.revenue_generated ?? 0), 0);

  const patch: Record<string, unknown> = {
    data_collected_manual: sumData,
    amount_spent: sumSpent,
    revenue_generated: sumRev,
    target_roi: Number(input.roi) || 0,
    updated_by: uid,
  };
  if (input.budget !== undefined) patch.budget = Math.max(0, Number(input.budget) || 0);
  if (input.spendingLimit !== undefined) patch.spending_limit = input.spendingLimit;
  if (input.status) patch.status = input.status;
  if (input.endingDate !== undefined) patch.ending_date = input.endingDate || null;

  const { error: updateErr } = await supabase
    .from("crm_marketing_campaigns")
    .update(patch)
    .eq("company_id", input.companyId)
    .eq("id", input.campaignId);

  if (updateErr) {
    throw new Error(updateErr.message);
  }
}

function mapTeamChatRow(row: Record<string, unknown>): TeamChatMessageRecord {
  const rawType = String(row.message_type ?? "report_issue").toLowerCase();
  const rawStatus = String(row.status ?? "Open");
  const status: TeamChatStatus =
    rawStatus === "In Review" || rawStatus === "Resolved" ? rawStatus : "Open";
  return {
    id: String(row.id ?? ""),
    companyId: String(row.company_id ?? ""),
    senderId: row.sender_id ? String(row.sender_id) : null,
    senderName: String(row.sender_name ?? "Staff"),
    senderRole: String(row.sender_role ?? ""),
    messageType: rawType === "request_feature" ? "request_feature" : "report_issue",
    messageText: String(row.message_text ?? ""),
    status,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function fetchTeamChatMessages(
  companyId: string,
  limit = 60,
): Promise<TeamChatMessageRecord[]> {
  if (!supabase || !companyId) return [];

  const { data: rpcRows, error: rpcErr } = await supabase.rpc("fetch_team_chat_messages", {
    p_company_id: companyId,
    p_limit: limit,
  });

  if (!rpcErr && Array.isArray(rpcRows)) {
    return rpcRows
      .map((r) => mapTeamChatRow(r as Record<string, unknown>))
      .reverse();
  }

  const { data: tableRows, error: tableErr } = await supabase
    .from("team_chat_messages")
    .select("*")
    .eq("company_id", companyId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (tableErr || !Array.isArray(tableRows)) {
    return [];
  }

  return tableRows
    .map((r) => mapTeamChatRow(r as Record<string, unknown>))
    .reverse();
}

export async function sendTeamChatMessage(params: {
  companyId: string;
  senderName: string;
  senderRole?: string;
  messageType: TeamChatMessageType;
  messageText: string;
}): Promise<TeamChatMessageRecord> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const cleanText = params.messageText.trim();
  if (!cleanText) {
    throw new Error("Please write a message before sending.");
  }
  const cleanName = params.senderName.trim() || "Staff";

  const { data: rpcRow, error: rpcErr } = await supabase.rpc("send_team_chat_message", {
    p_company_id: params.companyId,
    p_sender_name: cleanName,
    p_message_type: params.messageType,
    p_message_text: cleanText,
  });

  if (!rpcErr && rpcRow) {
    return mapTeamChatRow(rpcRow as Record<string, unknown>);
  }

  const { data: userData } = await supabase.auth.getUser();
  const { data: insRow, error: insErr } = await supabase
    .from("team_chat_messages")
    .insert({
      company_id: params.companyId,
      sender_id: userData.user?.id ?? null,
      sender_name: cleanName,
      sender_role: params.senderRole ?? "",
      message_type: params.messageType,
      message_text: cleanText,
      status: "Open",
    })
    .select("*")
    .single();

  if (insErr || !insRow) {
    throw new Error(rpcErr?.message ?? insErr?.message ?? "Unable to send team message.");
  }

  return mapTeamChatRow(insRow as Record<string, unknown>);
}

export async function updateTeamChatMessageStatus(params: {
  companyId: string;
  messageId: string;
  status: TeamChatStatus;
}): Promise<TeamChatMessageRecord> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const { data: rpcRow, error: rpcErr } = await supabase.rpc("update_team_chat_status", {
    p_company_id: params.companyId,
    p_message_id: params.messageId,
    p_status: params.status,
  });

  if (!rpcErr && rpcRow) {
    return mapTeamChatRow(rpcRow as Record<string, unknown>);
  }

  const { data: updRow, error: updErr } = await supabase
    .from("team_chat_messages")
    .update({ status: params.status })
    .eq("company_id", params.companyId)
    .eq("id", params.messageId)
    .select("*")
    .single();

  if (updErr || !updRow) {
    throw new Error(rpcErr?.message ?? updErr?.message ?? "Unable to update message status.");
  }

  return mapTeamChatRow(updRow as Record<string, unknown>);
}

export async function fetchCurrentInstituteStudents(
  companyId: string,
): Promise<CrmCurrentStudentRecord[]> {
  if (!supabase || !companyId) return [];

  const { data, error } = await supabase
    .from("students")
    .select(
      "id, company_id, contact_id, student_name, grade_class, status, created_at, updated_at, contacts(id, contact_name, phone, normalized_phone)",
    )
    .eq("company_id", companyId)
    .eq("status", "Admitted")
    .order("created_at", { ascending: false });

  if (error || !data) {
    return [];
  }

  return (data as Array<Record<string, unknown>>).map((row) => {
    const rawContact = Array.isArray(row.contacts) ? row.contacts[0] : row.contacts;
    const contact = (rawContact && typeof rawContact === "object" ? rawContact : null) as Record<
      string,
      unknown
    > | null;
    const phone = String(contact?.phone ?? "").trim();
    const normalizedPhone = String(contact?.normalized_phone ?? phone).trim();

    return {
      id: String(row.id),
      companyId: String(row.company_id),
      contactId: row.contact_id ? String(row.contact_id) : null,
      studentName: String(row.student_name ?? "").trim(),
      parentName: String(contact?.contact_name ?? "").trim(),
      phone,
      normalizedPhone,
      gradeClass: String(row.grade_class ?? "").trim(),
      status: String(row.status ?? "Admitted"),
      createdAt: String(row.created_at ?? ""),
      updatedAt: String(row.updated_at ?? ""),
    };
  });
}

export interface BulkCurrentStudentUploadResult {
  readonly totalRows: number;
  readonly importedCount: number;
  readonly skippedDuplicateCount: number;
  readonly failedCount: number;
  readonly syncedExistingLeadCount: number;
  readonly errorRows: Array<{ rowNumber: number; reason: string; raw: Record<string, string> }>;
}

export async function executeBulkCurrentStudentUpload(params: {
  companyId: string;
  rows: readonly CrmEvaluatedAdmissionImportRow[];
  existingLeads: readonly CrmLeadRecord[];
}): Promise<BulkCurrentStudentUploadResult> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const { data: userRes } = await supabase.auth.getUser();
  const createdBy = userRes.user?.id ?? null;

  const openLeadsByPhone = new Map<string, CrmLeadRecord[]>();
  for (const lead of params.existingLeads) {
    const key = (lead.normalizedPhone || lead.primaryPhone).replace(/\D/g, "").slice(-10);
    if (!key) continue;
    const canonical = resolveLeadCanonicalStage(lead);
    if (
      canonical === "Admission" ||
      canonical === "Already Admission Done" ||
      lead.status === "Lost"
    ) {
      continue;
    }
    const list = openLeadsByPhone.get(key) ?? [];
    list.push(lead);
    openLeadsByPhone.set(key, list);
  }

  let importedCount = 0;
  let skippedDuplicateCount = 0;
  let failedCount = 0;
  let syncedExistingLeadCount = 0;
  const errorRows: Array<{ rowNumber: number; reason: string; raw: Record<string, string> }> = [];

  for (const row of params.rows) {
    if (row.bucket === "invalid") {
      failedCount += 1;
      errorRows.push({
        rowNumber: row.rowNumber,
        reason: row.validationErrors.join(" "),
        raw: row.raw,
      });
      continue;
    }

    if (row.bucket === "duplicate") {
      skippedDuplicateCount += 1;
      continue;
    }

    try {
      const contactName = (row.parentName || row.studentName || `Student ${row.normalizedPhone}`).trim();
      let contactId: string | null = null;

      if (row.normalizedPhone) {
        const { data: existingContacts } = await supabase
          .from("contacts")
          .select("id")
          .eq("company_id", params.companyId)
          .eq("normalized_phone", row.normalizedPhone)
          .limit(1);
        if (existingContacts && existingContacts.length > 0) {
          contactId = String(existingContacts[0].id);
        }
      }

      if (!contactId) {
        const { data: insertedContact, error: contactErr } = await supabase
          .from("contacts")
          .insert({
            company_id: params.companyId,
            contact_name: contactName,
            phone: row.phone,
            whatsapp_number: row.phone,
            contact_type: row.parentName ? "Parent" : "Individual",
          })
          .select("id")
          .single();

        if (contactErr || !insertedContact) {
          throw new Error(contactErr?.message ?? "Failed to save contact phone number.");
        }
        contactId = String(insertedContact.id);
      }

      const detailParts = [
        row.courseOrBatch,
        row.gradeClass,
        row.feesPaid ? `Paid: ${row.feesPaid}` : "",
        row.notes,
      ]
        .map((p) => p.trim())
        .filter(Boolean);

      const { error: studentErr } = await supabase.from("students").insert({
        company_id: params.companyId,
        contact_id: contactId,
        student_name: row.studentName.trim() || contactName,
        grade_class: detailParts.join(" · "),
        status: "Admitted",
        created_by: createdBy,
      });

      if (studentErr) {
        throw new Error(studentErr.message);
      }

      importedCount += 1;

      const matchingOpenLeads = openLeadsByPhone.get(row.normalizedPhone) ?? [];
      for (const lead of matchingOpenLeads) {
        try {
          await changeWaytoneLeadStage(
            params.companyId,
            lead.id,
            "name:Already Admission Done",
            "Verified via Bulk Current Student / Already Admission Upload",
          );
          syncedExistingLeadCount += 1;
        } catch {
          // Non-fatal: new lead upload still blocks duplicates against public.students
        }
      }
    } catch (err) {
      failedCount += 1;
      errorRows.push({
        rowNumber: row.rowNumber,
        reason: err instanceof Error ? err.message : "Database insertion failed.",
        raw: row.raw,
      });
    }
  }

  return {
    totalRows: params.rows.length,
    importedCount,
    skippedDuplicateCount,
    failedCount,
    syncedExistingLeadCount,
    errorRows,
  };
}

export async function saveDataSourceAccess(params: {
  companyId: string;
  sourceId: string;
  isLocked: boolean;
  allowedUserIds: readonly string[];
}): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const uniqueUserIds = Array.from(
    new Set(params.allowedUserIds.map((id) => id.trim()).filter(Boolean)),
  );

  const { error } = await supabase.rpc("save_data_source_access", {
    p_company_id: params.companyId,
    p_source_id: params.sourceId,
    p_is_locked: params.isLocked,
    p_allowed_user_ids: uniqueUserIds,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function bulkUpdateDataSourceAccess(params: {
  companyId: string;
  sourceIds: readonly string[];
  isLocked: boolean;
  allowedUserIds?: readonly string[] | null;
}): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const uniqueSourceIds = Array.from(
    new Set(params.sourceIds.map((id) => id.trim()).filter(Boolean)),
  );
  if (uniqueSourceIds.length === 0) return;

  const uniqueUserIds =
    params.allowedUserIds === undefined || params.allowedUserIds === null
      ? null
      : Array.from(new Set(params.allowedUserIds.map((id) => id.trim()).filter(Boolean)));

  const { error } = await supabase.rpc("bulk_update_data_source_access", {
    p_company_id: params.companyId,
    p_source_ids: uniqueSourceIds,
    p_is_locked: params.isLocked,
    p_allowed_user_ids: uniqueUserIds,
  });

  if (error) {
    throw new Error(error.message);
  }
}
