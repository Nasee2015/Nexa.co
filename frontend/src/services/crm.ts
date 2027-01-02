import type {
  CrmAssignmentHistoryItem,
  CrmBatchImportResult,
  CrmDashboardMetrics,
  CrmEmployeeOption,
  CrmEvaluatedImportRow,
  CrmFollowupItem,
  CrmFollowupType,
  CrmImportColumnMapping,
  CrmImportJobRecord,
  CrmInteractionItem,
  CrmLeadFormInput,
  CrmLeadPriority,
  CrmLeadRecord,
  CrmLeadSource,
  CrmLeadStatus,
  CrmPipelineStage,
  CrmRoleKey,
  CrmStageHistoryItem,
  CrmWorkspaceSnapshot,
} from "@/types";
import { WAYTONE_CRM_STAGE_NAMES } from "@/types";
import {
  buildCsvDocument,
  buildNotesWithGrabAccessMeta,
  getTodayIstIso,
  hasCrmPermission,
  isDataSourceAccessibleToUser,
  mapDatabaseRoleNameToCrmRole,
  normalizePhoneNumber,
  resolveLeadCanonicalStage,
} from "@/utils";
import { getSupabaseConfigurationSummary, supabase } from "./supabase";

const IMPORT_BATCH_SIZE = 25;

export function createEmptyCrmMetrics(): CrmDashboardMetrics {
  return {
    totalLeads: 0,
    newEnquiries: 0,
    contacted: 0,
    interested: 0,
    followupsDue: 0,
    demoBooked: 0,
    admissionsConverted: 0,
    lostLeads: 0,
    conversionRate: 0,
    sourceOverview: [],
    pipelineOverview: WAYTONE_CRM_STAGE_NAMES.map((stageName, index) => ({
      stageName,
      count: 0,
      sortOrder: index + 1,
    })),
    employeePerformance: [],
    recentActivities: [],
    todaysFollowups: [],
  };
}

export function createEmptyCrmWorkspaceSnapshot(
  statusMessage: string,
  flags: { schemaReady?: boolean; isAuthenticated?: boolean } = {},
): CrmWorkspaceSnapshot {
  return {
    schemaReady: flags.schemaReady ?? false,
    isAuthenticated: flags.isAuthenticated ?? false,
    statusMessage,
    companyId: null,
    currentUserId: null,
    roleKey: "crm_employee",
    stages: [],
    sources: [],
    employees: [],
    courses: [],
    lossReasons: [],
    leads: [],
    followups: [],
    importJobs: [],
    metrics: createEmptyCrmMetrics(),
  };
}

