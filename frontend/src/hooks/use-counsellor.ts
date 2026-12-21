import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchAvailableUnassignedLeads,
  fetchCrmAdmissionRecords,
  fetchCrmCallLogs,
  fetchCrmFaqQuestions,
  fetchCrmInteractionNotes,
  fetchCrmLeadAssignments,
  fetchCrmPackages,
  fetchCrmScoreboard,
  fetchDemoReports,
} from "@/services";
import {
  WAYTONE_CRM_STAGE_NAMES,
  type CounsellorReportPeriod,
  type CrmAdmissionRecord,
  type CrmAvailableUnassignedLead,
  type CrmCallLogRecord,
  type CrmDemoReportRecord,
  type CrmFaqQuestionRecord,
  type CrmLeadRecord,
  type CrmPackageOption,
  type CrmPointTransactionRecord,
  type CrmScoreboardEntry,
  type CrmScoreboardPeriod,
} from "@/types";
import {
  buildCsvDocument,
  buildXlsxWorkbook,
  computeCounsellorDailyStats,
  formatDate,
  getIstDateOffsetIso,
  getIstMonthStartIso,
  getTodayIstIso,
  isLeadClosedForCalling,
  isLeadLostOrNotInterested,
  matchesLeadStatusFilter,
  normalizeErrorMessage,
  resolveLeadCanonicalStage,
  toIstDateIso,
} from "@/utils";
import { useAuth } from "./use-auth";
import { useCrmRoleOperations } from "./use-crm-role-data";
import { useCrmWorkspace } from "./use-crm";

const PRIORITY_WEIGHT: Record<string, number> = {
  HOT: 4,
  URGENT: 4,
  WARM: 3,
  HIGH: 3,
  NORMAL: 2,
  MEDIUM: 2,
  COLD: 1,
  LOW: 1,
  DEAD: 0,
};

function priorityWeight(priority: string | undefined): number {
  return PRIORITY_WEIGHT[(priority ?? "NORMAL").trim().toUpperCase()] ?? 2;
}

function isDateWithin(val: string | null | undefined, startIso: string, endIso: string): boolean {
  const part = toIstDateIso(val);
  return Boolean(part) && part >= startIso && part <= endIso;
}

export function resolveCounsellorReportBounds(
  period: CounsellorReportPeriod,
  todayIso: string,
  customStart: string,
  customEnd: string,
): { startIso: string; endIso: string; label: string } {
  if (period === "day") {
    return { startIso: todayIso, endIso: todayIso, label: todayIso };
  }
  if (period === "week") {
    const startIso = getIstDateOffsetIso(-6);
    return { startIso, endIso: todayIso, label: `${startIso} to ${todayIso}` };
  }
  if (period === "month") {
    const startIso = getIstMonthStartIso();
    return { startIso, endIso: todayIso, label: `${startIso} to ${todayIso}` };
  }
  if (period === "custom") {
    const s = customStart || todayIso;
    const e = customEnd || todayIso;
    return { startIso: s <= e ? s : e, endIso: s <= e ? e : s, label: `${s} to ${e}` };
  }
  return { startIso: "1970-01-01", endIso: "2999-12-31", label: "All Time (Total)" };
}

