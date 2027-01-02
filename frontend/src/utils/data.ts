import type {
  CrmAdmissionRecord,
  CrmCurrentStudentRecord,
  CrmDataSourceSummaryRow,
  CrmLeadRecord,
  CrmLeadSource,
  CrmUnifiedStudentEntry,
} from "@/types";
import { formatAdmissionInvoiceNumber, parseAdmissionInvoiceMeta } from "./admission-invoice";
import { toIstDateIso } from "./date";

export interface PaginationSlice<T> {
  items: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  pageSize: number;
}

export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number,
): PaginationSlice<T> {
  const safePageSize = Math.max(1, pageSize);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * safePageSize;

  return {
    items: items.slice(start, start + safePageSize),
    totalItems,
    totalPages,
    currentPage,
    pageSize: safePageSize,
  };
}

export function filterCollection<T>(
  items: readonly T[],
  query: string,
  getSearchableText: (item: T) => string,
  predicate?: (item: T) => boolean,
): T[] {
  const normalizedQuery = query.trim().toLowerCase();

  return items.filter((item) => {
    if (predicate && !predicate(item)) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return getSearchableText(item).toLowerCase().includes(normalizedQuery);
  });
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "0 B";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unitIndex]}`;
}

export function normalizeErrorMessage(
  error: unknown,
  fallback = "An unexpected operation error occurred. Please try again.",
): string {
  if (typeof error === "string" && error.trim()) {
    return error.trim();
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return fallback;
}

export function resolveDefaultDirectContactSourceValue(
  sources: ReadonlyArray<{ id: string; name: string; isActive: boolean }>,
): string {
  const match = sources.find(
    (s) =>
      s.isActive &&
      s.name.trim().replace(/\s+/g, " ").toLowerCase() === "direct contact",
  );
  return match ? match.id : "name:Direct Contact";
}

export type CompactCardStatusTone =
  | "new_enquiry"
  | "contacted"
  | "interested"
  | "demo"
  | "followup"
  | "admission"
  | "lost"
  | "call_not_connected"
  | "busy"
  | "vacation";

export interface CompactCardAppearance {
  readonly tone: CompactCardStatusTone;
  readonly containerClass: string;
  readonly isDarkBg: boolean;
}

export function resolveLeadCanonicalStage(lead: {
  stageName?: string | null;
  status?: string | null;
  latestCallOutcome?: string | null;
}): string {
  const stageLower = (lead.stageName ?? "").trim().toLowerCase();
  const statusLower = (lead.status ?? "").trim().toLowerCase();
  const outcomeLower = (lead.latestCallOutcome ?? "").trim().toLowerCase();

  if (stageLower === "already admission done" || outcomeLower === "already admission done") {
    return "Already Admission Done";
  }

  if (
    statusLower === "converted" ||
    statusLower === "won" ||
    stageLower === "admission" ||
    stageLower === "admission won"
  ) {
    return "Admission";
  }

  if (
    stageLower === "wrong lead" ||
    stageLower === "wrong data" ||
    outcomeLower === "wrong lead" ||
    outcomeLower === "wrong data"
  ) {
    return "Wrong Lead";
  }
  if (stageLower === "not interested" || outcomeLower === "not interested") {
    return "Not Interested";
  }
  if (statusLower === "lost" || stageLower === "lost") {
    return "Lost";
  }

  if (
    stageLower === "call in vacation" ||
    stageLower === "call in vacation / 3 month later" ||
    stageLower === "call in vacation / 3m later" ||
    stageLower === "vacation" ||
    stageLower === "vacation data" ||
    stageLower === "3 month later" ||
    stageLower === "3 months later"
  ) {
    return "Call in Vacation";
  }

  if (stageLower === "switch off" || stageLower === "switched off") {
    return "Switch Off";
  }
  if (stageLower === "busy") {
    return "Busy";
  }
  if (stageLower === "call not responding") {
    return "Call Not Responding";
  }
  if (
    stageLower === "call not attending" ||
    stageLower === "call not connected" ||
    stageLower === "not connected"
  ) {
    return "Call Not Attending";
  }

  if (stageLower === "demo completed") {
    return "Demo Completed";
  }
  if (
    stageLower === "demo booked" ||
    stageLower === "demo scheduled" ||
    stageLower === "to demo"
  ) {
    return "Demo Booked";
  }
  if (stageLower === "interest" || stageLower === "interested") {
    return "Interest";
  }

  if (
    outcomeLower === "call in vacation" ||
    outcomeLower === "call in vacation / 3 month later" ||
    outcomeLower === "call in vacation / 3m later" ||
    outcomeLower === "vacation" ||
    outcomeLower === "vacation data" ||
    outcomeLower === "3 month later" ||
    outcomeLower === "3 months later"
  ) {
    return "Call in Vacation";
  }
  if (outcomeLower === "switch off" || outcomeLower === "switched off") {
    return "Switch Off";
  }
  if (outcomeLower === "busy") {
    return "Busy";
  }
  if (outcomeLower === "call not responding") {
    return "Call Not Responding";
  }
  if (
    outcomeLower === "call not attending" ||
    outcomeLower === "not connected" ||
    outcomeLower === "call not connected"
  ) {
    return "Call Not Attending";
  }

  if (stageLower === "follow-up" || stageLower === "follow up" || stageLower === "followup") {
    return "Follow-up";
  }

  return "New Enquiry";
}

export function resolveCompactCardAppearance(lead: {
  stageName?: string | null;
  status?: string | null;
  latestCallOutcome?: string | null;
}): CompactCardAppearance {
  const stageLower = (lead.stageName ?? "").trim().toLowerCase();
  const statusLower = (lead.status ?? "").trim().toLowerCase();
  const outcomeLower = (lead.latestCallOutcome ?? "").trim().toLowerCase();

  if (stageLower === "already admission done" || outcomeLower === "already admission done") {
    return {
      tone: "vacation",
      containerClass: "border-teal-700 bg-teal-600 hover:bg-teal-700",
      isDarkBg: true,
    };
  }

  if (
    statusLower === "converted" ||
    statusLower === "won" ||
    stageLower === "admission" ||
    stageLower === "admission won"
  ) {
    return {
      tone: "admission",
      containerClass: "border-emerald-700 bg-emerald-600 hover:bg-emerald-700",
      isDarkBg: true,
    };
  }

  if (
    statusLower === "lost" ||
    stageLower === "lost" ||
    stageLower === "wrong lead" ||
    stageLower === "wrong data" ||
    stageLower === "not interested" ||
    outcomeLower === "wrong lead" ||
    outcomeLower === "wrong data" ||
    outcomeLower === "not interested"
  ) {
    return {
      tone: "lost",
      containerClass: "border-red-700 bg-red-600 hover:bg-red-700",
      isDarkBg: true,
    };
  }

  if (
    stageLower === "to demo" ||
    stageLower === "demo booked" ||
    stageLower === "demo scheduled" ||
    stageLower === "demo completed"
  ) {
    return {
      tone: "demo",
      containerClass: "border-yellow-300 bg-yellow-50 hover:bg-yellow-100/70",
      isDarkBg: false,
    };
  }

  if (stageLower === "interest" || stageLower === "interested") {
    return {
      tone: "interested",
      containerClass: "border-emerald-300 bg-emerald-50 hover:bg-emerald-100/70",
      isDarkBg: false,
    };
  }

  if (
    stageLower === "call in vacation" ||
    stageLower === "call in vacation / 3 month later" ||
    stageLower === "call in vacation / 3m later" ||
    stageLower === "vacation" ||
    stageLower === "vacation data" ||
    stageLower === "3 month later" ||
    stageLower === "3 months later" ||
    outcomeLower === "call in vacation" ||
    outcomeLower === "call in vacation / 3 month later" ||
    outcomeLower === "call in vacation / 3m later" ||
    outcomeLower === "vacation" ||
    outcomeLower === "vacation data" ||
    outcomeLower === "3 month later" ||
    outcomeLower === "3 months later"
  ) {
    return {
      tone: "vacation",
      containerClass: "border-violet-300 bg-violet-50 hover:bg-violet-100/70",
      isDarkBg: false,
    };
  }

  if (
    stageLower === "busy" ||
    stageLower === "switch off" ||
    stageLower === "switched off" ||
    stageLower === "call not responding" ||
    stageLower === "call not attending" ||
    stageLower === "call not connected" ||
    stageLower === "not connected" ||
    outcomeLower === "busy" ||
    outcomeLower === "switch off" ||
    outcomeLower === "switched off" ||
    outcomeLower === "call not responding" ||
    outcomeLower === "call not attending" ||
    outcomeLower === "not connected" ||
    outcomeLower === "call not connected"
  ) {
    return {
      tone: stageLower === "busy" || outcomeLower === "busy" ? "busy" : "call_not_connected",
      containerClass: "border-zinc-400 bg-zinc-200 hover:bg-zinc-300/80",
      isDarkBg: false,
    };
  }

  if (stageLower === "follow-up" || stageLower === "follow up" || stageLower === "followup") {
    return {
      tone: "followup",
      containerClass: "border-blue-200 bg-blue-50 hover:bg-blue-100/70",
      isDarkBg: false,
    };
  }

  return {
    tone: "new_enquiry",
    containerClass: "border-border bg-white hover:bg-slate-50",
    isDarkBg: false,
  };
}

export interface SourcePieSlice {
  readonly key: "not_started" | "processing" | "stuck" | "vacation" | "dead" | "admission";
  readonly label: string;
  readonly count: number;
  readonly percentage: number;
  readonly color: string;
}

export interface SourcePieBreakdownResult {
  readonly totalMatchingLeads: number;
  readonly assignedLeads: number;
  readonly unassignedLeads: number;
  readonly assignedPercentage: number;
  readonly unassignedPercentage: number;
  readonly callsConnected: number;
  readonly callsConnectedPercentage: number;
  readonly processingStageCount: number;
  readonly demoConverted: number;
  readonly demoConvertedPercentage: number;
  readonly deadStageCount: number;
  readonly admissionWonCount: number;
  readonly categorizedTotal: number;
  readonly slices: readonly SourcePieSlice[];
}

export interface AvailableLeadSourceOption {
  readonly name: string;
  readonly count: number;
}

export function extractAvailableLeadSources(
  leads: ReadonlyArray<{ sourceName?: string | null }>,
): AvailableLeadSourceOption[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const lead of leads) {
    const trimmed = (lead.sourceName ?? "").trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    const cur = counts.get(key);
    if (cur) {
      cur.count += 1;
    } else {
      counts.set(key, { name: trimmed, count: 1 });
    }
  }
  return Array.from(counts.values()).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name),
  );
}

const SOURCE_NON_CONNECTED_OUTCOMES = new Set([
  "",
  "busy",
  "switch off",
  "switched off",
  "call not responding",
  "call not attending",
  "call not connected",
  "not connected",
  "no answer",
  "unreachable",
  "failed",
  "not_connected",
]);

export function computeSourcePieBreakdown(
  leads: ReadonlyArray<{
    id?: string;
    sourceName?: string | null;
    assignedTo?: string | null;
    stageName?: string | null;
    status?: string | null;
    latestCallOutcome?: string | null;
    lossReasonName?: string | null;
  }>,
  selectedSource: string,
  callLogs: ReadonlyArray<{ leadId: string; outcome?: string | null }> = [],
  demos: ReadonlyArray<{ leadId: string; status?: string | null }> = [],
): SourcePieBreakdownResult {
  const normalizedTarget = selectedSource.trim().toLowerCase();
  const matchingLeads =
    !normalizedTarget || normalizedTarget === "all"
      ? leads
      : leads.filter(
          (l) => (l.sourceName ?? "").trim().toLowerCase() === normalizedTarget,
        );

  const stuckSet = new Set<string>(WAYTONE_STUCK_STAGES);
  const connectedCallLeadIds = new Set<string>();
  for (const c of callLogs) {
    const outLower = (c.outcome ?? "").trim().toLowerCase();
    if (!SOURCE_NON_CONNECTED_OUTCOMES.has(outLower)) {
      connectedCallLeadIds.add(c.leadId);
    }
  }
  const activeDemoLeadIds = new Set<string>();
  for (const d of demos) {
    if ((d.status ?? "").trim().toLowerCase() !== "cancelled") {
      activeDemoLeadIds.add(d.leadId);
    }
  }

  let notStarted = 0;
  let processing = 0;
  let stuck = 0;
  let vacation = 0;
  let dead = 0;
  let admission = 0;
  let assignedLeads = 0;
  let unassignedLeads = 0;
  let callsConnected = 0;
  let demoConverted = 0;

  for (const lead of matchingLeads) {
    if (lead.assignedTo && lead.assignedTo.trim()) {
      assignedLeads += 1;
    } else {
      unassignedLeads += 1;
    }

    const canonical = resolveLeadCanonicalStage(lead);
    const hasConnectedCallLog = Boolean(lead.id && connectedCallLeadIds.has(lead.id));
    if (hasConnectedCallLog || (canonical !== "New Enquiry" && !stuckSet.has(canonical))) {
      callsConnected += 1;
    }

    if (
      canonical === "Demo Booked" ||
      canonical === "Demo Completed" ||
      Boolean(lead.id && activeDemoLeadIds.has(lead.id))
    ) {
      demoConverted += 1;
    }

    const grp = resolveLeadStageGroup(lead);
    if (grp === "Won Stage") {
      admission += 1;
    } else if (grp === "Dead End Stage") {
      dead += 1;
    } else if (grp === "Stuck Stage") {
      stuck += 1;
    } else if (grp === "Vacation Data") {
      vacation += 1;
    } else if (grp === "Processing Stage") {
      processing += 1;
    } else {
      notStarted += 1;
    }
  }

  const categorizedTotal = notStarted + processing + stuck + vacation + dead + admission;
  const pct = (count: number) =>
    categorizedTotal > 0 ? Math.round((count / categorizedTotal) * 100) : 0;
  const totalCount = matchingLeads.length;
  const assignPct = (count: number) =>
    totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;

  return {
    totalMatchingLeads: totalCount,
    assignedLeads,
    unassignedLeads,
    assignedPercentage: assignPct(assignedLeads),
    unassignedPercentage: assignPct(unassignedLeads),
    callsConnected,
    callsConnectedPercentage: assignPct(callsConnected),
    processingStageCount: processing,
    demoConverted,
    demoConvertedPercentage: assignPct(demoConverted),
    deadStageCount: dead,
    admissionWonCount: admission,
    categorizedTotal,
    slices: [
      {
        key: "not_started",
        label: "Not Started Stage",
        count: notStarted,
        percentage: pct(notStarted),
        color: "#94A3B8",
      },
      {
        key: "processing",
        label: "Processing Stage",
        count: processing,
        percentage: pct(processing),
        color: "#2563EB",
      },
      {
        key: "stuck",
        label: "Stuck Stage",
        count: stuck,
        percentage: pct(stuck),
        color: "#0F172A",
      },
      ...(vacation > 0
        ? [
            {
              key: "vacation" as const,
              label: "Vacation Data",
              count: vacation,
              percentage: pct(vacation),
              color: "#7C3AED",
            },
          ]
        : []),
      {
        key: "dead",
        label: "Dead Stage",
        count: dead,
        percentage: pct(dead),
        color: "#DC2626",
      },
      {
        key: "admission",
        label: "Admission (Won)",
        count: admission,
        percentage: pct(admission),
        color: "#16A34A",
      },
    ],
  };
}

export interface CounsellorAdmissionLeaderRow {
  readonly rank: number;
  readonly userId: string;
  readonly fullName: string;
  readonly admissionsCount: number;
  readonly points: number;
}

export function computeCounsellorAdmissionLeaderboard(
  staffDirectory: ReadonlyArray<{
    userId: string;
    fullName: string;
    role: string;
    accountStatus?: string;
  }>,
  leads: ReadonlyArray<{
    id: string;
    assignedTo?: string | null;
    status?: string | null;
    stageName?: string | null;
  }>,
  admissions: ReadonlyArray<{
    leadId: string;
    counsellorId?: string | null;
  }>,
): CounsellorAdmissionLeaderRow[] {
  const counsellors = staffDirectory.filter(
    (s) => s.role === "academic_counsellor" && s.accountStatus !== "inactive",
  );

  const admissionLeadsByUser = new Map<string, Set<string>>();
  for (const c of counsellors) {
    admissionLeadsByUser.set(c.userId, new Set<string>());
  }

  for (const adm of admissions) {
    if (adm.counsellorId && admissionLeadsByUser.has(adm.counsellorId)) {
      admissionLeadsByUser.get(adm.counsellorId)!.add(adm.leadId);
    }
  }

  for (const lead of leads) {
    const stageLower = (lead.stageName ?? "").trim().toLowerCase();
    const statusLower = (lead.status ?? "").trim().toLowerCase();
    const isConverted =
      statusLower === "converted" ||
      statusLower === "won" ||
      stageLower === "admission" ||
      stageLower === "admission won";
    if (isConverted && lead.assignedTo && admissionLeadsByUser.has(lead.assignedTo)) {
      admissionLeadsByUser.get(lead.assignedTo)!.add(lead.id);
    }
  }

  const rows = counsellors
    .map((c) => {
      const admissionsCount = admissionLeadsByUser.get(c.userId)?.size ?? 0;
      return {
        userId: c.userId,
        fullName: c.fullName,
        admissionsCount,
        points: admissionsCount * 10,
      };
    })
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      return a.fullName.localeCompare(b.fullName);
    });

  return rows.map((row, index) => ({
    rank: index + 1,
    ...row,
  }));
}

export type DemoStudentOutcomeBucket = "confirmed" | "pending" | "not_taken";

export interface DemoStudentOutcomeSummaryItem<TDemo> {
  readonly demo: TDemo;
  readonly outcomeBucket: DemoStudentOutcomeBucket;
  readonly outcomeLabel: string;
  readonly whatHappened: string;
}

export interface DemoStudentOutcomesSummary<TDemo> {
  readonly counts: {
    readonly total: number;
    readonly admissionTaken: number;
    readonly pendingAdmission: number;
    readonly notTakenAdmission: number;
  };
  readonly items: readonly DemoStudentOutcomeSummaryItem<TDemo>[];
}

export function summarizeDemoStudentOutcomes<
  TDemo extends {
    demoId: string;
    status: string;
    admissionStatus: string;
    notes?: string;
    hasReport?: boolean;
  },
>(
  demos: readonly TDemo[],
  reportByDemoId: ReadonlyMap<
    string,
    {
      admissionRecommendation?: string;
      parentFeedback?: string;
      mentorRemarks?: string;
    }
  >,
): DemoStudentOutcomesSummary<TDemo> {
  let admissionTaken = 0;
  let pendingAdmission = 0;
  let notTakenAdmission = 0;

  const items: DemoStudentOutcomeSummaryItem<TDemo>[] = demos.map((demo) => {
    const statusLower = demo.status.trim().toLowerCase();
    const admLower = demo.admissionStatus.trim().toLowerCase();
    const report = reportByDemoId.get(demo.demoId);
    const reportNote = [
      report?.admissionRecommendation?.trim(),
      report?.parentFeedback?.trim(),
      report?.mentorRemarks?.trim(),
      demo.notes?.trim(),
    ]
      .filter((v): v is string => Boolean(v))
      .join(" · ");

    if (admLower === "confirmed") {
      admissionTaken += 1;
      return {
        demo,
        outcomeBucket: "confirmed",
        outcomeLabel: "Admission Taken",
        whatHappened: reportNote || "Student completed demo and confirmed admission.",
      };
    }

    if (
      admLower === "lost" ||
      statusLower === "cancelled" ||
      statusLower === "student absent" ||
      statusLower === "no show"
    ) {
      notTakenAdmission += 1;
      const fallbackReason =
        statusLower === "student absent" || statusLower === "no show"
          ? "Student did not attend the scheduled demo."
          : statusLower === "cancelled"
            ? "Demo session was cancelled."
            : "Student did not take admission after demo (Marked Lost).";
      return {
        demo,
        outcomeBucket: "not_taken",
        outcomeLabel: "Not Taken Admission",
        whatHappened: reportNote || fallbackReason,
      };
    }

    pendingAdmission += 1;
    const fallbackPending =
      statusLower === "completed" || statusLower === "attended"
        ? demo.hasReport
          ? "Demo completed & report submitted — awaiting admission confirmation."
          : "Demo completed — demo report or admission decision pending."
        : statusLower === "rescheduled"
          ? "Demo rescheduled — awaiting session."
          : statusLower === "not started"
            ? "Demo not started yet — awaiting session start."
            : statusLower === "in progress"
              ? "Demo session currently in progress."
              : "Demo scheduled — awaiting demo completion.";

    return {
      demo,
      outcomeBucket: "pending",
      outcomeLabel: "Pending Admission",
      whatHappened: reportNote || fallbackPending,
    };
  });

  return {
    counts: {
      total: demos.length,
      admissionTaken,
      pendingAdmission,
      notTakenAdmission,
    },
    items,
  };
}

export const WAYTONE_THREE_STAGE_GROUPS = [
  "Not Started Stage",
  "Processing Stage",
  "Stuck Stage",
] as const;

export type WaytoneStageGroupName =
  | "Not Started Stage"
  | "Processing Stage"
  | "Stuck Stage"
  | "Vacation Data"
  | "Won Stage"
  | "Dead End Stage";

export function resolveLeadStageGroup(lead: {
  status?: string | null;
  stageName?: string | null;
  latestCallOutcome?: string | null;
}): WaytoneStageGroupName {
  const canonical = resolveLeadCanonicalStage(lead).toLowerCase();
  if (canonical === "admission") return "Won Stage";
  if (
    canonical === "wrong lead" ||
    canonical === "not interested" ||
    canonical === "lost" ||
    canonical === "already admission done"
  ) {
    return "Dead End Stage";
  }
  if (canonical === "call in vacation") {
    return "Vacation Data";
  }
  if (
    canonical === "switch off" ||
    canonical === "busy" ||
    canonical === "call not responding" ||
    canonical === "call not attending"
  ) {
    return "Stuck Stage";
  }
  if (
    canonical === "follow-up" ||
    canonical === "demo booked" ||
    canonical === "demo completed" ||
    canonical === "interest"
  ) {
    return "Processing Stage";
  }
  return "Not Started Stage";
}

export function matchesLeadStatusFilter(
  lead: {
    status?: string | null;
    stageName?: string | null;
    latestCallOutcome?: string | null;
  },
  selectedStatuses: readonly string[],
): boolean {
  if (selectedStatuses.length === 0) return true;

  const canonicalLower = resolveLeadCanonicalStage(lead).toLowerCase();
  const groupLower = resolveLeadStageGroup(lead).toLowerCase();

  return selectedStatuses.some((target) => {
    const t = target.trim().toLowerCase();
    if (!t || t === "all") return true;

    if (t === "not started stage" || t === "not started") {
      return groupLower === "not started stage";
    }
    if (t === "processing stage" || t === "processing") {
      return groupLower === "processing stage";
    }
    if (t === "stuck stage" || t === "stuck") {
      return groupLower === "stuck stage";
    }
    if (t === "vacation data" || t === "vacation stage" || t === "vacation") {
      return groupLower === "vacation data";
    }
    if (
      t === "call in vacation" ||
      t === "call in vacation / 3 month later" ||
      t === "call in vacation / 3m later" ||
      t === "3 month later" ||
      t === "3 months later"
    ) {
      return canonicalLower === "call in vacation";
    }
    if (t === "won stage" || t === "won") {
      return groupLower === "won stage";
    }
    if (t === "dead end stage" || t === "dead end") {
      return groupLower === "dead end stage";
    }

    if (t === "admission won" || t === "admission") {
      return canonicalLower === "admission";
    }
    if (t === "demo scheduled" || t === "demo booked" || t === "to demo") {
      return canonicalLower === "demo booked";
    }
    if (t === "interest" || t === "interested") {
      return canonicalLower === "interest";
    }
    if (t === "follow-up" || t === "follow up" || t === "followup") {
      return canonicalLower === "follow-up";
    }
    if (
      t === "call not attending" ||
      t === "call not connected" ||
      t === "not connected"
    ) {
      return canonicalLower === "call not attending";
    }
    if (t === "switch off" || t === "switched off") {
      return canonicalLower === "switch off";
    }
    if (t === "wrong lead" || t === "wrong data") {
      return canonicalLower === "wrong lead";
    }
    return canonicalLower === t;
  });
}

export const WAYTONE_NOT_STARTED_STAGES = ["New Enquiry"] as const;
export const WAYTONE_PROCESSING_STAGES = [
  "Follow-up",
  "Demo Booked",
  "Demo Completed",
  "Interest",
] as const;
export const WAYTONE_STUCK_STAGES = [
  "Switch Off",
  "Busy",
  "Call Not Responding",
  "Call Not Attending",
] as const;
export const WAYTONE_VACATION_STAGES = ["Call in Vacation"] as const;
export const WAYTONE_WON_STAGES = ["Admission"] as const;
export const WAYTONE_DEAD_END_STAGES = [
  "Wrong Lead",
  "Not Interested",
  "Lost",
] as const;

export const WAYTONE_PIPELINE_STAGE_GROUPS = [
  { key: "not_started", label: "Not Started", stages: WAYTONE_NOT_STARTED_STAGES },
  { key: "processing", label: "Processing", stages: WAYTONE_PROCESSING_STAGES },
  { key: "stuck", label: "Stuck", stages: WAYTONE_STUCK_STAGES },
  { key: "vacation", label: "Vacation Data", stages: WAYTONE_VACATION_STAGES },
  { key: "won", label: "Won", stages: WAYTONE_WON_STAGES },
  { key: "dead_end", label: "Dead End", stages: WAYTONE_DEAD_END_STAGES },
] as const;

export function formatLeadStatusOptionLabel(stageName: string): string {
  const lower = stageName.trim().toLowerCase();
  if (lower === "call in vacation") {
    return "Call in Vacation / 3 Month Later";
  }
  return stageName;
}

export function isLeadInVacationStage(lead: {
  status?: string | null;
  stageName?: string | null;
  latestCallOutcome?: string | null;
}): boolean {
  return resolveLeadCanonicalStage(lead) === "Call in Vacation";
}

export const WAYTONE_CALL_OUTCOME_STATUSES = [
  "Switch Off",
  "Busy",
  "Call Not Responding",
  "Call Not Attending",
  "Wrong Lead",
  "Not Interested",
  "Already Admission Done",
] as const;

export const WAYTONE_LOST_REASON_PRESETS = [
  "Fee Issue",
  "Joined Another Institute",
  "Timing / Batch Issue",
  "Course Not Suitable",
  "Budget Constraint",
  "Parent Not Agreeing",
  "Not Interested",
  "Wrong Lead / Wrong Number",
  "Switch Off / Unreachable",
  "Call Not Attending",
] as const;

export const OTHER_LOSS_REASON_VALUE = "__other__";

export interface CommonReasonOptionItem {
  readonly key: string;
  readonly name: string;
  readonly dbId: string | null;
}

export function buildCommonReasonOptions(
  lossReasons: ReadonlyArray<{ id: string; name: string }>,
): CommonReasonOptionItem[] {
  const map = new Map<string, CommonReasonOptionItem>();
  for (const r of lossReasons) {
    const clean = r.name.trim();
    if (!clean || clean.toLowerCase() === "other") continue;
    map.set(clean.toLowerCase(), {
      key: clean,
      name: clean,
      dbId: r.id,
    });
  }
  for (const preset of WAYTONE_LOST_REASON_PRESETS) {
    const clean = preset.trim();
    if (!clean || clean.toLowerCase() === "other") continue;
    if (!map.has(clean.toLowerCase())) {
      map.set(clean.toLowerCase(), {
        key: clean,
        name: clean,
        dbId: null,
      });
    }
  }
  return Array.from(map.values());
}

const PROCESSING_STAGE_SET = new Set([
  "follow-up",
  "follow up",
  "followup",
  "demo booked",
  "demo scheduled",
  "to demo",
  "demo completed",
  "interest",
  "interested",
]);

export function hasLeadEnteredProcessingStage(
  lead: {
    stageName?: string | null;
    status?: string | null;
    enteredProcessing?: boolean;
  },
  stageHistory?: ReadonlyArray<{ fromStageName?: string | null; toStageName?: string | null }>,
): boolean {
  if (lead.enteredProcessing) {
    return true;
  }
  const stageLower = (lead.stageName ?? "").trim().toLowerCase();
  if (stageLower === "lost" || PROCESSING_STAGE_SET.has(stageLower)) {
    return true;
  }
  if (stageHistory && stageHistory.length > 0) {
    return stageHistory.some(
      (h) =>
        PROCESSING_STAGE_SET.has((h.toStageName ?? "").trim().toLowerCase()) ||
        PROCESSING_STAGE_SET.has((h.fromStageName ?? "").trim().toLowerCase()),
    );
  }
  return false;
}

export function shouldHideNotInterestedOption(
  lead: {
    stageName?: string | null;
    status?: string | null;
    enteredProcessing?: boolean;
  },
  stageHistory?: ReadonlyArray<{ fromStageName?: string | null; toStageName?: string | null }>,
): boolean {
  return hasLeadEnteredProcessingStage(lead, stageHistory);
}

export function isLeadEligibleForLostStage(
  lead: {
    stageName?: string | null;
    status?: string | null;
    enteredProcessing?: boolean;
  },
  stageHistory?: ReadonlyArray<{ fromStageName?: string | null; toStageName?: string | null }>,
): boolean {
  if (hasLeadEnteredProcessingStage(lead, stageHistory)) {
    return true;
  }
  const stageLower = (lead.stageName ?? "").trim().toLowerCase();
  const statusLower = (lead.status ?? "").trim().toLowerCase();
  return (
    statusLower === "lost" &&
    stageLower !== "not interested" &&
    stageLower !== "wrong lead" &&
    stageLower !== "wrong data"
  );
}

export function isLeadLostOrNotInterested(lead: {
  status?: string | null;
  stageName?: string | null;
  latestCallOutcome?: string | null;
}): boolean {
  const statusLower = (lead.status ?? "").trim().toLowerCase();
  const stageLower = (lead.stageName ?? "").trim().toLowerCase();
  const outcomeLower = (lead.latestCallOutcome ?? "").trim().toLowerCase();
  return (
    statusLower === "lost" ||
    stageLower === "lost" ||
    stageLower === "not interested" ||
    stageLower === "wrong lead" ||
    stageLower === "wrong data" ||
    stageLower === "already admission done" ||
    outcomeLower === "not interested" ||
    outcomeLower === "wrong lead" ||
    outcomeLower === "wrong data" ||
    outcomeLower === "already admission done"
  );
}

export function isLeadClosedForCalling(lead: {
  status?: string | null;
  stageName?: string | null;
  latestCallOutcome?: string | null;
}): boolean {
  const statusLower = (lead.status ?? "").trim().toLowerCase();
  const stageLower = (lead.stageName ?? "").trim().toLowerCase();
  return (
    isLeadLostOrNotInterested(lead) ||
    isLeadInVacationStage(lead) ||
    statusLower === "converted" ||
    statusLower === "won" ||
    statusLower === "archived" ||
    stageLower === "admission" ||
    stageLower === "admission won"
  );
}

export interface CounsellorTodayReportSummary {
  readonly dateLabel: string;
  readonly counsellorName: string;
  readonly todayAssignedData: number;
  readonly attemptedCallsToday?: number;
  readonly connectedLeadsToday: number;
  readonly pendingCallsTodayAssigned: number;
  readonly processingStageCount: number;
  readonly stuckStageCount: number;
  readonly demoConvertedToday: number;
  readonly admissionsThisMonth: number;
}

export function buildCounsellorTodayReportText(
  summary: CounsellorTodayReportSummary,
): string {
  return [
    `Date :- ${summary.dateLabel}`,
    `Name :- ${summary.counsellorName}`,
    "",
    `Today assigned data :- ${summary.todayAssignedData}`,
    `Attempted calls today :- ${summary.attemptedCallsToday ?? 0}`,
    `Connected leads today :- ${summary.connectedLeadsToday}`,
    `Pending Calls :- ${summary.pendingCallsTodayAssigned}`,
    `Followup data (Processing stage data) :- ${summary.processingStageCount}`,
    `Stuck stage data :- ${summary.stuckStageCount}`,
    `Demo Converted :- ${summary.demoConvertedToday}`,
    `Total admission in this month :- ${summary.admissionsThisMonth}`,
  ].join("\n");
}

export interface CounsellorDailyStats {
  readonly todayAssignedData: number;
  readonly attemptedCallsToday: number;
  readonly connectedLeadsToday: number;
  readonly pendingCallsTodayAssigned: number;
  readonly processingStageCount: number;
  readonly stuckStageCount: number;
  readonly demoConvertedToday: number;
  readonly admissionsThisMonth: number;
}

export function computeCounsellorDailyStats(params: {
  todayIso: string;
  monthStartIso?: string;
  leads: ReadonlyArray<{
    id: string;
    status?: string | null;
    stageName?: string | null;
    latestCallOutcome?: string | null;
    lastContactedAt?: string | null;
    createdAt?: string | null;
    updatedAt?: string | null;
  }>;
  assignments?: ReadonlyArray<{
    leadId: string;
    assignedAt: string;
  }>;
  callLogs: ReadonlyArray<{
    leadId: string;
    interactionDate: string;
  }>;
  demos: ReadonlyArray<{
    leadId: string;
    assignedDate: string;
  }>;
  admissions: ReadonlyArray<{
    leadId: string;
    paymentDate?: string | null;
    confirmedAt?: string | null;
  }>;
}): CounsellorDailyStats {
  const {
    todayIso,
    monthStartIso = `${todayIso.slice(0, 7)}-01`,
    leads,
    assignments = [],
    callLogs,
    demos,
    admissions,
  } = params;

  const assignedLeadIdSet = new Set(leads.map((l) => l.id));
  const todayAssignedLeadIds = new Set<string>();
  for (const a of assignments) {
    if (assignedLeadIdSet.has(a.leadId) && toIstDateIso(a.assignedAt) === todayIso) {
      todayAssignedLeadIds.add(a.leadId);
    }
  }
  for (const l of leads) {
    if (l.createdAt && toIstDateIso(l.createdAt) === todayIso) {
      todayAssignedLeadIds.add(l.id);
    }
  }

  const calledTodayLeadIds = new Set<string>();
  const calledEverLeadIds = new Set<string>();
  for (const c of callLogs) {
    calledEverLeadIds.add(c.leadId);
    if (toIstDateIso(c.interactionDate) === todayIso) {
      calledTodayLeadIds.add(c.leadId);
    }
  }
  for (const l of leads) {
    if (l.lastContactedAt) {
      calledEverLeadIds.add(l.id);
      if (toIstDateIso(l.lastContactedAt) === todayIso) {
        calledTodayLeadIds.add(l.id);
      }
    }
  }

  const processingSet = new Set<string>(WAYTONE_PROCESSING_STAGES);
  const stuckSet = new Set<string>(WAYTONE_STUCK_STAGES);
  let processingStageCount = 0;
  let stuckStageCount = 0;
  let pendingCallsTodayAssigned = 0;
  let attemptedCallsToday = 0;
  let connectedLeadsToday = 0;

  const demoTodayLeadIds = new Set<string>();
  for (const d of demos) {
    if (toIstDateIso(d.assignedDate) === todayIso) {
      demoTodayLeadIds.add(d.leadId);
    }
  }

  const admissionMonthLeadIds = new Set<string>();
  for (const a of admissions) {
    const d = toIstDateIso(a.paymentDate || a.confirmedAt);
    if (d && d >= monthStartIso && d <= todayIso) {
      admissionMonthLeadIds.add(a.leadId);
    }
  }

  for (const l of leads) {
    const canonical = resolveLeadCanonicalStage(l);
    if (processingSet.has(canonical)) {
      processingStageCount += 1;
    }
    if (stuckSet.has(canonical)) {
      stuckStageCount += 1;
    }
    if (
      (canonical === "Demo Booked" || canonical === "Demo Completed") &&
      toIstDateIso(l.updatedAt) === todayIso
    ) {
      demoTodayLeadIds.add(l.id);
    }
    if (canonical === "Admission") {
      const admDate = toIstDateIso(l.updatedAt);
      if (admDate && admDate >= monthStartIso && admDate <= todayIso) {
        admissionMonthLeadIds.add(l.id);
      }
    }

    if (calledTodayLeadIds.has(l.id)) {
      attemptedCallsToday += 1;
    }

    // Connected Leads Today = leads worked today MINUS pending (New Enquiry) MINUS Stuck (Switch Off, Busy, Call Not Responding, Call Not Attending)
    if (calledTodayLeadIds.has(l.id) && canonical !== "New Enquiry" && !stuckSet.has(canonical)) {
      connectedLeadsToday += 1;
    }

    // Pending calls in assigned leads = Assigned Data - Connected - Processing - Admission - Stuck - Dead/Vacation (currently not tried to contact yet)
    const isUntouchedPending =
      !isLeadClosedForCalling(l) &&
      !processingSet.has(canonical) &&
      !stuckSet.has(canonical) &&
      canonical === "New Enquiry" &&
      !calledEverLeadIds.has(l.id);
    if (isUntouchedPending) {
      pendingCallsTodayAssigned += 1;
    }
  }

  return {
    todayAssignedData: todayAssignedLeadIds.size,
    attemptedCallsToday,
    connectedLeadsToday,
    pendingCallsTodayAssigned,
    processingStageCount,
    stuckStageCount,
    demoConvertedToday: demoTodayLeadIds.size,
    admissionsThisMonth: admissionMonthLeadIds.size,
  };
}

export type CounsellorOverviewPeriodKey = "today" | "week" | "month" | "year";

export type CounsellorOverviewMetricKey =
  | "assigned"
  | "attempted"
  | "connected"
  | "pending_calls"
  | "processing"
  | "stuck"
  | "admission";

export interface CounsellorOverviewMetricBucket<TLead = unknown> {
  readonly key: CounsellorOverviewMetricKey;
  readonly label: string;
  readonly value: number;
  readonly leads: readonly TLead[];
}

export interface CounsellorOverviewLeadInput {
  readonly id: string;
  readonly stageName?: string | null;
  readonly status?: string | null;
  readonly latestCallOutcome?: string | null;
  readonly createdAt: string;
  readonly updatedAt?: string | null;
  readonly lastContactedAt?: string | null;
}

export function resolveCounsellorOverviewDateBounds(
  period: CounsellorOverviewPeriodKey,
  todayIso: string,
  weekStartIso: string,
  monthStartIso: string,
): { startIso: string; endIso: string; admStartIso: string } {
  if (period === "week") {
    return { startIso: weekStartIso, endIso: todayIso, admStartIso: weekStartIso };
  }
  if (period === "month") {
    return { startIso: monthStartIso, endIso: todayIso, admStartIso: monthStartIso };
  }
  if (period === "year") {
    const yearStart = `${todayIso.slice(0, 4)}-01-01`;
    return { startIso: yearStart, endIso: todayIso, admStartIso: yearStart };
  }
  return { startIso: todayIso, endIso: todayIso, admStartIso: monthStartIso };
}

export function computeCounsellorOverviewMetricBuckets<TLead extends CounsellorOverviewLeadInput>(params: {
  period: CounsellorOverviewPeriodKey;
  todayIso: string;
  weekStartIso: string;
  monthStartIso: string;
  leads: readonly TLead[];
  assignments: ReadonlyArray<{ leadId: string; assignedAt: string }>;
  callLogs: ReadonlyArray<{ leadId: string; interactionDate: string }>;
  demos?: ReadonlyArray<{ leadId: string; assignedDate: string; scheduledDate?: string | null }>;
  admissions: ReadonlyArray<{ leadId: string; paymentDate?: string | null; confirmedAt?: string | null }>;
}): CounsellorOverviewMetricBucket<TLead>[] {
  const { period, todayIso, weekStartIso, monthStartIso, leads, assignments, callLogs, admissions } = params;
  const { startIso, endIso, admStartIso } = resolveCounsellorOverviewDateBounds(
    period,
    todayIso,
    weekStartIso,
    monthStartIso,
  );
  const inRange = (d: string) => Boolean(d) && d >= startIso && d <= endIso;
  const inAdmRange = (d: string) => Boolean(d) && d >= admStartIso && d <= endIso;

  const myLeadIdSet = new Set(leads.map((l) => l.id));

  const assignedLeadIds = new Set<string>();
  for (const a of assignments) {
    if (myLeadIdSet.has(a.leadId) && inRange(toIstDateIso(a.assignedAt))) {
      assignedLeadIds.add(a.leadId);
    }
  }
  for (const l of leads) {
    if (inRange(toIstDateIso(l.createdAt))) {
      assignedLeadIds.add(l.id);
    }
  }

  const calledInRangeLeadIds = new Set<string>();
  const calledEverLeadIds = new Set<string>();
  for (const c of callLogs) {
    calledEverLeadIds.add(c.leadId);
    const day = toIstDateIso(c.interactionDate);
    if (inRange(day)) calledInRangeLeadIds.add(c.leadId);
  }
  for (const l of leads) {
    if (!l.lastContactedAt) continue;
    calledEverLeadIds.add(l.id);
    const day = toIstDateIso(l.lastContactedAt);
    if (inRange(day)) calledInRangeLeadIds.add(l.id);
  }

  const admInRangeLeadIds = new Set<string>();
  for (const a of admissions) {
    const day = toIstDateIso(a.paymentDate || a.confirmedAt);
    if (inAdmRange(day)) {
      admInRangeLeadIds.add(a.leadId);
    }
  }

  const processingSet = new Set<string>(WAYTONE_PROCESSING_STAGES);
  const stuckSet = new Set<string>(WAYTONE_STUCK_STAGES);

  const assignedLeads: TLead[] = [];
  const attemptedLeads: TLead[] = [];
  const connectedLeads: TLead[] = [];
  const pendingCallLeads: TLead[] = [];
  const processingLeads: TLead[] = [];
  const stuckLeads: TLead[] = [];
  const admissionLeads: TLead[] = [];

  for (const l of leads) {
    const canonical = resolveLeadCanonicalStage(l);

    if (assignedLeadIds.has(l.id)) {
      assignedLeads.push(l);
    }
    if (calledInRangeLeadIds.has(l.id)) {
      attemptedLeads.push(l);
    }
    if (calledInRangeLeadIds.has(l.id) && canonical !== "New Enquiry" && !stuckSet.has(canonical)) {
      connectedLeads.push(l);
    }

    // Pending Calls = Assigned leads currently NOT yet tried to contact (excludes Connected, Processing, Admission, Stuck, Dead, Vacation)
    const isUntouchedPending =
      !isLeadClosedForCalling(l) &&
      !processingSet.has(canonical) &&
      !stuckSet.has(canonical) &&
      canonical === "New Enquiry" &&
      !calledEverLeadIds.has(l.id);
    if (isUntouchedPending) {
      pendingCallLeads.push(l);
    }

    if (processingSet.has(canonical)) {
      processingLeads.push(l);
    }
    if (stuckSet.has(canonical)) {
      stuckLeads.push(l);
    }

    const isAdmStageRange =
      canonical === "Admission" && inAdmRange(toIstDateIso(l.updatedAt));
    if (
      canonical !== "Already Admission Done" &&
      (admInRangeLeadIds.has(l.id) || isAdmStageRange)
    ) {
      admissionLeads.push(l);
    }
  }

  const periodSuffix =
    period === "today"
      ? "Today"
      : period === "week"
        ? "(Week)"
        : period === "month"
          ? "(Month)"
          : "(Year)";

  return [
    {
      key: "assigned",
      label: period === "today" ? "Today Assigned Data" : `Assigned Data ${periodSuffix}`,
      value: assignedLeads.length,
      leads: assignedLeads,
    },
    {
      key: "attempted",
      label: period === "today" ? "Attempted Calls Today" : `Attempted Calls ${periodSuffix}`,
      value: attemptedLeads.length,
      leads: attemptedLeads,
    },
    {
      key: "connected",
      label: period === "today" ? "Connected Leads Today" : `Connected Leads ${periodSuffix}`,
      value: connectedLeads.length,
      leads: connectedLeads,
    },
    {
      key: "pending_calls",
      label: "Pending Calls (Assigned)",
      value: pendingCallLeads.length,
      leads: pendingCallLeads,
    },
    {
      key: "processing",
      label: "Processing Stage",
      value: processingLeads.length,
      leads: processingLeads,
    },
    {
      key: "stuck",
      label: "Stuck Stage Data",
      value: stuckLeads.length,
      leads: stuckLeads,
    },
    {
      key: "admission",
      label: period === "today" ? "Admission This Month" : `Admission ${periodSuffix}`,
      value: admissionLeads.length,
      leads: admissionLeads,
    },
  ];
}

export interface TodayCallSetsResult {
  readonly overdueLeadIdSet: Set<string>;
  readonly dueTodayLeadIdSet: Set<string>;
  readonly toCallTodayIds: Set<string>;
  readonly followupDateByLeadId: Map<string, string>;
}

export function computeCounsellorTodayCallSets(params: {
  todayIso: string;
  leads: ReadonlyArray<{
    id: string;
    stageName?: string | null;
    status?: string | null;
    latestCallOutcome?: string | null;
    nextFollowupDate?: string | null;
  }>;
  followups: ReadonlyArray<{
    leadId: string;
    status?: string | null;
    scheduledDate?: string | null;
    followupDate?: string | null;
  }>;
}): TodayCallSetsResult {
  const { todayIso, leads, followups } = params;
  const stuckSet = new Set<string>(WAYTONE_STUCK_STAGES);

  const latestScheduledByLead = new Map<string, string>();
  for (const f of followups) {
    if (f.status !== "Scheduled") continue;
    const d = toIstDateIso(f.scheduledDate || f.followupDate);
    if (!d) continue;
    const prev = latestScheduledByLead.get(f.leadId);
    if (!prev || d > prev) {
      latestScheduledByLead.set(f.leadId, d);
    }
  }

  const overdueLeadIdSet = new Set<string>();
  const dueTodayLeadIdSet = new Set<string>();
  const toCallTodayIds = new Set<string>();
  const followupDateByLeadId = new Map<string, string>();

  for (const l of leads) {
    if (isLeadClosedForCalling(l)) continue;

    const canonical = resolveLeadCanonicalStage(l);
    if (canonical === "New Enquiry") {
      toCallTodayIds.add(l.id);
    }

    if (stuckSet.has(canonical)) {
      continue;
    }

    const effectiveDate =
      toIstDateIso(l.nextFollowupDate) || latestScheduledByLead.get(l.id) || "";
    if (!effectiveDate) continue;

    followupDateByLeadId.set(l.id, effectiveDate);

    if (effectiveDate < todayIso) {
      overdueLeadIdSet.add(l.id);
      toCallTodayIds.add(l.id);
    } else if (effectiveDate === todayIso) {
      dueTodayLeadIdSet.add(l.id);
      toCallTodayIds.add(l.id);
    }
  }

  return { overdueLeadIdSet, dueTodayLeadIdSet, toCallTodayIds, followupDateByLeadId };
}

/**
 * Counsellor card display priority order:
 * 0: New Enquiry -> 1: Demo (Booked/Completed) -> 2: Interest -> 3: Follow-up -> 4: Others
 */
export function getLeadCardStageSortOrder(lead: {
  stageName?: string | null;
  status?: string | null;
  latestCallOutcome?: string | null;
}): number {
  const canonical = resolveLeadCanonicalStage(lead);
  if (canonical === "New Enquiry") return 0;
  if (canonical === "Demo Booked" || canonical === "Demo Completed") return 1;
  if (canonical === "Interest") return 2;
  if (canonical === "Follow-up") return 3;
  return 4;
}

export interface PostProcessingOutcomeSummary<TLead = unknown> {
  readonly totalEnteredProcessing: number;
  readonly stillInProcessing: number;
  readonly convertedToLost: number;
  readonly convertedToAdmission: number;
  readonly otherPostProcessing: number;
  readonly lostRate: number;
  readonly admissionRate: number;
  readonly activeProcessingLeads: readonly TLead[];
  readonly lostLeads: readonly TLead[];
  readonly admissionLeads: readonly TLead[];
}

export function computePostProcessingOutcomes<
  TLead extends {
    id: string;
    stageName?: string | null;
    status?: string | null;
    latestCallOutcome?: string | null;
    enteredProcessing?: boolean;
  },
>(params: {
  leads: readonly TLead[];
  demos?: ReadonlyArray<{ leadId: string }>;
  admissions?: ReadonlyArray<{ leadId: string }>;
}): PostProcessingOutcomeSummary<TLead> {
  const processingSet = new Set<string>(WAYTONE_PROCESSING_STAGES);
  const demoLeadIdSet = new Set((params.demos ?? []).map((d) => d.leadId));
  const admLeadIdSet = new Set((params.admissions ?? []).map((a) => a.leadId));

  const activeProcessingLeads: TLead[] = [];
  const lostLeads: TLead[] = [];
  const admissionLeads: TLead[] = [];
  let otherPostProcessing = 0;

  for (const l of params.leads) {
    const canonical = resolveLeadCanonicalStage(l);
    const hasEntered =
      Boolean(l.enteredProcessing) ||
      processingSet.has(canonical) ||
      canonical === "Lost" ||
      demoLeadIdSet.has(l.id);

    if (processingSet.has(canonical)) {
      activeProcessingLeads.push(l);
      continue;
    }

    if (canonical === "Lost" || (canonical === "Not Interested" && Boolean(l.enteredProcessing))) {
      lostLeads.push(l);
      continue;
    }

    if ((canonical === "Admission" || admLeadIdSet.has(l.id)) && hasEntered) {
      admissionLeads.push(l);
      continue;
    }

    if (hasEntered) {
      otherPostProcessing += 1;
    }
  }

  const totalEnteredProcessing =
    activeProcessingLeads.length + lostLeads.length + admissionLeads.length + otherPostProcessing;
  const lostRate =
    totalEnteredProcessing > 0 ? Math.round((lostLeads.length / totalEnteredProcessing) * 100) : 0;
  const admissionRate =
    totalEnteredProcessing > 0
      ? Math.round((admissionLeads.length / totalEnteredProcessing) * 100)
      : 0;

  return {
    totalEnteredProcessing,
    stillInProcessing: activeProcessingLeads.length,
    convertedToLost: lostLeads.length,
    convertedToAdmission: admissionLeads.length,
    otherPostProcessing,
    lostRate,
    admissionRate,
    activeProcessingLeads,
    lostLeads,
    admissionLeads,
  };
}

const GRAB_ALLOW_META_REGEX = /\[GRAB-ALLOW:([^\]]+)\]\s*$/i;

export function parseGrabAccessMeta(notes: string | null | undefined): {
  cleanNotes: string;
  allowedCounsellorIds: string[];
} {
  const raw = (notes ?? "").trim();
  const match = raw.match(GRAB_ALLOW_META_REGEX);
  if (!match) {
    return { cleanNotes: raw, allowedCounsellorIds: [] };
  }
  const ids = (match[1] ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return {
    cleanNotes: raw.replace(GRAB_ALLOW_META_REGEX, "").trim(),
    allowedCounsellorIds: Array.from(new Set(ids)),
  };
}

export function buildNotesWithGrabAccessMeta(
  notes: string | null | undefined,
  allowedCounsellorIds?: readonly string[],
): string {
  const { cleanNotes } = parseGrabAccessMeta(notes);
  const uniqueIds = Array.from(
    new Set((allowedCounsellorIds ?? []).map((id) => id.trim()).filter(Boolean)),
  );
  if (uniqueIds.length === 0) {
    return cleanNotes;
  }
  const tag = `[GRAB-ALLOW:${uniqueIds.join(",")}]`;
  return cleanNotes ? `${cleanNotes}\n${tag}` : tag;
}

export function isLeadGrabLockedForUser(
  lead: { notes?: string | null },
  userId: string | null | undefined,
): boolean {
  const { allowedCounsellorIds } = parseGrabAccessMeta(lead.notes);
  if (allowedCounsellorIds.length === 0) {
    return false;
  }
  const cleanUid = (userId ?? "").trim();
  if (!cleanUid) {
    return true;
  }
  return !allowedCounsellorIds.includes(cleanUid);
}

export interface AvailableLeadSourceBucket<
  TLead extends { sourceName?: string | null; courseInterested?: string | null; notes?: string | null } = {
    sourceName?: string | null;
    courseInterested?: string | null;
    notes?: string | null;
  },
> {
  readonly sourceName: string;
  readonly availableCount: number;
  readonly lockedCount: number;
  readonly courseNames: readonly string[];
  readonly unlockedLeads: readonly TLead[];
  readonly lockedLeads: readonly TLead[];
  readonly leads: readonly TLead[];
}

/**
 * Groups available unassigned leads by Lead Source (with optional Course filter)
 * and tracks per-counsellor Grab Access protection ([GRAB-ALLOW:...]).
 */
export function summarizeAvailableLeadsBySource<
  TLead extends { sourceName?: string | null; courseInterested?: string | null; notes?: string | null },
>(
  availableLeads: readonly TLead[],
  courseFilter = "all",
  currentUserId: string | null = null,
): AvailableLeadSourceBucket<TLead>[] {
  const courseTrimLower = courseFilter.trim().toLowerCase();
  const filterByCourse = Boolean(courseTrimLower) && courseTrimLower !== "all";

  const bucketMap = new Map<
    string,
    {
      sourceName: string;
      unlockedLeads: TLead[];
      lockedLeads: TLead[];
      leads: TLead[];
      coursesSet: Set<string>;
    }
  >();

  for (const lead of availableLeads) {
    const courseLabel = (lead.courseInterested ?? "").trim();
    if (filterByCourse && courseLabel.toLowerCase() !== courseTrimLower) {
      continue;
    }

    const rawSource = (lead.sourceName ?? "").trim() || "Direct";
    const key = rawSource.toLowerCase();
    let entry = bucketMap.get(key);
    if (!entry) {
      entry = {
        sourceName: rawSource,
        unlockedLeads: [],
        lockedLeads: [],
        leads: [],
        coursesSet: new Set<string>(),
      };
      bucketMap.set(key, entry);
    }
    entry.leads.push(lead);
    if (isLeadGrabLockedForUser(lead, currentUserId)) {
      entry.lockedLeads.push(lead);
    } else {
      entry.unlockedLeads.push(lead);
    }
    if (courseLabel) {
      entry.coursesSet.add(courseLabel);
    }
  }

  return Array.from(bucketMap.values())
    .map((entry) => ({
      sourceName: entry.sourceName,
      availableCount: entry.unlockedLeads.length,
      lockedCount: entry.lockedLeads.length,
      courseNames: Array.from(entry.coursesSet).sort((a, b) => a.localeCompare(b)),
      unlockedLeads: entry.unlockedLeads,
      lockedLeads: entry.lockedLeads,
      leads: entry.leads,
    }))
    .sort(
      (a, b) =>
        b.availableCount - a.availableCount ||
        b.lockedCount - a.lockedCount ||
        a.sourceName.localeCompare(b.sourceName),
    );
}

function lastTenPhoneDigits(raw: string | null | undefined): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

/**
 * Combines New Admission Won leads/records, Already Admission Done leads, and
 * Current Students (bulk/admitted student records) into one deduplicated directory.
 */
export function buildUnifiedStudentDirectory(params: {
  leads: readonly Pick<
    CrmLeadRecord,
    | "id"
    | "studentId"
    | "leadName"
    | "parentName"
    | "primaryPhone"
    | "normalizedPhone"
    | "studentName"
    | "gradeClass"
    | "courseInterested"
    | "assignedToName"
    | "stageName"
    | "status"
    | "latestCallOutcome"
    | "notes"
    | "createdAt"
    | "updatedAt"
  >[];
  admissionRecords: readonly CrmAdmissionRecord[];
  currentStudents: readonly CrmCurrentStudentRecord[];
}): CrmUnifiedStudentEntry[] {
  const entries: CrmUnifiedStudentEntry[] = [];
  const leadById = new Map(params.leads.map((l) => [l.id, l]));
  const handledLeadIds = new Set<string>();
  const handledStudentIds = new Set<string>();
  const handledNewAdmissionPhones = new Set<string>();

  for (const adm of params.admissionRecords) {
    const lead = leadById.get(adm.leadId);
    const meta = parseAdmissionInvoiceMeta(adm.admissionNotes);
    const phone = meta.phoneNumber || lead?.primaryPhone || "";
    const normalizedPhone = lastTenPhoneDigits(phone || lead?.normalizedPhone);
    if (lead && resolveLeadCanonicalStage(lead) === "Already Admission Done") {
      continue;
    }

    handledLeadIds.add(adm.leadId);
    if (lead?.studentId) handledStudentIds.add(lead.studentId);
    if (normalizedPhone) handledNewAdmissionPhones.add(normalizedPhone);

    const grossPackage = meta.grossPackageAmount ?? adm.packageAmount;
    const discountAmount = meta.discountAmount ?? 0;

    entries.push({
      key: `adm-${adm.id}`,
      kind: "new_admission",
      studentName: adm.studentName || lead?.studentName || lead?.leadName || "Admitted Student",
      parentName: adm.parentName || lead?.parentName || "",
      phone,
      normalizedPhone,
      courseOrClass:
        adm.packageName ||
        [lead?.courseInterested, lead?.gradeClass].filter(Boolean).join(" · "),
      admissionDate: adm.paymentDate || toIstDateIso(adm.confirmedAt) || "",
      counsellorName: adm.counsellorName || lead?.assignedToName || "—",
      packageAmount: grossPackage,
      discountAmount,
      feesPaid: adm.paidAmount,
      balanceAmount: adm.balanceAmount,
      paymentMode: adm.paymentMode || "Cash",
      notes: meta.cleanNotes || lead?.notes || "",
      leadId: adm.leadId,
      admissionId: adm.id,
      invoiceNumber: formatAdmissionInvoiceNumber(
        adm.id,
        adm.paymentDate || toIstDateIso(adm.confirmedAt),
      ),
    });
  }

  for (const lead of params.leads) {
    if (handledLeadIds.has(lead.id)) continue;
    const canonical = resolveLeadCanonicalStage(lead);
    const isAlreadyAdm = canonical === "Already Admission Done";
    const isWonAdm =
      !isAlreadyAdm &&
      (canonical === "Admission" ||
        lead.status === "Converted" ||
        lead.status === "Won");

    if (!isAlreadyAdm && !isWonAdm) continue;

    handledLeadIds.add(lead.id);
    if (lead.studentId) handledStudentIds.add(lead.studentId);
    const normalizedPhone = lastTenPhoneDigits(lead.normalizedPhone || lead.primaryPhone);
    if (isWonAdm && normalizedPhone) {
      handledNewAdmissionPhones.add(normalizedPhone);
    }

    entries.push({
      key: `lead-${lead.id}`,
      kind: isAlreadyAdm ? "already_admission" : "new_admission",
      studentName: lead.studentName || lead.leadName || lead.parentName || "Student",
      parentName: lead.parentName || "",
      phone: lead.primaryPhone || "",
      normalizedPhone,
      courseOrClass: [lead.courseInterested, lead.gradeClass].filter(Boolean).join(" · "),
      admissionDate: toIstDateIso(lead.updatedAt || lead.createdAt) || "",
      counsellorName: lead.assignedToName || "—",
      packageAmount: 0,
      discountAmount: 0,
      feesPaid: 0,
      balanceAmount: 0,
      paymentMode: "",
      notes: lead.notes || "",
      leadId: lead.id,
    });
  }

  const seenCurrentStudentPhones = new Set<string>();
  for (const student of params.currentStudents) {
    if (handledStudentIds.has(student.id)) continue;
    const normalizedPhone = lastTenPhoneDigits(student.normalizedPhone || student.phone);
    if (normalizedPhone && handledNewAdmissionPhones.has(normalizedPhone)) {
      continue;
    }
    if (normalizedPhone && seenCurrentStudentPhones.has(normalizedPhone)) {
      continue;
    }
    if (normalizedPhone) seenCurrentStudentPhones.add(normalizedPhone);

    entries.push({
      key: `cur-${student.id}`,
      kind: "current_student",
      studentName: student.studentName || student.parentName || "Current Student",
      parentName: student.parentName || "",
      phone: student.phone || "",
      normalizedPhone,
      courseOrClass: student.gradeClass || "",
      admissionDate: toIstDateIso(student.createdAt) || "",
      counsellorName: "Institute Record",
      packageAmount: 0,
      discountAmount: 0,
      feesPaid: 0,
      balanceAmount: 0,
      paymentMode: "",
      notes: "",
      sourceTableId: student.id,
    });
  }

  return entries.sort((a, b) => b.admissionDate.localeCompare(a.admissionDate));
}

/**
 * Checks whether a CRM Data Source is accessible to a caller.
 * CEO, Super Admin, Marketing Head, and Demo Mentors always retain access;
 * telecallers (`academic_counsellor`) can access unlocked sources or locked
 * sources explicitly assigned to them.
 */
export function isDataSourceAccessibleToUser(
  source: Pick<CrmLeadSource, "isLocked" | "allowedUserIds"> | null | undefined,
  userId: string | null | undefined,
  roleKey?: string | null,
): boolean {
  const normalizedRole = (roleKey ?? "").trim().toLowerCase();
  if (
    normalizedRole === "ceo" ||
    normalizedRole === "super_admin" ||
    normalizedRole === "admin" ||
    normalizedRole === "marketing_manager" ||
    normalizedRole === "crm_manager" ||
    normalizedRole === "demo_mentor"
  ) {
    return true;
  }
  if (!source || !source.isLocked) {
    return true;
  }
  const cleanUid = (userId ?? "").trim();
  if (!cleanUid) {
    return false;
  }
  return Array.isArray(source.allowedUserIds) && source.allowedUserIds.includes(cleanUid);
}

/**
 * Aggregates Data Source rows for the CEO Data Sources panel cleanly without
 * mutating or dropping existing lead assignments.
 */
export function summarizeDataSourcesForCeo(params: {
  sources: readonly CrmLeadSource[];
  leads: readonly Pick<CrmLeadRecord, "sourceId" | "assignedTo" | "notes">[];
}): CrmDataSourceSummaryRow[] {
  const countsBySource = new Map<
    string,
    { total: number; assigned: number; unassigned: number; batchProtected: number }
  >();

  for (const l of params.leads) {
    if (!l.sourceId) continue;
    const entry = countsBySource.get(l.sourceId) ?? {
      total: 0,
      assigned: 0,
      unassigned: 0,
      batchProtected: 0,
    };
    entry.total += 1;
    if (l.assignedTo) {
      entry.assigned += 1;
    } else {
      entry.unassigned += 1;
    }
    if (parseGrabAccessMeta(l.notes).allowedCounsellorIds.length > 0) {
      entry.batchProtected += 1;
    }
    countsBySource.set(l.sourceId, entry);
  }

  return params.sources
    .map((source) => {
      const counts = countsBySource.get(source.id) ?? {
        total: 0,
        assigned: 0,
        unassigned: 0,
        batchProtected: 0,
      };
      return {
        source,
        totalLeads: counts.total,
        assignedLeads: counts.assigned,
        unassignedLeads: counts.unassigned,
        batchProtectedCount: counts.batchProtected,
        isLocked: Boolean(source.isLocked),
        allowedUserIds: source.allowedUserIds ?? [],
      };
    })
    .sort((a, b) => b.totalLeads - a.totalLeads || a.source.name.localeCompare(b.source.name));
}