export function computeCrmDashboardMetrics(
  leads: readonly CrmLeadRecord[],
  stages: readonly CrmPipelineStage[],
  followups: readonly CrmFollowupItem[],
  activities: CrmDashboardMetrics["recentActivities"] = [],
  todayIso: string = getTodayIstIso(),
): CrmDashboardMetrics {
  const totalLeads = leads.length;

  const countByStage = (targetStage: string) =>
    leads.filter((lead) => lead.stageName.toLowerCase() === targetStage.toLowerCase()).length;

  const newEnquiries = countByStage("New Enquiry");
  const contacted = 0;
  const interested = leads.filter((lead) => {
    const s = lead.stageName.toLowerCase();
    return s === "interest" || s === "interested";
  }).length;
  const demoBooked = leads.filter((lead) => {
    const s = lead.stageName.toLowerCase();
    return s === "demo booked" || s === "demo completed";
  }).length;
  const admissionsConverted = leads.filter(
    (lead) =>
      lead.status === "Converted" ||
      lead.status === "Won" ||
      lead.stageName.toLowerCase() === "admission",
  ).length;
  const lostLeads = leads.filter((lead) => {
    const s = lead.stageName.toLowerCase();
    return lead.status === "Lost" || s === "lost" || s === "wrong lead" || s === "not interested";
  }).length;

  const seenTodayFollowupLeadIds = new Set<string>();
  const todaysFollowups = followups.filter((f) => {
    if (f.status !== "Scheduled") return false;
    if ((f.scheduledDate || f.followupDate.slice(0, 10)) !== todayIso) return false;
    if (seenTodayFollowupLeadIds.has(f.leadId)) return false;
    seenTodayFollowupLeadIds.add(f.leadId);
    return true;
  });

  const followupsDue = new Set(
    followups
      .filter(
        (f) =>
          f.status === "Scheduled" &&
          (f.scheduledDate || f.followupDate.slice(0, 10)) <= todayIso,
      )
      .map((f) => f.leadId),
  ).size;

  const conversionRate =
    totalLeads > 0 ? Math.round((admissionsConverted / totalLeads) * 1000) / 10 : 0;

  const sourceCounts = new Map<string, number>();
  for (const lead of leads) {
    const label = lead.sourceName || "Unassigned Source";
    sourceCounts.set(label, (sourceCounts.get(label) ?? 0) + 1);
  }
  const sourceOverview = Array.from(sourceCounts.entries())
    .map(([sourceName, count]) => ({ sourceName, count }))
    .sort((a, b) => b.count - a.count);

  const pipelineOverview =
    stages.length > 0
      ? [...stages]
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((stage) => ({
            stageName: stage.name,
            count: leads.filter((lead) => lead.stageId === stage.id).length,
            sortOrder: stage.sortOrder,
          }))
      : WAYTONE_CRM_STAGE_NAMES.map((stageName, idx) => ({
          stageName,
          count: countByStage(stageName),
          sortOrder: idx + 1,
        }));

  const employeeStats = new Map<
    string,
    { employeeId: string; employeeName: string; totalLeads: number; convertedLeads: number }
  >();

  for (const lead of leads) {
    const key = lead.assignedTo ?? "unassigned";
    const name = lead.assignedToName || "Unassigned";
    const current = employeeStats.get(key) ?? {
      employeeId: key,
      employeeName: name,
      totalLeads: 0,
      convertedLeads: 0,
    };
    current.totalLeads += 1;
    if (
      lead.status === "Converted" ||
      lead.status === "Won" ||
      lead.stageName.toLowerCase() === "admission"
    ) {
      current.convertedLeads += 1;
    }
    employeeStats.set(key, current);
  }

  const employeePerformance = Array.from(employeeStats.values())
    .map((entry) => ({
      ...entry,
      conversionRate:
        entry.totalLeads > 0
          ? Math.round((entry.convertedLeads / entry.totalLeads) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.totalLeads - a.totalLeads);

  return {
    totalLeads,
    newEnquiries,
    contacted,
    interested,
    followupsDue,
    demoBooked,
    admissionsConverted,
    lostLeads,
    conversionRate,
    sourceOverview,
    pipelineOverview,
    employeePerformance,
    recentActivities: activities,
    todaysFollowups,
  };
}

interface RawRelationRecord {
  [key: string]: unknown;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isMissingSchemaError(error: { code?: string; message?: string } | null): boolean {
  if (!error) {
    return false;
  }
  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();
  return (
    code === "PGRST205" ||
    code === "42P01" ||
    message.includes("could not find the table") ||
    message.includes("does not exist")
  );
}

/**
 * Loads live CRM workspace data from Supabase when authenticated and migrated.
 * Cleanly returns zeroed empty workspace state otherwise without inventing demo data.
 */
export async function fetchCrmWorkspaceSnapshot(): Promise<CrmWorkspaceSnapshot> {
  const config = getSupabaseConfigurationSummary();
  if (!config.isConfigured || !supabase) {
    return createEmptyCrmWorkspaceSnapshot(
      "Supabase environment is not configured; displaying empty CRM workspace.",
      { schemaReady: false, isAuthenticated: false },
    );
  }

  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  const user = sessionData?.session?.user ?? null;

  if (sessionError || !user) {
    return createEmptyCrmWorkspaceSnapshot(
      "Sign in with an authorized Waytone account to access live Supabase CRM records.",
      { schemaReady: false, isAuthenticated: false },
    );
  }

  // Resolve active Waytone staff membership context cleanly without leftover multi-company queries
  const membershipRes = await supabase
    .from("company_memberships")
    .select("id, company_id, roles(name)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (membershipRes.error) {
    if (isMissingSchemaError(membershipRes.error)) {
      return createEmptyCrmWorkspaceSnapshot(
        "Database CRM migrations have not been executed yet; displaying zero-value empty states.",
        { schemaReady: false, isAuthenticated: true },
      );
    }
    throw new Error(membershipRes.error.message);
  }

  const companyId = membershipRes.data?.company_id ?? null;
  if (!companyId) {
    return createEmptyCrmWorkspaceSnapshot(
      "Active Waytone staff membership was not found for this account.",
      { schemaReady: false, isAuthenticated: true },
    );
  }

  const roleRelation = membershipRes.data?.roles as { name?: string } | null | undefined;
  const roleKey = mapDatabaseRoleNameToCrmRole(roleRelation?.name, false);

  const [
    stagesRes,
    sourcesWithLockRes,
    sourceAccessRes,
    employeesRes,
    profilesRes,
    lossReasonsRes,
    leadsRes,
    followupsRes,
    importJobsRes,
    auditRes,
    callOutcomeRes,
    stageHistoryRes,
  ] = await Promise.all([
    supabase
      .from("pipeline_stages")
      .select("id, company_id, pipeline_id, name, color, probability, sort_order, is_won_stage, is_lost_stage")
      .eq("company_id", companyId)
      .order("sort_order", { ascending: true }),
    supabase
      .from("lead_sources")
      .select("id, company_id, name, is_active, is_locked, created_at")
      .eq("company_id", companyId)
      .order("name", { ascending: true }),
    supabase
      .from("lead_source_access")
      .select("source_id, user_id")
      .eq("company_id", companyId),
    supabase
      .from("company_memberships")
      .select("id, user_id, designation")
      .eq("company_id", companyId)
      .eq("status", "active"),
    supabase
      .from("user_profiles")
      .select("id, full_name, email"),
    supabase
      .from("lead_loss_reasons")
      .select("id, name")
      .eq("company_id", companyId)
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("leads")
      .select(
        "id, company_id, lead_name, contact_id, student_id, email, phone, normalized_phone, source_id, pipeline_id, stage_id, assigned_to, loss_reason_id, priority, status, course_interested, enquiry_date, next_followup_date, next_followup_time, last_contacted_at, notes, created_at, updated_at, contacts(id, contact_name, phone, whatsapp_number, email, address, place), students(id, student_name, grade_class, age, gender)",
      )
      .eq("company_id", companyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("lead_followups")
      .select(
        "id, company_id, lead_id, assigned_to, followup_date, scheduled_date, scheduled_time, followup_type, status, outcome, notes, completed_at, created_at",
      )
      .eq("company_id", companyId)
      .order("followup_date", { ascending: true }),
    supabase
      .from("lead_import_jobs")
      .select(
        "id, file_name, file_type, idempotency_key, total_rows, imported_count, skipped_count, failed_count, duplicate_count, status, created_at, completed_at",
      )
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("crm_audit_logs")
      .select("id, action, metadata, created_at")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("lead_interactions")
      .select("lead_id, outcome, interaction_date")
      .eq("company_id", companyId)
      .eq("interaction_type", "Call")
      .order("interaction_date", { ascending: false })
      .limit(500),
    supabase
      .from("lead_stage_history")
      .select("lead_id, from_stage_id, to_stage_id")
      .eq("company_id", companyId)
      .limit(4000),
  ]);

  if (leadsRes.error && isMissingSchemaError(leadsRes.error)) {
    return createEmptyCrmWorkspaceSnapshot(
      "CRM migrations (Step 15.6) are pending execution on Supabase.",
      { schemaReady: false, isAuthenticated: true },
    );
  }

  const stages: CrmPipelineStage[] = (stagesRes.data ?? []).map((row) => ({
    id: row.id,
    companyId: row.company_id,
    pipelineId: row.pipeline_id,
    name: row.name,
    color: row.color,
    probability: row.probability,
    sortOrder: row.sort_order,
    isWonStage: Boolean(row.is_won_stage),
    isLostStage: Boolean(row.is_lost_stage),
  }));

  let sourcesData: Array<Record<string, unknown>> = (sourcesWithLockRes.data ?? []) as Array<
    Record<string, unknown>
  >;
  if (sourcesWithLockRes.error) {
    const fallbackSourcesRes = await supabase
      .from("lead_sources")
      .select("id, company_id, name, is_active, created_at")
      .eq("company_id", companyId)
      .order("name", { ascending: true });
    sourcesData = (fallbackSourcesRes.data ?? []) as Array<Record<string, unknown>>;
  }

  const allowedUserIdsBySource = new Map<string, string[]>();
  if (!sourceAccessRes.error && Array.isArray(sourceAccessRes.data)) {
    for (const acc of sourceAccessRes.data as Array<Record<string, unknown>>) {
      const sid = asString(acc.source_id);
      const uid = asString(acc.user_id);
      if (!sid || !uid) continue;
      const list = allowedUserIdsBySource.get(sid) ?? [];
      if (!list.includes(uid)) {
        list.push(uid);
      }
      allowedUserIdsBySource.set(sid, list);
    }
  }

  const allSources: CrmLeadSource[] = sourcesData.map((row) => {
    const sourceId = asString(row.id);
    return {
      id: sourceId,
      companyId: asString(row.company_id),
      name: asString(row.name),
      isActive: Boolean(row.is_active),
      isLocked: Boolean(row.is_locked),
      allowedUserIds: allowedUserIdsBySource.get(sourceId) ?? [],
      createdAt: asString(row.created_at),
    };
  });

  const callerDbRole = roleRelation?.name ?? "";
  const isTelecallerScope = roleKey === "crm_employee";
  const sources: CrmLeadSource[] = isTelecallerScope
    ? allSources.filter((src) => isDataSourceAccessibleToUser(src, user.id, callerDbRole))
    : allSources;
  const sourceObjById = new Map(allSources.map((src) => [src.id, src]));

  const profileNameByUserId = new Map(
    (profilesRes.data ?? []).map((p) => [
      p.id,
      (p.full_name as string | null) || (p.email as string | null) || "",
    ]),
  );

  const employees: CrmEmployeeOption[] = (employeesRes.data ?? []).map((row) => ({
    userId: row.user_id,
    membershipId: row.id,
    fullName: profileNameByUserId.get(row.user_id) || row.designation || "Team Member",
    designation: row.designation ?? "",
  }));

  const stageById = new Map(stages.map((stage) => [stage.id, stage.name]));
  const sourceById = new Map(allSources.map((src) => [src.id, src.name]));
  const empByUserId = new Map(employees.map((emp) => [emp.userId, emp.fullName]));
  const reasonById = new Map((lossReasonsRes.data ?? []).map((r) => [r.id, r.name]));
  const latestCallOutcomeByLeadId = new Map<string, string>();
  for (const cRow of callOutcomeRes.data ?? []) {
    if (!latestCallOutcomeByLeadId.has(cRow.lead_id) && typeof cRow.outcome === "string") {
      latestCallOutcomeByLeadId.set(cRow.lead_id, cRow.outcome.trim());
    }
  }

  const processingStageIdSet = new Set(
    stages
      .filter((s) => {
        const lower = s.name.trim().toLowerCase();
        return (
          lower === "follow-up" ||
          lower === "follow up" ||
          lower === "followup" ||
          lower === "demo booked" ||
          lower === "demo scheduled" ||
          lower === "to demo" ||
          lower === "demo completed" ||
          lower === "interest" ||
          lower === "interested"
        );
      })
      .map((s) => s.id),
  );
  const enteredProcessingLeadIds = new Set<string>();
  for (const sh of stageHistoryRes.data ?? []) {
    if (
      (sh.to_stage_id && processingStageIdSet.has(sh.to_stage_id)) ||
      (sh.from_stage_id && processingStageIdSet.has(sh.from_stage_id))
    ) {
      enteredProcessingLeadIds.add(sh.lead_id);
    }
  }
  for (const fu of followupsRes.data ?? []) {
    if (fu.lead_id) {
      enteredProcessingLeadIds.add(fu.lead_id);
    }
  }

  const rawLeads: CrmLeadRecord[] = (leadsRes.data ?? []).map((rawRow) => {
    const row = rawRow as RawRelationRecord;
    const contact = (row.contacts as RawRelationRecord | null) ?? null;
    const student = (row.students as RawRelationRecord | null) ?? null;
    const primaryPhone = asString(contact?.phone) || asString(row.phone);

    return {
      id: asString(row.id),
      companyId: asString(row.company_id),
      contactId: asString(row.contact_id) || null,
      studentId: asString(row.student_id) || null,
      leadName: asString(row.lead_name),
      parentName: asString(contact?.contact_name) || asString(row.lead_name),
      primaryPhone,
      normalizedPhone:
        asString(row.normalized_phone) || normalizePhoneNumber(primaryPhone),
      whatsappNumber: asString(contact?.whatsapp_number) || primaryPhone,
      email: asString(contact?.email) || asString(row.email),
      address: asString(contact?.address),
      place: asString(contact?.place),
      studentName: asString(student?.student_name) || asString(row.lead_name),
      gradeClass: asString(student?.grade_class),
      age: asNullableNumber(student?.age),
      gender: asString(student?.gender),
      courseInterested: asString(row.course_interested),
      sourceId: asString(row.source_id) || null,
      sourceName: sourceById.get(asString(row.source_id)) ?? "",
      pipelineId: asString(row.pipeline_id),
      stageId: asString(row.stage_id),
      stageName: stageById.get(asString(row.stage_id)) ?? "New Enquiry",
      assignedTo: asString(row.assigned_to) || null,
      assignedToName: empByUserId.get(asString(row.assigned_to)) ?? "Unassigned",
      priority: (asString(row.priority, "Medium") as CrmLeadPriority),
      status: (asString(row.status, "Open") as CrmLeadStatus),
      enquiryDate: asString(row.enquiry_date),
      nextFollowupDate: asString(row.next_followup_date),
      nextFollowupTime: asString(row.next_followup_time),
      lastContactedAt: asString(row.last_contacted_at) || null,
      latestCallOutcome: latestCallOutcomeByLeadId.get(asString(row.id)) ?? "",
      enteredProcessing:
        enteredProcessingLeadIds.has(asString(row.id)) ||
        processingStageIdSet.has(asString(row.stage_id)) ||
        (stageById.get(asString(row.stage_id)) ?? "").trim().toLowerCase() === "lost",
      notes: asString(row.notes),
      lossReasonId: asString(row.loss_reason_id) || null,
      lossReasonName: reasonById.get(asString(row.loss_reason_id)) ?? "",
      createdAt: asString(row.created_at),
      updatedAt: asString(row.updated_at),
    };
  });

  const leads: CrmLeadRecord[] = isTelecallerScope
    ? rawLeads.filter((l) => {
        if (!l.sourceId) return true;
        return isDataSourceAccessibleToUser(
          sourceObjById.get(l.sourceId) ?? null,
          user.id,
          callerDbRole,
        );
      })
    : rawLeads;

  const leadById = new Map(leads.map((lead) => [lead.id, lead]));
  const visibleFollowupRaw = isTelecallerScope
    ? (followupsRes.data ?? []).filter((row) => leadById.has(row.lead_id))
    : (followupsRes.data ?? []);

  const followups: CrmFollowupItem[] = visibleFollowupRaw.map((row) => {
    const parentLead = leadById.get(row.lead_id);
    return {
      id: row.id,
      companyId: row.company_id,
      leadId: row.lead_id,
      leadName: parentLead?.leadName ?? "Lead",
      parentName: parentLead?.parentName ?? "",
      primaryPhone: parentLead?.primaryPhone ?? "",
      assignedTo: row.assigned_to,
      assignedToName: row.assigned_to
        ? empByUserId.get(row.assigned_to) ?? "Staff"
        : "Unassigned",
      followupDate: row.followup_date,
      scheduledDate: row.scheduled_date ?? row.followup_date.slice(0, 10),
      scheduledTime: row.scheduled_time ?? "",
      followupType: row.followup_type as CrmFollowupType,
      status: row.status,
      outcome: row.outcome ?? "",
      notes: row.notes ?? "",
      completedAt: row.completed_at,
      createdAt: row.created_at,
    };
  });

  const importJobs: CrmImportJobRecord[] = (importJobsRes.data ?? []).map((row) => ({
    id: row.id,
    fileName: row.file_name,
    fileType: row.file_type,
    idempotencyKey: row.idempotency_key,
    totalRows: row.total_rows,
    importedCount: row.imported_count,
    skippedCount: row.skipped_count,
    failedCount: row.failed_count,
    duplicateCount: row.duplicate_count,
    status: row.status,
    createdAt: row.created_at,
    completedAt: row.completed_at,
  }));

  const recentActivities = (auditRes.data ?? []).map((row) => {
    const meta = (row.metadata as Record<string, unknown> | null) ?? {};
    const leadLabel = typeof meta.lead_name === "string" ? ` (${meta.lead_name})` : "";
    return {
      id: row.id,
      action: row.action,
      description: `${row.action.replace(/_/g, " ")}${leadLabel}`,
      createdAt: row.created_at,
    };
  });

  const courses = Array.from(
    new Set(leads.map((l) => l.courseInterested.trim()).filter(Boolean)),
  ).sort();

  const metrics = computeCrmDashboardMetrics(
    leads,
    stages,
    followups,
    recentActivities,
  );

  return {
    schemaReady: true,
    isAuthenticated: true,
    statusMessage: "Live CRM records loaded from Supabase.",
    companyId,
    currentUserId: user.id,
    roleKey,
    stages,
    sources,
    employees,
    courses,
    lossReasons: (lossReasonsRes.data ?? []).map((r) => ({ id: r.id, name: r.name })),
    leads,
    followups,
    importJobs,
    metrics,
  };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractStageSelectionLabel(rawSelection: string): string {
  const trimmed = rawSelection.trim();
  if (trimmed.startsWith("name:")) return trimmed.slice(5).trim();
  if (trimmed.startsWith("call_outcome:")) return trimmed.slice(13).trim();
  if (/^stage-\d+$/i.test(trimmed)) {
    const idx = Number(trimmed.slice(6)) - 1;
    return WAYTONE_CRM_STAGE_NAMES[idx] ?? trimmed;
  }
  return trimmed;
}

function findMatchingPipelineStageRow(
  rows: ReadonlyArray<{ id: string; name: string | null }>,
  targetLabel: string,
): { id: string; name: string | null } | undefined {
  const lower = targetLabel.trim().toLowerCase();
  const aliasMap: Record<string, string[]> = {
    interest: ["interest", "interested"],
    interested: ["interested", "interest"],
    "follow-up": ["follow-up", "follow up", "followup"],
    "follow up": ["follow up", "follow-up", "followup"],
    "demo booked": ["demo booked", "demo scheduled", "to demo"],
    "switch off": ["switch off", "switched off"],
    "call not attending": ["call not attending", "call not connected", "not connected"],
    "wrong lead": ["wrong lead", "wrong data"],
  };
  const candidates = aliasMap[lower] ?? [lower];
  return rows.find((r) => candidates.includes((r.name ?? "").trim().toLowerCase()));
}

async function resolvePipelineStageBySelection(
  companyId: string,
  stageSelection: string,
): Promise<{ stageId: string | null; unresolvedLabel: string | null }> {
  const clean = stageSelection.trim();
  if (!clean) {
    return { stageId: null, unresolvedLabel: null };
  }
  if (UUID_RE.test(clean)) {
    return { stageId: clean, unresolvedLabel: null };
  }
  if (!supabase) {
    return { stageId: null, unresolvedLabel: extractStageSelectionLabel(clean) };
  }

  const label = extractStageSelectionLabel(clean);
  const { data: stageRows } = await supabase
    .from("pipeline_stages")
    .select("id, name")
    .eq("company_id", companyId);

  const matched = findMatchingPipelineStageRow(stageRows ?? [], label);
  if (matched?.id) {
    return { stageId: matched.id, unresolvedLabel: null };
  }

  return { stageId: null, unresolvedLabel: label };
}

export async function createWaytoneLead(
  companyId: string,
  input: CrmLeadFormInput,
): Promise<string> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const resolvedStage = input.stageId
    ? await resolvePipelineStageBySelection(companyId, input.stageId)
    : { stageId: null, unresolvedLabel: null };
  const resolvedStageId = resolvedStage.stageId;

  const parsedAge = input.age.trim() ? Number(input.age.trim()) : null;
  const { data, error } = await supabase.rpc("create_waytone_lead_atomic", {
    p_company_id: companyId,
    p_parent_name: input.parentName.trim(),
    p_primary_phone: input.primaryPhone.trim(),
    p_whatsapp_number: input.whatsappNumber.trim() || null,
    p_email: input.email.trim() || null,
    p_address: input.address.trim() || null,
    p_place: input.place.trim() || null,
    p_student_name: input.studentName.trim() || null,
    p_grade_class: input.gradeClass.trim(),
    p_age: parsedAge,
    p_gender: input.gender.trim() || null,
    p_course_interested: input.courseInterested.trim(),
    p_source_id: input.sourceId || null,
    p_pipeline_id: null,
    p_stage_id: resolvedStageId,
    p_assigned_to: input.assignedTo || null,
    p_priority: input.priority,
    p_enquiry_date: input.enquiryDate || getTodayIstIso(),
    p_next_followup_date: input.nextFollowupDate || null,
    p_next_followup_time: input.nextFollowupTime.trim() || null,
    p_notes: input.notes.trim(),
  });

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to create lead record.");
  }

  const leadId = String(data);
  if (!resolvedStageId && resolvedStage.unresolvedLabel) {
    await changeWaytoneLeadStage(
      companyId,
      leadId,
      `name:${resolvedStage.unresolvedLabel}`,
      `Initial status set to ${resolvedStage.unresolvedLabel}`,
    );
  }
  return leadId;
}

export async function updateWaytoneLead(
  companyId: string,
  lead: CrmLeadRecord,
  input: CrmLeadFormInput,
): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  if (lead.contactId) {
    const { error: contactErr } = await supabase
      .from("contacts")
      .update({
        contact_name: input.parentName.trim(),
        phone: input.primaryPhone.trim(),
        whatsapp_number: input.whatsappNumber.trim() || null,
        email: input.email.trim() || null,
        address: input.address.trim() || null,
        place: input.place.trim() || null,
      })
      .eq("id", lead.contactId)
      .eq("company_id", companyId);
    if (contactErr) throw new Error(contactErr.message);
  }

  let studentId = lead.studentId;
  if (studentId && input.studentName.trim()) {
    const { error: studentErr } = await supabase
      .from("students")
      .update({
        student_name: input.studentName.trim(),
        grade_class: input.gradeClass.trim(),
        age: input.age.trim() ? Number(input.age.trim()) : null,
        gender: input.gender.trim() || null,
      })
      .eq("id", studentId)
      .eq("company_id", companyId);
    if (studentErr) throw new Error(studentErr.message);
  } else if (!studentId && input.studentName.trim()) {
    const { data: createdStudent, error: createStudentErr } = await supabase
      .from("students")
      .insert({
        company_id: companyId,
        contact_id: lead.contactId,
        student_name: input.studentName.trim(),
        grade_class: input.gradeClass.trim(),
        age: input.age.trim() ? Number(input.age.trim()) : null,
        gender: input.gender.trim() || null,
        status: lead.status === "Converted" ? "Admitted" : lead.status === "Lost" ? "Inactive" : "Enquiry",
      })
      .select("id")
      .single();
    if (createStudentErr) throw new Error(createStudentErr.message);
    studentId = createdStudent?.id ?? null;
  }

  const displayName = input.studentName.trim()
    ? `${input.studentName.trim()} (${input.parentName.trim()})`
    : input.parentName.trim();

  const { error: leadErr } = await supabase
    .from("leads")
    .update({
      lead_name: displayName,
      student_id: studentId,
      phone: input.primaryPhone.trim(),
      email: input.email.trim() || null,
      source_id: input.sourceId || null,
      priority: input.priority,
      course_interested: input.courseInterested.trim(),
      enquiry_date: input.enquiryDate,
      next_followup_date: input.nextFollowupDate || null,
      next_followup_time: input.nextFollowupTime.trim() || null,
      notes: input.notes.trim(),
    })
    .eq("id", lead.id)
    .eq("company_id", companyId);

  if (leadErr) {
    throw new Error(leadErr.message);
  }

  if (input.stageId && input.stageId !== lead.stageId) {
    const chosenLabel = extractStageSelectionLabel(input.stageId);
    const currentCanonical = resolveLeadCanonicalStage(lead);
    const isSameNonUuidCanonical =
      !UUID_RE.test(input.stageId.trim()) &&
      chosenLabel.toLowerCase() === currentCanonical.toLowerCase();

    if (!isSameNonUuidCanonical) {
      await changeWaytoneLeadStage(
        companyId,
        lead.id,
        input.stageId,
        "Updated via lead edit form",
        input.notes.trim().length === 0,
      );
    }
  }

  if (input.assignedTo !== (lead.assignedTo ?? "")) {
    await reassignWaytoneLead(
      companyId,
      lead.id,
      input.assignedTo || null,
      "Reassigned via lead edit form",
    );
  }
}

export async function changeWaytoneLeadStage(
  companyId: string,
  leadId: string,
  toStageId: string,
  reason = "",
  syncLeadNote = true,
): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const resolved = await resolvePipelineStageBySelection(companyId, toStageId);
  if (resolved.stageId) {
    const { error } = await supabase.rpc("move_lead_pipeline_stage", {
      p_company_id: companyId,
      p_lead_id: leadId,
      p_to_stage_id: resolved.stageId,
      p_reason: reason,
    });

    if (error) {
      throw new Error(error.message);
    }
    return;
  }

  if (resolved.unresolvedLabel) {
    const outcome = resolved.unresolvedLabel;
    const outcomeLower = outcome.toLowerCase();
    const { data: userData } = await supabase.auth.getUser();
    const noteText = reason.trim() || `Lead status updated to ${outcome}`;

    const { error: intErr } = await supabase.from("lead_interactions").insert({
      company_id: companyId,
      lead_id: leadId,
      employee_id: userData.user?.id ?? null,
      interaction_type: "Call",
      outcome,
      notes: noteText,
    });
    if (intErr) throw new Error(intErr.message);

    const leadPatch: Record<string, unknown> = {};
    if (outcomeLower === "wrong lead" || outcomeLower === "not interested" || outcomeLower === "lost") {
      leadPatch.status = "Lost";
      leadPatch.next_followup_date = null;
      leadPatch.next_followup_time = "";
    } else if (
      outcomeLower === "call in vacation" ||
      outcomeLower === "call in vacation / 3 month later" ||
      outcomeLower === "call in vacation / 3m later" ||
      outcomeLower === "vacation" ||
      outcomeLower === "vacation data" ||
      outcomeLower === "3 month later" ||
      outcomeLower === "3 months later"
    ) {
      leadPatch.status = "Open";
      leadPatch.next_followup_date = null;
      leadPatch.next_followup_time = "";
      await supabase
        .from("lead_followups")
        .update({ status: "Cancelled" })
        .eq("company_id", companyId)
        .eq("lead_id", leadId)
        .eq("status", "Scheduled");
    } else if (outcomeLower === "admission") {
      leadPatch.status = "Converted";
    }
    if (syncLeadNote) {
      leadPatch.notes = noteText;
    }

    if (Object.keys(leadPatch).length > 0) {
      const { error: updErr } = await supabase
        .from("leads")
        .update(leadPatch)
        .eq("id", leadId)
        .eq("company_id", companyId);
      if (updErr) throw new Error(updErr.message);
    }
    return;
  }

  throw new Error("Please select a valid pipeline stage.");
}

export async function createOrGetLeadLossReason(
  companyId: string,
  reasonName: string,
): Promise<{ id: string | null; name: string }> {
  const cleanName = reasonName.trim().replace(/\s+/g, " ");
  if (!cleanName) {
    throw new Error("Reason text is required.");
  }
  if (!supabase) {
    return { id: null, name: cleanName };
  }

  const { data, error } = await supabase.rpc("add_lead_loss_reason", {
    p_company_id: companyId,
    p_name: cleanName,
  });

  if (!error && Array.isArray(data) && data.length > 0) {
    const first = data[0] as { id?: string; name?: string };
    return {
      id: first.id ? String(first.id) : null,
      name: String(first.name ?? cleanName),
    };
  }

  return { id: null, name: cleanName };
}

export async function markWaytoneLeadLost(
  companyId: string,
  leadId: string,
  lostStageId: string,
  lossReasonId: string | null,
  reason: string,
): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const patch: Record<string, unknown> = {
    next_followup_date: null,
    next_followup_time: "",
  };
  if (lossReasonId) {
    patch.loss_reason_id = lossReasonId;
  }

  const { error: reasonErr } = await supabase
    .from("leads")
    .update(patch)
    .eq("id", leadId)
    .eq("company_id", companyId);
  if (reasonErr) throw new Error(reasonErr.message);

  await changeWaytoneLeadStage(companyId, leadId, lostStageId, reason);
}

export async function reassignWaytoneLead(
  companyId: string,
  leadId: string,
  assignedTo: string | null,
  reason = "",
): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const { data: userData } = await supabase.auth.getUser();

  const { error: updateErr } = await supabase
    .from("leads")
    .update({ assigned_to: assignedTo })
    .eq("id", leadId)
    .eq("company_id", companyId);
  if (updateErr) throw new Error(updateErr.message);

  if (assignedTo) {
    const { error: historyErr } = await supabase.from("lead_assignments").insert({
      company_id: companyId,
      lead_id: leadId,
      assigned_to: assignedTo,
      assigned_by: userData.user?.id ?? null,
      assignment_type: "Reassignment",
      reason,
    });
    if (historyErr) throw new Error(historyErr.message);
  }
}

