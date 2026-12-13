import type {
  AuthenticatedStaffSession,
  CrmCallLogRecord,
  CrmDemoBookingRecord,
  CrmDemoMentorLeaderboardEntry,
  CrmDemoReportInput,
  CrmDemoReportRecord,
  CrmDemoStatusHistoryRecord,
  CrmEmployeeOption,
  CrmFaqRecord,
  CrmLeadCounsellorRecord,
  CrmLeaderboardEntry,
  CrmPointTransactionRecord,
  CrmTeamMemberRecord,
  CrmWorkAssignmentRecord,
  DemoLeaderboardPeriod,
  DemoSessionStatus,
  StaffAccountRecord,
  WaytoneAuthRole,
} from "@/types";
import {
  resolveWaytoneRoleFromDbName,
  WAYTONE_ROLE_DB_NAMES,
  WAYTONE_ROLE_LABELS,
} from "@/utils";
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

  const todayIso = new Date().toISOString().slice(0, 10);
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
      if ((row.interaction_date ?? "").slice(0, 10) === todayIso) {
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
    const mentorId = String(row.mentor_id ?? meta?.mentor_id ?? session.userId);
    const counsellorId = (row.counsellor_id ?? meta?.counsellor_id ?? null) as string | null;
    return {
      demoId: row.demo_id,
      leadId: row.lead_id,
      studentId: row.student_id ?? null,
      mentorId,
      mentorName: empMap.get(mentorId) ?? "Mentor",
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
  mentorId: string;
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
    mentor_id: params.mentorId,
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

  const { data, error } = await supabase
    .from("company_memberships")
    .select(
      "id, user_id, designation, status, created_at, roles(name), user_profiles(full_name, email, phone, alternate_phone, account_status, last_login_at)",
    )
    .eq("company_id", companyId)
    .order("created_at", { ascending: false });

  if (error || !data) return [];

  return data.map((row) => {
    const profile = row.user_profiles as {
      full_name?: string;
      email?: string;
      phone?: string;
      alternate_phone?: string;
      account_status?: string;
      last_login_at?: string | null;
    } | null;
    const roleRel = row.roles as { name?: string } | null;
    const roleName = roleRel?.name ?? row.designation ?? "Academic Counsellor";
    const resolvedRole = resolveWaytoneRoleFromDbName(roleName, false);

    return {
      userId: row.user_id,
      membershipId: row.id,
      fullName: profile?.full_name || "Staff Member",
      email: profile?.email || "",
      phone: profile?.phone || profile?.alternate_phone || "",
      role: resolvedRole,
      roleName: WAYTONE_ROLE_LABELS[resolvedRole],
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
  action: "create_staff" | "update_staff" | "toggle_status" | "reset_password";
  companyId: string;
  userId?: string;
  email?: string;
  password?: string;
  fullName?: string;
  phone?: string;
  role?: WaytoneAuthRole;
  isActive?: boolean;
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
