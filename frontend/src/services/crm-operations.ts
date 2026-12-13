import type {
  AuthenticatedStaffSession,
  CrmDemoBookingRecord,
  CrmDemoReportInput,
  CrmEmployeeOption,
  CrmFaqRecord,
  CrmLeaderboardEntry,
  CrmPointTransactionRecord,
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
    const mentorId = meta?.mentor_id ?? session.userId;
    const counsellorId = meta?.counsellor_id ?? null;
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
      scheduledDate: row.scheduled_date,
      scheduledTime: row.scheduled_time ?? "",
      status: row.status,
      notes: row.notes ?? "",
      hasReport: reportedDemoIds.has(row.demo_id),
    };
  });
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