function buildFollowupTimestampIso(dateStr: string, rawTime: string): string {
  const cleanDate = dateStr.trim();
  const cleanTime = rawTime.trim();
  const amPmMatch = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(cleanTime);
  let hh = "10";
  let mm = "00";
  if (amPmMatch) {
    let hour = Number(amPmMatch[1]);
    const minute = amPmMatch[2];
    const meridiem = amPmMatch[3].toUpperCase();
    if (meridiem === "PM" && hour < 12) hour += 12;
    if (meridiem === "AM" && hour === 12) hour = 0;
    hh = String(hour).padStart(2, "0");
    mm = minute;
  } else {
    const h24Match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(cleanTime);
    if (h24Match) {
      hh = String(Math.min(23, Math.max(0, Number(h24Match[1])))).padStart(2, "0");
      mm = h24Match[2];
    }
  }
  const parsed = new Date(`${cleanDate}T${hh}:${mm}:00+05:30`);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(`${cleanDate}T10:00:00+05:30`).toISOString();
  }
  return parsed.toISOString();
}

export async function scheduleWaytoneFollowup(params: {
  companyId: string;
  leadId: string;
  assignedTo: string | null;
  scheduledDate: string;
  scheduledTime: string;
  followupType: CrmFollowupType;
  notes: string;
}): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const { data: userData } = await supabase.auth.getUser();
  const timestamp = buildFollowupTimestampIso(params.scheduledDate, params.scheduledTime);

  const { error } = await supabase.from("lead_followups").insert({
    company_id: params.companyId,
    lead_id: params.leadId,
    assigned_to: params.assignedTo,
    followup_date: timestamp,
    scheduled_date: params.scheduledDate,
    scheduled_time: params.scheduledTime || null,
    followup_type: params.followupType,
    status: "Scheduled",
    notes: params.notes.trim(),
    created_by: userData.user?.id ?? null,
  });

  if (error) throw new Error(error.message);

  const leadUpdatePayload: Record<string, unknown> = {
    next_followup_date: params.scheduledDate,
    next_followup_time: params.scheduledTime || null,
  };
  if (params.assignedTo) {
    leadUpdatePayload.assigned_to = params.assignedTo;
  }

  const { error: leadUpdateErr } = await supabase
    .from("leads")
    .update(leadUpdatePayload)
    .eq("id", params.leadId)
    .eq("company_id", params.companyId);
  if (leadUpdateErr) throw new Error(leadUpdateErr.message);
}