export function useCounsellorData() {
  const { session } = useAuth();
  const { workspace, isLoading: wsLoading, error: wsError, refresh: refreshWs } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);

  const [todayIso] = useState(() => getTodayIstIso());

  // My Leads filters (supports ticking 2+ statuses at a time)
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilters, setStatusFilters] = useState<string[]>([]);
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [leadDateFilter, setLeadDateFilter] = useState("");
  const [hideLostLeads, setHideLostLeads] = useState(true);

  // Reports state (Day | Week | Month | Total | Custom)
  const [reportPreset, setReportPreset] = useState<CounsellorReportPeriod>("day");
  const [reportCustomStart, setReportCustomStart] = useState(todayIso);
  const [reportCustomEnd, setReportCustomEnd] = useState(todayIso);
  const [selectedReportStaffId, setSelectedReportStaffId] = useState<string>("all");

  // Scoreboard state (Live | Yesterday | Week | Month)
  const [scoreboardPeriod, setScoreboardPeriod] = useState<CrmScoreboardPeriod>("live");
  const [scoreboardEntries, setScoreboardEntries] = useState<CrmScoreboardEntry[]>([]);
  const [loadedScoreboardKey, setLoadedScoreboardKey] = useState<string>("");

  const [availableLeads, setAvailableLeads] = useState<CrmAvailableUnassignedLead[]>([]);
  const [callLogs, setCallLogs] = useState<CrmCallLogRecord[]>([]);
  const [noteInteractions, setNoteInteractions] = useState<
    Array<{ id: string; leadId: string; employeeId: string; interactionDate: string; notes: string }>
  >([]);
  const [demoReports, setDemoReports] = useState<CrmDemoReportRecord[]>([]);
  const [packages, setPackages] = useState<CrmPackageOption[]>([]);
  const [admissions, setAdmissions] = useState<CrmAdmissionRecord[]>([]);
  const [leadAssignments, setLeadAssignments] = useState<
    Array<{ leadId: string; assignedTo: string; assignedAt: string }>
  >([]);
  const [faqQuestions, setFaqQuestions] = useState<CrmFaqQuestionRecord[]>([]);
  const [extError, setExtError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const companyId = workspace.companyId;
  const currentUserId = session?.userId ?? null;
  const currentRole = session?.role ?? "academic_counsellor";

  const refreshAll = useCallback(() => {
    refreshWs();
    roleOps.refresh();
    setReloadTick((prev) => prev + 1);
  }, [refreshWs, roleOps]);

  useEffect(() => {
    if (!companyId || !session) return;

    let cancelled = false;
    Promise.all([
      fetchAvailableUnassignedLeads(companyId, 100),
      fetchCrmCallLogs(companyId, workspace.employees),
      fetchCrmInteractionNotes(companyId),
      fetchDemoReports(companyId),
      fetchCrmPackages(companyId),
      fetchCrmAdmissionRecords(companyId, workspace.employees),
      fetchCrmFaqQuestions(companyId, workspace.employees),
      fetchCrmLeadAssignments(
        companyId,
        currentRole === "academic_counsellor" ? currentUserId : undefined,
      ),
    ])
      .then(([avail, calls, notes, reps, pkgs, adms, qs, assigns]) => {
        if (cancelled) return;
        setAvailableLeads(avail);
        setCallLogs(calls);
        setNoteInteractions(notes);
        setDemoReports(reps);
        setPackages(pkgs);
        setAdmissions(adms);
        setFaqQuestions(qs);
        setLeadAssignments(assigns);
        setExtError(null);
      })
      .catch((err) => {
        if (!cancelled) {
          setExtError(normalizeErrorMessage(err));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [companyId, currentRole, currentUserId, reloadTick, session, workspace.employees]);

  const activeScoreboardKey = `${companyId ?? ""}:${scoreboardPeriod}:${reloadTick}`;
  const scoreboardLoading = Boolean(
    companyId && session && loadedScoreboardKey !== activeScoreboardKey,
  );

  useEffect(() => {
    if (!companyId || !session) return;
    let cancelled = false;
    fetchCrmScoreboard(companyId, scoreboardPeriod)
      .then((rows) => {
        if (!cancelled) {
          setScoreboardEntries(rows);
          setLoadedScoreboardKey(activeScoreboardKey);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedScoreboardKey(activeScoreboardKey);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeScoreboardKey, companyId, scoreboardPeriod, session]);

  const myLeads: CrmLeadRecord[] = useMemo(() => {
    const raw =
      currentRole === "academic_counsellor" && currentUserId
        ? workspace.leads.filter((l) => l.assignedTo === currentUserId)
        : workspace.leads;

    return [...raw].sort((a, b) =>
      (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt),
    );
  }, [currentRole, currentUserId, workspace.leads]);

  const filteredMyLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const includesClosedFilter = statusFilters.some((s) => {
      const t = s.trim().toLowerCase();
      return t === "lost" || t === "not interested" || t === "wrong lead" || t === "wrong data";
    });
    return myLeads.filter((l) => {
      const isLostLike = isLeadLostOrNotInterested(l);
      if (hideLostLeads && isLostLike && !includesClosedFilter) return false;
      if (!matchesLeadStatusFilter(l, statusFilters)) return false;
      if (priorityFilter !== "all" && l.priority.toUpperCase() !== priorityFilter.toUpperCase()) {
        return false;
      }
      if (sourceFilter !== "all" && l.sourceName !== sourceFilter) return false;
      if (
        leadDateFilter &&
        l.enquiryDate !== leadDateFilter &&
        toIstDateIso(l.createdAt) !== leadDateFilter
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${l.leadName} ${l.parentName} ${l.studentName} ${l.primaryPhone} ${l.courseInterested} ${l.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [hideLostLeads, leadDateFilter, myLeads, priorityFilter, searchQuery, sourceFilter, statusFilters]);

  const myCallLogs = useMemo(
    () =>
      currentUserId && currentRole === "academic_counsellor"
        ? callLogs.filter((c) => c.employeeId === currentUserId)
        : callLogs,
    [callLogs, currentRole, currentUserId],
  );

  const myNoteInteractions = useMemo(
    () =>
      currentUserId && currentRole === "academic_counsellor"
        ? noteInteractions.filter((n) => n.employeeId === currentUserId)
        : noteInteractions,
    [currentRole, currentUserId, noteInteractions],
  );

  const myFollowups = useMemo(
    () =>
      currentUserId && currentRole === "academic_counsellor"
        ? workspace.followups.filter((f) => f.assignedTo === currentUserId)
        : workspace.followups,
    [currentRole, currentUserId, workspace.followups],
  );

  const closedLeadIdSet = useMemo(
    () => new Set(myLeads.filter((l) => isLeadClosedForCalling(l)).map((l) => l.id)),
    [myLeads],
  );

  // Determine overdue & today lead sets cleanly in Asia/Kolkata IST
  const overdueLeadIdSet = useMemo(() => {
    const ids = new Set<string>();
    for (const f of myFollowups) {
      if (f.status !== "Scheduled") continue;
      if (closedLeadIdSet.has(f.leadId)) continue;
      const d = toIstDateIso(f.scheduledDate || f.followupDate);
      if (d && d < todayIso) {
        ids.add(f.leadId);
      }
    }
    for (const l of myLeads) {
      if (isLeadClosedForCalling(l)) continue;
      const nd = toIstDateIso(l.nextFollowupDate);
      if (nd && nd < todayIso) {
        ids.add(l.id);
      }
    }
    return ids;
  }, [closedLeadIdSet, myFollowups, myLeads, todayIso]);

  const dueTodayLeadIdSet = useMemo(() => {
    const ids = new Set<string>();
    for (const f of myFollowups) {
      if (f.status !== "Scheduled") continue;
      if (closedLeadIdSet.has(f.leadId)) continue;
      const d = toIstDateIso(f.scheduledDate || f.followupDate);
      if (d === todayIso) {
        ids.add(f.leadId);
      }
    }
    for (const l of myLeads) {
      if (isLeadClosedForCalling(l)) continue;
      const nd = toIstDateIso(l.nextFollowupDate);
      if (nd === todayIso) {
        ids.add(l.id);
      }
    }
    return ids;
  }, [closedLeadIdSet, myFollowups, myLeads, todayIso]);

  const toCallLeads = useMemo(() => {
    return myLeads
      .filter((l) => {
        if (isLeadClosedForCalling(l)) return false;
        if (priorityFilter !== "all" && l.priority.toUpperCase() !== priorityFilter.toUpperCase()) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aOverdue = overdueLeadIdSet.has(a.id) ? 1 : 0;
        const bOverdue = overdueLeadIdSet.has(b.id) ? 1 : 0;
        if (aOverdue !== bOverdue) return bOverdue - aOverdue;

        const aToday = dueTodayLeadIdSet.has(a.id) ? 1 : 0;
        const bToday = dueTodayLeadIdSet.has(b.id) ? 1 : 0;
        if (aToday !== bToday) return bToday - aToday;

        const aDate = toIstDateIso(a.nextFollowupDate) || "9999-12-31";
        const bDate = toIstDateIso(b.nextFollowupDate) || "9999-12-31";
        if (aDate !== bDate) return aDate.localeCompare(bDate);

        const pw = priorityWeight(b.priority) - priorityWeight(a.priority);
        if (pw !== 0) return pw;
        return a.createdAt.localeCompare(b.createdAt);
      });
  }, [dueTodayLeadIdSet, myLeads, overdueLeadIdSet, priorityFilter]);

  // "ഇന്ന് വിളിക്കേണ്ടവർ / To Call Today" prioritizes overdue + today + new leads not yet called
  const toCallTodayLeads = useMemo(() => {
    return toCallLeads.filter(
      (l) =>
        overdueLeadIdSet.has(l.id) ||
        dueTodayLeadIdSet.has(l.id) ||
        l.stageName === "New Enquiry" ||
        !l.lastContactedAt,
    );
  }, [dueTodayLeadIdSet, overdueLeadIdSet, toCallLeads]);

  const myCounsellorPointsLedger: CrmPointTransactionRecord[] = useMemo(
    () =>
      roleOps.pointTransactions.filter(
        (tx) =>
          tx.pointCategory === "Counsellor" &&
          (!currentUserId ||
            tx.staffName === session?.fullName ||
            tx.membershipId === session?.membershipId),
      ),
    [currentUserId, roleOps.pointTransactions, session?.fullName, session?.membershipId],
  );

  const pointSummary = useMemo(() => {
    const weekAgoIso = getIstDateOffsetIso(-6);
    const monthStartIso = getIstMonthStartIso();

    let todayPoints = 0;
    let weeklyPoints = 0;
    let monthlyPoints = 0;
    let totalPoints = 0;

    for (const tx of myCounsellorPointsLedger) {
      if (tx.status !== "Approved" && tx.status !== "Reversed") continue;
      totalPoints += tx.points;
      const d = toIstDateIso(tx.createdAt);
      if (d === todayIso) todayPoints += tx.points;
      if (d >= weekAgoIso) weeklyPoints += tx.points;
      if (d >= monthStartIso) monthlyPoints += tx.points;
    }

    const rankIdx = roleOps.leaderboard.findIndex((e) => e.userId === currentUserId);
    const myRank = rankIdx >= 0 ? `#${rankIdx + 1}` : "Unranked";
    const entry = roleOps.leaderboard.find((e) => e.userId === currentUserId);

    return {
      todayPoints,
      weeklyPoints,
      monthlyPoints,
      totalPoints: entry?.counsellorPoints ?? totalPoints,
      myRank,
    };
  }, [currentUserId, myCounsellorPointsLedger, roleOps.leaderboard, todayIso]);

  const demoReportsByDemoId = useMemo(
    () => new Map(demoReports.map((r) => [r.demoId, r])),
    [demoReports],
  );

  const myDemos = useMemo(
    () =>
      currentUserId && currentRole === "academic_counsellor"
        ? roleOps.demos.filter((d) => d.counsellorId === currentUserId)
        : roleOps.demos,
    [currentRole, currentUserId, roleOps.demos],
  );

  const availableMentors = useMemo(
    () =>
      roleOps.staffDirectory.filter(
        (s) => s.role === "demo_mentor" && s.accountStatus === "active",
      ),
    [roleOps.staffDirectory],
  );

  const overview = useMemo(() => {
    const newLeads = myLeads.filter((l) => resolveLeadCanonicalStage(l) === "New Enquiry").length;
    const todaysCalls = myCallLogs.filter((c) => toIstDateIso(c.interactionDate) === todayIso).length;
    const connectedCalls = myCallLogs.filter(
      (c) => c.outcome.trim().toLowerCase() === "connected",
    ).length;
    const pendingFollowups = new Set(
      myFollowups.filter((f) => f.status === "Scheduled").map((f) => f.leadId),
    ).size;
    const followupsToday = dueTodayLeadIdSet.size;
    const overdueCount = overdueLeadIdSet.size;
    const demosBookedCount = new Set([
      ...myDemos.map((d) => d.leadId),
      ...myLeads
        .filter((l) => {
          const c = resolveLeadCanonicalStage(l);
          return c === "Demo Booked" || c === "Demo Completed";
        })
        .map((l) => l.id),
    ]).size;
    const demoCompleted = myDemos.filter(
      (d) => d.status === "Completed" || d.status === "Attended",
    ).length;
    const admissionWon = myLeads.filter(
      (l) => resolveLeadCanonicalStage(l) === "Admission",
    ).length;
    const lostLeads = myLeads.filter((l) => isLeadLostOrNotInterested(l)).length;

    const scopedTodayAdmissions =
      currentUserId && currentRole === "academic_counsellor"
        ? admissions.filter((a) => a.counsellorId === currentUserId)
        : admissions;

    const dailyStats = computeCounsellorDailyStats({
      todayIso,
      monthStartIso: getIstMonthStartIso(),
      leads: myLeads,
      assignments: leadAssignments,
      callLogs: myCallLogs,
      demos: myDemos,
      admissions: scopedTodayAdmissions,
    });

    return {
      myTotalLeads: myLeads.length,
      newLeads,
      todaysCalls,
      connectedCalls,
      pendingFollowups,
      followupsToday,
      overdueCount,
      demoBookings: demosBookedCount,
      demoCompleted,
      admissionWon,
      lostLeads,
      myTotalPoints: pointSummary.totalPoints,
      todayAssignedData: dailyStats.todayAssignedData,
      connectedLeadsToday: dailyStats.connectedLeadsToday,
      pendingCallsTodayAssigned: dailyStats.pendingCallsTodayAssigned,
      processingStageCount: dailyStats.processingStageCount,
      stuckStageCount: dailyStats.stuckStageCount,
      demoConvertedToday: dailyStats.demoConvertedToday,
      admissionsThisMonth: dailyStats.admissionsThisMonth,
      todayReportSummary: {
        dateLabel: formatDate(todayIso),
        counsellorName: session?.fullName ?? "Academic Counsellor",
        todayAssignedData: dailyStats.todayAssignedData,
        connectedLeadsToday: dailyStats.connectedLeadsToday,
        pendingCallsTodayAssigned: dailyStats.pendingCallsTodayAssigned,
        processingStageCount: dailyStats.processingStageCount,
        stuckStageCount: dailyStats.stuckStageCount,
        demoConvertedToday: dailyStats.demoConvertedToday,
        admissionsThisMonth: dailyStats.admissionsThisMonth,
      },
    };
  }, [
    admissions,
    currentRole,
    currentUserId,
    dueTodayLeadIdSet.size,
    leadAssignments,
    myCallLogs,
    myDemos,
    myFollowups,
    myLeads,
    overdueLeadIdSet.size,
    pointSummary.totalPoints,
    session?.fullName,
    todayIso,
  ]);

  const stageSummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of myLeads) {
      const label = resolveLeadCanonicalStage(l);
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return WAYTONE_CRM_STAGE_NAMES.map((stageName) => ({
      stageName,
      count: counts.get(stageName) ?? 0,
    }));
  }, [myLeads]);

  const reportBounds = useMemo(
    () =>
      resolveCounsellorReportBounds(
        reportPreset,
        todayIso,
        reportCustomStart,
        reportCustomEnd,
      ),
    [reportCustomEnd, reportCustomStart, reportPreset, todayIso],
  );

  // Scoped reports: CEO can view All Staff or pick any individual staff member; Counsellor sees own report
  const reportStaffOptions = useMemo(
    () =>
      roleOps.staffDirectory.filter(
        (s) => s.accountStatus === "active" && s.role === "academic_counsellor",
      ),
    [roleOps.staffDirectory],
  );

  const reportMetrics = useMemo(() => {
    const isCeoScope = currentRole === "ceo" || currentRole === "marketing_manager";
    const filterUid = isCeoScope
      ? selectedReportStaffId !== "all"
        ? selectedReportStaffId
        : null
      : currentUserId;

    const scopedCallsSource = filterUid
      ? callLogs.filter((c) => c.employeeId === filterUid)
      : isCeoScope
        ? callLogs
        : myCallLogs;
    const scopedNotesSource = filterUid
      ? noteInteractions.filter((n) => n.employeeId === filterUid)
      : isCeoScope
        ? noteInteractions
        : myNoteInteractions;
    const scopedFollowupsSource = filterUid
      ? workspace.followups.filter((f) => f.assignedTo === filterUid)
      : isCeoScope
        ? workspace.followups
        : myFollowups;
    const scopedDemosSource = filterUid
      ? roleOps.demos.filter((d) => d.counsellorId === filterUid)
      : isCeoScope
        ? roleOps.demos
        : myDemos;
    const scopedLeadsSource = filterUid
      ? workspace.leads.filter((l) => l.assignedTo === filterUid)
      : isCeoScope
        ? workspace.leads
        : myLeads;

    const filterMembershipId = filterUid
      ? roleOps.staffDirectory.find((s) => s.userId === filterUid)?.membershipId ?? null
      : null;

    const scopedPointsSource = filterMembershipId
      ? roleOps.pointTransactions.filter(
          (tx) => tx.pointCategory === "Counsellor" && tx.membershipId === filterMembershipId,
        )
      : isCeoScope
        ? roleOps.pointTransactions.filter((tx) => tx.pointCategory === "Counsellor")
        : myCounsellorPointsLedger;

    const periodCalls = scopedCallsSource.filter((c) =>
      isDateWithin(c.interactionDate, reportBounds.startIso, reportBounds.endIso),
    );
    const connectedCalls = periodCalls.filter(
      (c) => c.outcome.trim().toLowerCase() === "connected",
    ).length;
    const notConnectedCalls = periodCalls.length - connectedCalls;

    const notesWritten = scopedNotesSource.filter((n) =>
      isDateWithin(n.interactionDate, reportBounds.startIso, reportBounds.endIso),
    ).length;

    const periodFollowups = scopedFollowupsSource.filter((f) =>
      isDateWithin(f.completedAt || f.scheduledDate || f.followupDate, reportBounds.startIso, reportBounds.endIso),
    );
    const followupsCompleted = new Set(
      periodFollowups.filter((f) => f.status === "Completed").map((f) => f.leadId),
    ).size;
    const pendingFollowups = new Set(
      periodFollowups.filter((f) => f.status === "Scheduled").map((f) => f.leadId),
    ).size;

    const periodDemos = scopedDemosSource.filter((d) =>
      isDateWithin(d.scheduledDate, reportBounds.startIso, reportBounds.endIso),
    );
    const uniquePeriodDemosCount = new Set(periodDemos.map((d) => d.leadId)).size;
    const demoCompleted = periodDemos.filter(
      (d) => d.status === "Completed" || d.status === "Attended",
    ).length;
    const periodLeads = scopedLeadsSource.filter((l) =>
      isDateWithin(l.enquiryDate || l.createdAt, reportBounds.startIso, reportBounds.endIso),
    );
    const admissionsWon = scopedLeadsSource.filter(
      (l) =>
        (l.status === "Converted" || l.stageName === "Admission") &&
        isDateWithin(l.updatedAt || l.enquiryDate || l.createdAt, reportBounds.startIso, reportBounds.endIso),
    ).length;
    const lostLeads = periodLeads.filter(
      (l) => l.status === "Lost" || l.stageName === "Lost",
    ).length;
    const periodPoints = scopedPointsSource
      .filter(
        (tx) =>
          (tx.status === "Approved" || tx.status === "Reversed") &&
          isDateWithin(tx.createdAt, reportBounds.startIso, reportBounds.endIso),
      )
      .reduce((acc, tx) => acc + tx.points, 0);

    const conversionRate =
      periodLeads.length > 0 ? Math.round((admissionsWon / periodLeads.length) * 100) : 0;

    return {
      totalCalls: periodCalls.length,
      connectedCalls,
      notConnectedCalls,
      notesWritten,
      followupsCompleted,
      pendingFollowups,
      demoBookings: uniquePeriodDemosCount,
      demoCompleted,
      admissionsWon,
      lostLeads,
      totalPoints: periodPoints,
      conversionRate,
    };
  }, [
    callLogs,
    currentRole,
    currentUserId,
    myCallLogs,
    myCounsellorPointsLedger,
    myDemos,
    myFollowups,
    myLeads,
    myNoteInteractions,
    noteInteractions,
    reportBounds.endIso,
    reportBounds.startIso,
    roleOps.demos,
    roleOps.pointTransactions,
    roleOps.staffDirectory,
    selectedReportStaffId,
    workspace.followups,
    workspace.leads,
  ]);

  const exportIndividualReport = useCallback(
    (format: "csv" | "xlsx") => {
      const headers = ["Metric", "Value", "Period"];
      const rangeLabel = reportBounds.label;
      const rows = [
        ["Calls Made", String(reportMetrics.totalCalls), rangeLabel],
        ["Connected Calls", String(reportMetrics.connectedCalls), rangeLabel],
        ["Notes Written", String(reportMetrics.notesWritten), rangeLabel],
        ["Follow-ups Done", String(reportMetrics.followupsCompleted), rangeLabel],
        ["Demos Booked", String(reportMetrics.demoBookings), rangeLabel],
        ["Admissions", String(reportMetrics.admissionsWon), rangeLabel],
        ["Conversion %", `${reportMetrics.conversionRate}%`, rangeLabel],
        ["Points Earned", String(reportMetrics.totalPoints), rangeLabel],
      ];

      if (format === "csv") {
        const csv = buildCsvDocument(headers, rows);
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `counsellor-report-${reportPreset}-${todayIso}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }

      const bytes = buildXlsxWorkbook("Academic Counsellor Report", [headers, ...rows]);
      const safeBytes = new Uint8Array(bytes);
      const blob = new Blob([safeBytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `counsellor-report-${reportPreset}-${todayIso}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    },
    [reportBounds.label, reportMetrics, reportPreset, todayIso],
  );

  return {
    session,
    workspace,
    roleOps,
    isLoading: wsLoading || roleOps.isLoading,
    error: wsError || roleOps.error || extError,
    todayIso,
    searchQuery,
    setSearchQuery,
    statusFilters,
    setStatusFilters,
    priorityFilter,
    setPriorityFilter,
    sourceFilter,
    setSourceFilter,
    leadDateFilter,
    setLeadDateFilter,
    hideLostLeads,
    setHideLostLeads,
    reportPreset,
    setReportPreset,
    reportCustomStart,
    setReportCustomStart,
    reportCustomEnd,
    setReportCustomEnd,
    selectedReportStaffId,
    setSelectedReportStaffId,
    reportStaffOptions,
    reportBounds,
    reportMetrics,
    scoreboardPeriod,
    setScoreboardPeriod,
    scoreboardEntries,
    scoreboardLoading,
    availableLeads,
    myLeads,
    filteredMyLeads,
    toCallLeads,
    toCallTodayLeads,
    overdueLeadIdSet,
    dueTodayLeadIdSet,
    stageSummary,
    myCallLogs,
    myFollowups,
    myDemos,
    demoReportsByDemoId,
    availableMentors,
    packages,
    admissions,
    myCounsellorPointsLedger,
    pointSummary,
    faqQuestions,
    overview,
    exportIndividualReport,
    refreshAll,
  };
}
