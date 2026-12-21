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
  | "busy";

export interface CompactCardAppearance {
  readonly tone: CompactCardStatusTone;
  readonly containerClass: string;
  readonly isDarkBg: boolean;
}

export function resolveCompactCardAppearance(lead: {
  stageName?: string | null;
  status?: string | null;
  latestCallOutcome?: string | null;
}): CompactCardAppearance {
  const stageLower = (lead.stageName ?? "").trim().toLowerCase();
  const statusLower = (lead.status ?? "").trim().toLowerCase();
  const outcomeLower = (lead.latestCallOutcome ?? "").trim().toLowerCase();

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

  if (statusLower === "lost" || stageLower === "lost") {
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

  if (stageLower === "interested") {
    return {
      tone: "interested",
      containerClass: "border-emerald-300 bg-emerald-50 hover:bg-emerald-100/70",
      isDarkBg: false,
    };
  }

  if (
    stageLower === "busy" ||
    stageLower === "call not connected" ||
    stageLower === "call not attending" ||
    stageLower === "not connected" ||
    stageLower === "switched off" ||
    outcomeLower === "busy" ||
    outcomeLower === "not connected" ||
    outcomeLower === "call not connected" ||
    outcomeLower === "call not attending" ||
    outcomeLower === "switched off"
  ) {
    return {
      tone: stageLower === "busy" || outcomeLower === "busy" ? "busy" : "call_not_connected",
      containerClass: "border-slate-950 bg-slate-900 hover:bg-slate-800",
      isDarkBg: true,
    };
  }

  if (
    stageLower === "wrong data" ||
    stageLower === "not interested" ||
    outcomeLower === "wrong data" ||
    outcomeLower === "not interested"
  ) {
    return {
      tone: "lost",
      containerClass: "border-red-700 bg-red-600 hover:bg-red-700",
      isDarkBg: true,
    };
  }

  if (stageLower === "follow-up" || stageLower === "followup") {
    return {
      tone: "followup",
      containerClass: "border-blue-200 bg-blue-50 hover:bg-blue-100/70",
      isDarkBg: false,
    };
  }

  if (stageLower === "contacted") {
    return {
      tone: "contacted",
      containerClass: "border-sky-200 bg-sky-50 hover:bg-sky-100/70",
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
  readonly key: "admission" | "followup" | "not_interested" | "not_responding";
  readonly label: string;
  readonly count: number;
  readonly percentage: number;
  readonly color: string;
}

export interface SourcePieBreakdownResult {
  readonly totalMatchingLeads: number;
  readonly categorizedTotal: number;
  readonly slices: readonly SourcePieSlice[];
}

export function computeSourcePieBreakdown(
  leads: ReadonlyArray<{
    sourceName?: string | null;
    stageName?: string | null;
    status?: string | null;
    latestCallOutcome?: string | null;
    lossReasonName?: string | null;
  }>,
  selectedSource: string,
): SourcePieBreakdownResult {
  const normalizedTarget = selectedSource.trim().toLowerCase();
  const matchingLeads =
    !normalizedTarget || normalizedTarget === "all"
      ? leads
      : leads.filter(
          (l) => (l.sourceName ?? "").trim().toLowerCase() === normalizedTarget,
        );

  let admission = 0;
  let followup = 0;
  let notInterested = 0;
  let notResponding = 0;

  for (const lead of matchingLeads) {
    const stageLower = (lead.stageName ?? "").trim().toLowerCase();
    const statusLower = (lead.status ?? "").trim().toLowerCase();
    const outcomeLower = (lead.latestCallOutcome ?? "").trim().toLowerCase();
    const lossLower = (lead.lossReasonName ?? "").trim().toLowerCase();

    if (
      statusLower === "converted" ||
      statusLower === "won" ||
      stageLower === "admission" ||
      stageLower === "admission won"
    ) {
      admission += 1;
    } else if (
      outcomeLower === "not interested" ||
      outcomeLower === "wrong data" ||
      lossLower.includes("not interested") ||
      lossLower.includes("wrong") ||
      statusLower === "lost" ||
      stageLower === "lost"
    ) {
      notInterested += 1;
    } else if (
      outcomeLower === "not connected" ||
      outcomeLower === "call not connected" ||
      outcomeLower === "call not attending" ||
      outcomeLower === "busy" ||
      outcomeLower === "switched off" ||
      outcomeLower === "no answer" ||
      stageLower === "call not connected" ||
      stageLower === "call not attending" ||
      stageLower === "not connected" ||
      stageLower === "busy" ||
      stageLower === "switched off" ||
      lossLower.includes("unreachable")
    ) {
      notResponding += 1;
    } else if (stageLower === "follow-up" || stageLower === "followup") {
      followup += 1;
    }
  }

  const categorizedTotal = admission + followup + notInterested + notResponding;
  const pct = (count: number) =>
    categorizedTotal > 0 ? Math.round((count / categorizedTotal) * 100) : 0;

  return {
    totalMatchingLeads: matchingLeads.length,
    categorizedTotal,
    slices: [
      {
        key: "admission",
        label: "Admission",
        count: admission,
        percentage: pct(admission),
        color: "#16A34A",
      },
      {
        key: "followup",
        label: "Follow-up",
        count: followup,
        percentage: pct(followup),
        color: "#2563EB",
      },
      {
        key: "not_interested",
        label: "Not Interested",
        count: notInterested,
        percentage: pct(notInterested),
        color: "#DC2626",
      },
      {
        key: "not_responding",
        label: "Not Responding",
        count: notResponding,
        percentage: pct(notResponding),
        color: "#0F172A",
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

export function matchesLeadStatusFilter(
  lead: {
    status?: string | null;
    stageName?: string | null;
    latestCallOutcome?: string | null;
  },
  selectedStatuses: readonly string[],
): boolean {
  if (selectedStatuses.length === 0) return true;

  const stageLower = (lead.stageName ?? "").trim().toLowerCase();
  const statusLower = (lead.status ?? "").trim().toLowerCase();
  const outcomeLower = (lead.latestCallOutcome ?? "").trim().toLowerCase();

  return selectedStatuses.some((target) => {
    const t = target.trim().toLowerCase();
    if (!t || t === "all") return true;

    if (t === "admission won" || t === "admission") {
      return statusLower === "converted" || statusLower === "won" || stageLower === "admission";
    }
    if (t === "demo scheduled" || t === "demo booked") {
      return stageLower === "demo booked" || stageLower === "demo scheduled";
    }
    if (t === "to demo") {
      return stageLower === "to demo" || stageLower === "demo booked";
    }
    if (
      t === "call not attending" ||
      t === "call not connected" ||
      t === "not connected"
    ) {
      return (
        stageLower === "call not attending" ||
        stageLower === "call not connected" ||
        stageLower === "not connected" ||
        outcomeLower === "call not attending" ||
        outcomeLower === "not connected" ||
        outcomeLower === "call not connected"
      );
    }
    if (t === "busy") {
      return stageLower === "busy" || outcomeLower === "busy";
    }
    if (t === "switched off") {
      return stageLower === "switched off" || outcomeLower === "switched off";
    }
    if (t === "wrong data") {
      return stageLower === "wrong data" || outcomeLower === "wrong data";
    }
    if (t === "not interested") {
      return stageLower === "not interested" || outcomeLower === "not interested";
    }
    if (t === "lost") {
      return statusLower === "lost" || stageLower === "lost";
    }
    return stageLower === t;
  });
}

export const WAYTONE_CALL_OUTCOME_STATUSES = [
  "Call Not Attending",
  "Busy",
  "Switched Off",
  "Wrong Data",
  "Not Interested",
] as const;

export const WAYTONE_LOST_REASON_PRESETS = [
  "Not Interested",
  "Fee Issue",
  "Joined Another Institute",
  "Wrong Data / Wrong Number",
  "Switched Off / Unreachable",
  "Call Not Attending",
  "Timing / Batch Issue",
  "Other",
] as const;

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
    stageLower === "wrong data" ||
    outcomeLower === "not interested" ||
    outcomeLower === "wrong data"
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
    statusLower === "converted" ||
    statusLower === "won" ||
    statusLower === "archived" ||
    stageLower === "admission" ||
    stageLower === "admission won"
  );
}