export async function completeWaytoneFollowup(
  companyId: string,
  followupId: string,
  outcome: string,
  notes: string,
): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const { error } = await supabase
    .from("lead_followups")
    .update({
      status: "Completed",
      outcome: outcome.trim(),
      notes: notes.trim(),
      completed_at: new Date().toISOString(),
    })
    .eq("id", followupId)
    .eq("company_id", companyId);

  if (error) throw new Error(error.message);
}

export async function rescheduleWaytoneFollowup(
  companyId: string,
  followupId: string,
  scheduledDate: string,
  scheduledTime: string,
  notes: string,
): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const timestamp = buildFollowupTimestampIso(scheduledDate, scheduledTime);

  const { data: updatedRow, error } = await supabase
    .from("lead_followups")
    .update({
      status: "Scheduled",
      followup_date: timestamp,
      scheduled_date: scheduledDate,
      scheduled_time: scheduledTime || null,
      notes: notes.trim(),
    })
    .eq("id", followupId)
    .eq("company_id", companyId)
    .select("lead_id")
    .maybeSingle();

  if (error) throw new Error(error.message);

  if (updatedRow?.lead_id) {
    await supabase
      .from("leads")
      .update({
        next_followup_date: scheduledDate,
        next_followup_time: scheduledTime || null,
      })
      .eq("id", updatedRow.lead_id)
      .eq("company_id", companyId);
  }
}

export async function rescheduleLeadFollowupDate(params: {
  companyId: string;
  leadId: string;
  scheduledDate: string;
  assignedTo?: string | null;
  notes?: string;
}): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const cleanDate = params.scheduledDate.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    throw new Error("Please select a valid follow-up date.");
  }

  const timestamp = buildFollowupTimestampIso(cleanDate, "");
  const cleanNote = (params.notes ?? "").trim();

  const { error: leadErr } = await supabase
    .from("leads")
    .update({
      next_followup_date: cleanDate,
      next_followup_time: null,
    })
    .eq("id", params.leadId)
    .eq("company_id", params.companyId);

  if (leadErr) {
    throw new Error(leadErr.message);
  }

  const updatePayload: Record<string, unknown> = {
    status: "Scheduled",
    followup_date: timestamp,
    scheduled_date: cleanDate,
    scheduled_time: null,
  };
  if (cleanNote) {
    updatePayload.notes = cleanNote;
  }

  const { data: updatedRows, error: fuErr } = await supabase
    .from("lead_followups")
    .update(updatePayload)
    .eq("company_id", params.companyId)
    .eq("lead_id", params.leadId)
    .eq("status", "Scheduled")
    .select("id");

  if (!fuErr && (!updatedRows || updatedRows.length === 0)) {
    const { data: userData } = await supabase.auth.getUser();
    await supabase.from("lead_followups").insert({
      company_id: params.companyId,
      lead_id: params.leadId,
      assigned_to: params.assignedTo || userData.user?.id || null,
      followup_date: timestamp,
      scheduled_date: cleanDate,
      scheduled_time: null,
      followup_type: "Call",
      status: "Scheduled",
      notes: cleanNote || "Rescheduled follow-up date",
      created_by: userData.user?.id ?? null,
    });
  }
}

export async function addWaytoneLeadNote(
  companyId: string,
  leadId: string,
  notes: string,
  interactionType = "Note",
  outcome = "",
): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const { data: userData } = await supabase.auth.getUser();
  const { error } = await supabase.from("lead_interactions").insert({
    company_id: companyId,
    lead_id: leadId,
    employee_id: userData.user?.id ?? null,
    interaction_type: interactionType,
    outcome: outcome.trim(),
    notes: notes.trim(),
  });
  if (error) throw new Error(error.message);

  const isAlreadyAdmissionDone = outcome.trim().toLowerCase() === "already admission done";

  if (notes.trim() || isAlreadyAdmissionDone) {
    const updatePayload: Record<string, unknown> = {};
    if (notes.trim()) {
      updatePayload.notes = notes.trim();
    }
    if (isAlreadyAdmissionDone) {
      updatePayload.next_followup_date = null;
      updatePayload.next_followup_time = "";
    }
    await supabase
      .from("leads")
      .update(updatePayload)
      .eq("id", leadId)
      .eq("company_id", companyId);
  }

  if (isAlreadyAdmissionDone) {
    await supabase
      .from("lead_followups")
      .update({ status: "Cancelled" })
      .eq("company_id", companyId)
      .eq("lead_id", leadId)
      .eq("status", "Scheduled");
  }
}

export async function fetchWaytoneLeadDetails(
  companyId: string,
  leadId: string,
  employees: readonly CrmEmployeeOption[],
  stages: readonly CrmPipelineStage[],
): Promise<{
  interactions: CrmInteractionItem[];
  stageHistory: CrmStageHistoryItem[];
  assignmentHistory: CrmAssignmentHistoryItem[];
}> {
  if (!supabase) {
    return { interactions: [], stageHistory: [], assignmentHistory: [] };
  }

  const empMap = new Map(employees.map((e) => [e.userId, e.fullName]));
  const stageMap = new Map(stages.map((s) => [s.id, s.name]));

  const [interactionsRes, stagesRes, assignmentsRes] = await Promise.all([
    supabase
      .from("lead_interactions")
      .select("id, lead_id, employee_id, interaction_type, interaction_date, outcome, notes")
      .eq("company_id", companyId)
      .eq("lead_id", leadId)
      .order("interaction_date", { ascending: false }),
    supabase
      .from("lead_stage_history")
      .select("id, lead_id, from_stage_id, to_stage_id, changed_by, changed_at, reason")
      .eq("company_id", companyId)
      .eq("lead_id", leadId)
      .order("changed_at", { ascending: false }),
    supabase
      .from("lead_assignments")
      .select("id, lead_id, assigned_to, assigned_by, assignment_type, assigned_at, reason")
      .eq("company_id", companyId)
      .eq("lead_id", leadId)
      .order("assigned_at", { ascending: false }),
  ]);

  return {
    interactions: (interactionsRes.data ?? []).map((row) => ({
      id: row.id,
      leadId: row.lead_id,
      employeeId: row.employee_id,
      employeeName: row.employee_id ? empMap.get(row.employee_id) ?? "Staff" : "System",
      interactionType: row.interaction_type,
      interactionDate: row.interaction_date,
      outcome: row.outcome ?? "",
      notes: row.notes ?? "",
    })),
    stageHistory: (stagesRes.data ?? []).map((row) => ({
      id: row.id,
      leadId: row.lead_id,
      fromStageName: row.from_stage_id ? stageMap.get(row.from_stage_id) ?? "Stage" : "Initial",
      toStageName: stageMap.get(row.to_stage_id) ?? "Stage",
      changedByName: row.changed_by ? empMap.get(row.changed_by) ?? "Staff" : "System",
      changedAt: row.changed_at,
      reason: row.reason ?? "",
    })),
    assignmentHistory: (assignmentsRes.data ?? []).map((row) => ({
      id: row.id,
      leadId: row.lead_id,
      assignedToName: empMap.get(row.assigned_to) ?? "Staff",
      assignedByName: row.assigned_by ? empMap.get(row.assigned_by) ?? "Manager" : "System",
      assignmentType: row.assignment_type,
      assignedAt: row.assigned_at,
      reason: row.reason ?? "",
    })),
  };
}

export async function fetchCrmLeadAssignments(
  companyId: string,
  assignedTo?: string | null,
): Promise<Array<{ leadId: string; assignedTo: string; assignedAt: string }>> {
  if (!supabase) return [];

  let query = supabase
    .from("lead_assignments")
    .select("lead_id, assigned_to, assigned_at")
    .eq("company_id", companyId)
    .order("assigned_at", { ascending: false })
    .limit(500);

  if (assignedTo) {
    query = query.eq("assigned_to", assignedTo);
  }

  const { data, error } = await query;
  if (error || !data) return [];

  return data.map((row) => ({
    leadId: row.lead_id,
    assignedTo: row.assigned_to,
    assignedAt: row.assigned_at,
  }));
}

export function normalizeLeadSourceName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export async function resolveOrCreateWaytoneLeadSource(
  companyId: string,
  rawName: string,
): Promise<string> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const normalized = normalizeLeadSourceName(rawName);
  if (!normalized) {
    throw new Error("Please enter a valid lead source name.");
  }

  const { data, error } = await supabase.rpc("resolve_or_create_lead_source", {
    p_company_id: companyId,
    p_source_name: normalized,
  });

  if (error || !data) {
    throw new Error(error?.message ?? "Failed to save custom lead source.");
  }

  return String(data);
}

export async function resolveSourceSelectionToId(
  companyId: string,
  selectedValue: string,
  customSourceName = "",
): Promise<string> {
  if (selectedValue === "__custom__") {
    const trimmed = normalizeLeadSourceName(customSourceName);
    if (!trimmed) {
      throw new Error("Please enter a custom lead source name.");
    }
    return resolveOrCreateWaytoneLeadSource(companyId, trimmed);
  }

  if (selectedValue.startsWith("name:")) {
    return resolveOrCreateWaytoneLeadSource(companyId, selectedValue.slice(5));
  }

  return selectedValue.trim();
}

export async function upsertWaytoneLeadSource(
  companyId: string,
  name: string,
  existingId?: string,
): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const normalized = normalizeLeadSourceName(name);
  if (!normalized) {
    throw new Error("Lead source name cannot be empty.");
  }

  const { data: existingRows, error: lookupErr } = await supabase
    .from("lead_sources")
    .select("id, name")
    .eq("company_id", companyId);
  if (lookupErr) throw new Error(lookupErr.message);

  const duplicate = (existingRows ?? []).find(
    (row) =>
      row.id !== existingId &&
      normalizeLeadSourceName(row.name).toLowerCase() === normalized.toLowerCase(),
  );
  if (duplicate) {
    throw new Error(`Lead source "${duplicate.name}" already exists.`);
  }

  if (existingId) {
    const { error } = await supabase
      .from("lead_sources")
      .update({ name: normalized })
      .eq("id", existingId)
      .eq("company_id", companyId);
    if (error) throw new Error(error.message);
    return;
  }

  const { error } = await supabase.from("lead_sources").insert({
    company_id: companyId,
    name: normalized,
    is_active: true,
  });
  if (error) throw new Error(error.message);
}

export async function toggleWaytoneLeadSource(
  companyId: string,
  sourceId: string,
  isActive: boolean,
): Promise<void> {
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const { error } = await supabase
    .from("lead_sources")
    .update({ is_active: isActive })
    .eq("id", sourceId)
    .eq("company_id", companyId);
  if (error) throw new Error(error.message);
}

export async function executeWaytoneBatchImport(params: {
  companyId: string;
  roleKey: CrmRoleKey;
  fileName: string;
  fileType: "csv" | "xlsx";
  idempotencyKey: string;
  mapping: CrmImportColumnMapping;
  rows: CrmEvaluatedImportRow[];
  sources: readonly CrmLeadSource[];
  employees: readonly CrmEmployeeOption[];
  defaultSourceId?: string;
  defaultCustomSourceName?: string;
  allowedGrabCounsellorIds?: readonly string[];
}): Promise<CrmBatchImportResult> {
  if (!hasCrmPermission(params.roleKey, "import_leads")) {
    throw new Error("Current role does not have permission to execute bulk lead imports.");
  }
  if (!supabase) {
    throw new Error("Supabase client is not configured.");
  }

  const { data: existingJob } = await supabase
    .from("lead_import_jobs")
    .select("id, total_rows, imported_count, skipped_count, failed_count, duplicate_count")
    .eq("company_id", params.companyId)
    .eq("idempotency_key", params.idempotencyKey)
    .maybeSingle();

  if (existingJob?.id) {
    return {
      jobId: existingJob.id,
      duplicateRetryBlocked: true,
      totalRows: existingJob.total_rows,
      importedCount: existingJob.imported_count,
      skippedCount: existingJob.skipped_count,
      failedCount: existingJob.failed_count,
      duplicateCount: existingJob.duplicate_count,
      errorRows: [],
    };
  }

  const { data: userData } = await supabase.auth.getUser();
  const { data: createdJob, error: jobErr } = await supabase
    .from("lead_import_jobs")
    .insert({
      company_id: params.companyId,
      file_name: params.fileName,
      file_type: params.fileType,
      idempotency_key: params.idempotencyKey,
      column_mapping: params.mapping,
      total_rows: params.rows.length,
      status: "Processing",
      created_by: userData.user?.id ?? null,
    })
    .select("id")
    .single();

  if (jobErr || !createdJob?.id) {
    throw new Error(jobErr?.message ?? "Failed to initialize import job record.");
  }

  const sourceLookup = new Map(
    params.sources.map((src) => [normalizeLeadSourceName(src.name).toLowerCase(), src.id]),
  );

  const batchDefaultSourceId = params.defaultSourceId
    ? await resolveSourceSelectionToId(
        params.companyId,
        params.defaultSourceId,
        params.defaultCustomSourceName ?? "",
      )
    : "";

  let importedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;
  let duplicateCount = 0;
  const errorRows: CrmBatchImportResult["errorRows"] = [];
  const auditRowsPayload: Array<Record<string, unknown>> = [];

  for (let start = 0; start < params.rows.length; start += IMPORT_BATCH_SIZE) {
    const batch = params.rows.slice(start, start + IMPORT_BATCH_SIZE);

    for (const row of batch) {
      if (row.bucket === "invalid") {
        failedCount += 1;
        const reason = row.validationErrors.join(" ");
        errorRows.push({ rowNumber: row.rowNumber, reason, raw: row.raw });
        auditRowsPayload.push({
          company_id: params.companyId,
          import_job_id: createdJob.id,
          row_number: row.rowNumber,
          raw_payload: row.raw,
          mapped_payload: row.mapped,
          row_status: "Invalid",
          error_messages: row.validationErrors,
        });
        continue;
      }

      if (row.bucket === "duplicate") {
        duplicateCount += 1;
        if (row.duplicateResolution === "skip") {
          skippedCount += 1;
          auditRowsPayload.push({
            company_id: params.companyId,
            import_job_id: createdJob.id,
            row_number: row.rowNumber,
            raw_payload: row.raw,
            mapped_payload: row.mapped,
            row_status: "Skipped",
            duplicate_lead_ids: row.existingDuplicateMatches.map((m) => m.leadId),
          });
          continue;
        }
      }

      try {
        const rowSourceNormalized = normalizeLeadSourceName(row.mapped.leadSource);
        let resolvedRowSourceId = batchDefaultSourceId || null;

        if (rowSourceNormalized) {
          const cachedId = sourceLookup.get(rowSourceNormalized.toLowerCase());
          if (cachedId) {
            resolvedRowSourceId = cachedId;
          } else {
            const createdId = await resolveOrCreateWaytoneLeadSource(
              params.companyId,
              rowSourceNormalized,
            );
            sourceLookup.set(rowSourceNormalized.toLowerCase(), createdId);
            resolvedRowSourceId = createdId;
          }
        }

        const leadId = await createWaytoneLead(params.companyId, {
          parentName: row.mapped.parentName,
          primaryPhone: row.mapped.primaryPhone,
          whatsappNumber: row.mapped.whatsappNumber,
          email: row.mapped.email,
          address: row.mapped.address,
          place: row.mapped.place,
          studentName: row.mapped.studentName,
          gradeClass: row.mapped.gradeClass,
          age: row.mapped.age,
          gender: row.mapped.gender,
          courseInterested: row.mapped.courseInterested,
          sourceId: resolvedRowSourceId ?? "",
          enquiryDate: row.mapped.enquiryDate || getTodayIstIso(),
          assignedTo: "",
          priority: row.mapped.priority,
          stageId: "",
          nextFollowupDate: "",
          nextFollowupTime: "",
          notes: buildNotesWithGrabAccessMeta(
            row.mapped.notes,
            params.allowedGrabCounsellorIds,
          ),
        });

        importedCount += 1;
        auditRowsPayload.push({
          company_id: params.companyId,
          import_job_id: createdJob.id,
          row_number: row.rowNumber,
          raw_payload: row.raw,
          mapped_payload: row.mapped,
          row_status: "Imported",
          created_lead_id: leadId,
        });
      } catch (err) {
        failedCount += 1;
        const msg = err instanceof Error ? err.message : "Database insertion failed.";
        errorRows.push({ rowNumber: row.rowNumber, reason: msg, raw: row.raw });
        auditRowsPayload.push({
          company_id: params.companyId,
          import_job_id: createdJob.id,
          row_number: row.rowNumber,
          raw_payload: row.raw,
          mapped_payload: row.mapped,
          row_status: "Failed",
          error_messages: [msg],
        });
      }
    }
  }

  if (auditRowsPayload.length > 0) {
    await supabase.from("lead_import_rows").insert(auditRowsPayload);
  }

  await supabase
    .from("lead_import_jobs")
    .update({
      imported_count: importedCount,
      skipped_count: skippedCount,
      failed_count: failedCount,
      duplicate_count: duplicateCount,
      status: "Completed",
      completed_at: new Date().toISOString(),
    })
    .eq("id", createdJob.id)
    .eq("company_id", params.companyId);

  return {
    jobId: createdJob.id,
    duplicateRetryBlocked: false,
    totalRows: params.rows.length,
    importedCount,
    skippedCount,
    failedCount,
    duplicateCount,
    errorRows,
  };
}

export function exportCrmLeadsToCsv(
  roleKey: CrmRoleKey,
  leads: readonly CrmLeadRecord[],
): string {
  if (!hasCrmPermission(roleKey, "export_leads")) {
    throw new Error("Current role does not have permission to export CRM leads.");
  }

  const headers = [
    "Parent Name",
    "Primary Phone",
    "WhatsApp",
    "Email",
    "Place",
    "Student Name",
    "Class / Grade",
    "Course Interested",
    "Lead Source",
    "Stage",
    "Status",
    "Priority",
    "Assigned Employee",
    "Enquiry Date",
    "Next Follow-up",
  ];

  const matrix = leads.map((lead) => [
    lead.parentName,
    lead.primaryPhone,
    lead.whatsappNumber,
    lead.email,
    lead.place,
    lead.studentName,
    lead.gradeClass,
    lead.courseInterested,
    lead.sourceName,
    lead.stageName,
    lead.status,
    lead.priority,
    lead.assignedToName,
    lead.enquiryDate,
    lead.nextFollowupDate,
  ]);

  return buildCsvDocument(headers, matrix);
}
