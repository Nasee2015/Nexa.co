import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  fetchAvailableUnassignedLeads,
  fetchCounsellorLeadingPointsScoreboard,
  fetchCrmAdmissionRecords,
  fetchCrmCallLogs,
  fetchCrmFaqQuestions,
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
  buildCounsellorReportSeries,
  buildCsvDocument,
  buildXlsxWorkbook,
  buildYesterdayTopPerformerSlides,
  collectActivityMonths,
  computeCounsellorDailyStats,
  computeCounsellorMonthlyRevenue,
  computeCounsellorOverallScoreboard,
  computeCounsellorOverviewMetricBuckets,
  computeCounsellorPeriodReport,
  computeCounsellorTodayCallSets,
  formatDate,
  getCurrentIstMonthKey,
  getIstDateOffsetIso,
  getIstMonthStartIso,
  getLeadCardStageSortOrder,
  getTodayIstIso,
  isDataSourceAccessibleToUser,
  isLeadClosedForCalling,
  isLeadInVacationStage,
  isLeadLostOrNotInterested,
  matchesLeadStatusFilter,
  normalizeErrorMessage,
  resolveCounsellorOverviewDateBounds,
  resolveLeadCanonicalStage,
  toIstDateIso,
  type CounsellorOverviewPeriodKey,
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

  // Overview period selector (Today | Week | Month | Year) & monthly revenue filter
  const [overviewPeriod, setOverviewPeriod] = useState<CounsellorOverviewPeriodKey>("today");
  const [revenueMonth, setRevenueMonth] = useState<string>(() => getCurrentIstMonthKey());

  // Reports state (Day | Week | Month | Total | Custom)
  const [reportPreset, setReportPreset] = useState<CounsellorReportPeriod>("day");
  const [reportCustomStart, setReportCustomStart] = useState(todayIso);
  const [reportCustomEnd, setReportCustomEnd] = useState(todayIso);
  const [selectedReportStaffId, setSelectedReportStaffId] = useState<string>("all");

  // Scoreboard state (Live | Yesterday | Week | Month)
  const [scoreboardPeriod, setScoreboardPeriod] = useState<CrmScoreboardPeriod>("live");
  const [scoreboardEntries, setScoreboardEntries] = useState<CrmScoreboardEntry[]>([]);
  const [loadedScoreboardKey, setLoadedScoreboardKey] = useState<string>("");
  const [yesterdayLeadingRows, setYesterdayLeadingRows] = useState<
    Awaited<ReturnType<typeof fetchCounsellorLeadingPointsScoreboard>>
  >([]);

  const [availableLeads, setAvailableLeads] = useState<CrmAvailableUnassignedLead[]>([]);
  const [callLogs, setCallLogs] = useState<CrmCallLogRecord[]>([]);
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
  const [searchParams] = useSearchParams();
  const requestedStaffId = searchParams.get("staffId")?.trim() || null;
  const isInspectingStaff = Boolean(currentRole === "ceo" && requestedStaffId);
  const inspectedStaff = useMemo(
    () =>
      isInspectingStaff && requestedStaffId
        ? roleOps.staffDirectory.find((s) => s.userId === requestedStaffId) ?? null
        : null,
    [isInspectingStaff, requestedStaffId, roleOps.staffDirectory],
  );
  const effectiveUserId = isInspectingStaff ? requestedStaffId : currentUserId;
  const isCounsellorScoped = currentRole === "academic_counsellor" || isInspectingStaff;

  const refreshAll = useCallback(() => {
    refreshWs();
    roleOps.refresh();
    setReloadTick((prev) => prev + 1);
  }, [refreshWs, roleOps]);

  useEffect(() => {
    if (!companyId || !session) return;

    let cancelled = false;
    Promise.all([
      fetchAvailableUnassignedLeads(companyId, 5000),
      fetchCrmCallLogs(companyId, workspace.employees),
      fetchDemoReports(companyId),
      fetchCrmPackages(companyId),
      fetchCrmAdmissionRecords(companyId, workspace.employees),
      fetchCrmFaqQuestions(companyId, workspace.employees),
      fetchCrmLeadAssignments(
        companyId,
        isCounsellorScoped ? effectiveUserId : undefined,
      ),
    ])
      .then(([avail, calls, reps, pkgs, adms, qs, assigns]) => {
        if (cancelled) return;
        setAvailableLeads(avail);
        setCallLogs(calls);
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
  }, [companyId, effectiveUserId, isCounsellorScoped, reloadTick, session, workspace.employees]);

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

  useEffect(() => {
    if (!companyId || !session) return;
    let cancelled = false;
    const yesterdayIso = getIstDateOffsetIso(-1);
    fetchCounsellorLeadingPointsScoreboard(companyId, yesterdayIso, yesterdayIso, "call_connected")
      .then((rows) => {
        if (!cancelled) {
          setYesterdayLeadingRows(rows);
        }
      })
      .catch(() => {
        // Fallback handled in yesterdayTopSlides memo
      });
    return () => {
      cancelled = true;
    };
  }, [companyId, reloadTick, session]);

  const yesterdayTopSlides = useMemo(() => {
    if (yesterdayLeadingRows.length > 0) {
      return buildYesterdayTopPerformerSlides(yesterdayLeadingRows);
    }
    const yesterdayIso = getIstDateOffsetIso(-1);
    const activeCounsellors = roleOps.staffDirectory.filter(
      (s) => s.accountStatus === "active" && s.role === "academic_counsellor",
    );
    const fallbackRows = computeCounsellorOverallScoreboard({
      startIso: yesterdayIso,
      endIso: yesterdayIso,
      staffDirectory: activeCounsellors,
      leads: workspace.leads,
      callLogs,
      demos: roleOps.demos,
      admissions,
      criterion: "call_connected",
    });
    return buildYesterdayTopPerformerSlides(fallbackRows);
  }, [
    admissions,
    callLogs,
    roleOps.demos,
    roleOps.staffDirectory,
    workspace.leads,
    yesterdayLeadingRows,
  ]);

  const alreadyAdmissionLeadIdSet = useMemo(
    () =>
      new Set(
        workspace.leads
          .filter((l) => resolveLeadCanonicalStage(l) === "Already Admission Done")
          .map((l) => l.id),
      ),
    [workspace.leads],
  );

  const myLeads: CrmLeadRecord[] = useMemo(() => {
    const raw =
      isCounsellorScoped && effectiveUserId
        ? workspace.leads.filter(
            (l) => l.assignedTo === effectiveUserId && !alreadyAdmissionLeadIdSet.has(l.id),
          )
        : workspace.leads.filter((l) => !alreadyAdmissionLeadIdSet.has(l.id));

    return [...raw].sort((a, b) =>
      (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt),
    );
  }, [alreadyAdmissionLeadIdSet, effectiveUserId, isCounsellorScoped, workspace.leads]);

  const validAdmissions = useMemo(
    () => admissions.filter((a) => !alreadyAdmissionLeadIdSet.has(a.leadId)),
    [admissions, alreadyAdmissionLeadIdSet],
  );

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
    }).sort((a, b) => {
      const sr = getLeadCardStageSortOrder(a) - getLeadCardStageSortOrder(b);
      if (sr !== 0) return sr;
      return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
    });
  }, [hideLostLeads, leadDateFilter, myLeads, priorityFilter, searchQuery, sourceFilter, statusFilters]);

  const myCallLogs = useMemo(
    () =>
      effectiveUserId && isCounsellorScoped
        ? callLogs.filter((c) => c.employeeId === effectiveUserId)
        : callLogs,
    [callLogs, effectiveUserId, isCounsellorScoped],
  );

  const myFollowups = useMemo(
    () =>
      effectiveUserId && isCounsellorScoped
        ? workspace.followups.filter((f) => f.assignedTo === effectiveUserId)
        : workspace.followups,
    [effectiveUserId, isCounsellorScoped, workspace.followups],
  );

  const closedLeadIdSet = useMemo(
    () => new Set(myLeads.filter((l) => isLeadClosedForCalling(l)).map((l) => l.id)),
    [myLeads],
  );

  const myVacationLeads = useMemo(
    () => myLeads.filter((l) => isLeadInVacationStage(l)),
    [myLeads],
  );

  // Determine overdue, due-today & Today Calls cleanly in Asia/Kolkata IST:
  // excludes closed/vacation/stuck leads from follow-up overdue alerts and ignores stale left-over dates
  const todayCallSets = useMemo(
    () =>
      computeCounsellorTodayCallSets({
        todayIso,
        leads: myLeads,
        followups: myFollowups,
      }),
    [myFollowups, myLeads, todayIso],
  );
  const overdueLeadIdSet = todayCallSets.overdueLeadIdSet;
  const dueTodayLeadIdSet = todayCallSets.dueTodayLeadIdSet;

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
        const stageRankDiff = getLeadCardStageSortOrder(a) - getLeadCardStageSortOrder(b);
        if (stageRankDiff !== 0) return stageRankDiff;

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

  const toCallTodayLeads = useMemo(
    () => toCallLeads.filter((l) => todayCallSets.toCallTodayIds.has(l.id)),
    [toCallLeads, todayCallSets.toCallTodayIds],
  );

  const targetCounsellorName = inspectedStaff?.fullName ?? session?.fullName;
  const targetMembershipId = inspectedStaff?.membershipId ?? session?.membershipId;

  const myCounsellorPointsLedger: CrmPointTransactionRecord[] = useMemo(
    () =>
      roleOps.pointTransactions.filter(
        (tx) =>
          tx.pointCategory === "Counsellor" &&
          (!effectiveUserId ||
            tx.staffName === targetCounsellorName ||
            (targetMembershipId ? tx.membershipId === targetMembershipId : false)),
      ),
    [effectiveUserId, roleOps.pointTransactions, targetCounsellorName, targetMembershipId],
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

    const rankIdx = roleOps.leaderboard.findIndex((e) => e.userId === effectiveUserId);
    const myRank = rankIdx >= 0 ? `#${rankIdx + 1}` : "Unranked";
    const entry = roleOps.leaderboard.find((e) => e.userId === effectiveUserId);

    return {
      todayPoints,
      weeklyPoints,
      monthlyPoints,
      totalPoints: entry?.counsellorPoints ?? totalPoints,
      myRank,
    };
  }, [effectiveUserId, myCounsellorPointsLedger, roleOps.leaderboard, todayIso]);

  const demoReportsByDemoId = useMemo(
    () => new Map(demoReports.map((r) => [r.demoId, r])),
    [demoReports],
  );

  const myDemos = useMemo(
    () =>
      effectiveUserId && isCounsellorScoped
        ? roleOps.demos.filter((d) => d.counsellorId === effectiveUserId)
        : roleOps.demos,
    [effectiveUserId, isCounsellorScoped, roleOps.demos],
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
      myFollowups
        .filter((f) => f.status === "Scheduled" && !closedLeadIdSet.has(f.leadId))
        .map((f) => f.leadId),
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
    const vacationCount = myVacationLeads.length;

    const scopedTodayAdmissions =
      effectiveUserId && isCounsellorScoped
        ? validAdmissions.filter((a) => a.counsellorId === effectiveUserId)
        : validAdmissions;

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
      vacationCount,
      myTotalPoints: pointSummary.totalPoints,
      todayAssignedData: dailyStats.todayAssignedData,
      attemptedCallsToday: dailyStats.attemptedCallsToday,
      connectedLeadsToday: dailyStats.connectedLeadsToday,
      pendingCallsTodayAssigned: dailyStats.pendingCallsTodayAssigned,
      processingStageCount: dailyStats.processingStageCount,
      stuckStageCount: dailyStats.stuckStageCount,
      demoConvertedToday: dailyStats.demoConvertedToday,
      admissionsThisMonth: dailyStats.admissionsThisMonth,
      todayReportSummary: {
        dateLabel: formatDate(todayIso),
        counsellorName: inspectedStaff?.fullName ?? session?.fullName ?? "Academic Counsellor",
        todayAssignedData: dailyStats.todayAssignedData,
        attemptedCallsToday: dailyStats.attemptedCallsToday,
        connectedLeadsToday: dailyStats.connectedLeadsToday,
        pendingCallsTodayAssigned: dailyStats.pendingCallsTodayAssigned,
        processingStageCount: dailyStats.processingStageCount,
        stuckStageCount: dailyStats.stuckStageCount,
        demoConvertedToday: dailyStats.demoConvertedToday,
        admissionsThisMonth: dailyStats.admissionsThisMonth,
      },
    };
  }, [
    closedLeadIdSet,
    dueTodayLeadIdSet.size,
    effectiveUserId,
    inspectedStaff?.fullName,
    isCounsellorScoped,
    leadAssignments,
    myCallLogs,
    myDemos,
    myFollowups,
    myLeads,
    myVacationLeads.length,
    overdueLeadIdSet.size,
    pointSummary.totalPoints,
    session?.fullName,
    todayIso,
    validAdmissions,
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

  const reportData = useMemo(() => {
    const isCeoScope = (currentRole === "ceo" || currentRole === "marketing_manager") && !isInspectingStaff;
    const filterUid = isCeoScope
      ? selectedReportStaffId !== "all"
        ? selectedReportStaffId
        : null
      : effectiveUserId;

    const scopedCallsSource = filterUid
      ? callLogs.filter((c) => c.employeeId === filterUid)
      : isCeoScope
        ? callLogs
        : myCallLogs;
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
    const scopedAssignmentsSource = filterUid
      ? leadAssignments.filter((a) => a.assignedTo === filterUid)
      : leadAssignments;
    const scopedAdmissionsSource = filterUid
      ? validAdmissions.filter((a) => a.counsellorId === filterUid)
      : isCeoScope
        ? validAdmissions
        : validAdmissions.filter((a) => !effectiveUserId || a.counsellorId === effectiveUserId);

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

    const periodPoints = scopedPointsSource
      .filter(
        (tx) =>
          (tx.status === "Approved" || tx.status === "Reversed") &&
          isDateWithin(tx.createdAt, reportBounds.startIso, reportBounds.endIso),
      )
      .reduce((acc, tx) => acc + tx.points, 0);

    const series = buildCounsellorReportSeries({
      preset: reportPreset,
      startIso: reportBounds.startIso,
      endIso: reportBounds.endIso,
      leads: scopedLeadsSource,
      assignments: scopedAssignmentsSource,
      callLogs: scopedCallsSource,
      demos: scopedDemosSource,
      admissions: scopedAdmissionsSource,
    });

    const todaySummary = computeCounsellorPeriodReport({
      startIso: todayIso,
      endIso: todayIso,
      leads: scopedLeadsSource,
      assignments: scopedAssignmentsSource,
      callLogs: scopedCallsSource,
      demos: scopedDemosSource,
      admissions: scopedAdmissionsSource,
    });
    const weekSummary = computeCounsellorPeriodReport({
      startIso: getIstDateOffsetIso(-6),
      endIso: todayIso,
      leads: scopedLeadsSource,
      assignments: scopedAssignmentsSource,
      callLogs: scopedCallsSource,
      demos: scopedDemosSource,
      admissions: scopedAdmissionsSource,
    });
    const monthSummary = computeCounsellorPeriodReport({
      startIso: getIstMonthStartIso(),
      endIso: todayIso,
      leads: scopedLeadsSource,
      assignments: scopedAssignmentsSource,
      callLogs: scopedCallsSource,
      demos: scopedDemosSource,
      admissions: scopedAdmissionsSource,
    });

    return {
      metrics: {
        ...series.metrics,
        totalPoints: periodPoints,
      },
      series,
      comparison: {
        today: todaySummary,
        week: weekSummary,
        month: monthSummary,
      },
    };
  }, [
    callLogs,
    currentRole,
    effectiveUserId,
    isInspectingStaff,
    leadAssignments,
    myCallLogs,
    myCounsellorPointsLedger,
    myDemos,
    myLeads,
    reportBounds.endIso,
    reportBounds.startIso,
    reportPreset,
    roleOps.demos,
    roleOps.pointTransactions,
    roleOps.staffDirectory,
    selectedReportStaffId,
    todayIso,
    validAdmissions,
    workspace.leads,
  ]);

  const overviewMetricBuckets = useMemo(() => {
    const scopedAdmissions =
      effectiveUserId && isCounsellorScoped
        ? validAdmissions.filter((a) => a.counsellorId === effectiveUserId)
        : validAdmissions;
    return computeCounsellorOverviewMetricBuckets({
      period: overviewPeriod,
      todayIso,
      weekStartIso: getIstDateOffsetIso(-6),
      monthStartIso: getIstMonthStartIso(),
      leads: myLeads,
      assignments: leadAssignments,
      callLogs: myCallLogs,
      demos: myDemos,
      admissions: scopedAdmissions,
    });
  }, [
    effectiveUserId,
    isCounsellorScoped,
    leadAssignments,
    myCallLogs,
    myDemos,
    myLeads,
    overviewPeriod,
    todayIso,
    validAdmissions,
  ]);

  const overviewGraphData = useMemo(() => {
    const bounds = resolveCounsellorOverviewDateBounds(
      overviewPeriod,
      todayIso,
      getIstDateOffsetIso(-6),
      getIstMonthStartIso(),
    );
    const chartPreset: CounsellorReportPeriod =
      overviewPeriod === "today"
        ? "day"
        : overviewPeriod === "week"
          ? "week"
          : overviewPeriod === "month"
            ? "month"
            : "total";
    const scopedAdmissions =
      effectiveUserId && isCounsellorScoped
        ? validAdmissions.filter((a) => a.counsellorId === effectiveUserId)
        : validAdmissions;
    const series = buildCounsellorReportSeries({
      preset: chartPreset,
      startIso: bounds.startIso,
      endIso: bounds.endIso,
      leads: myLeads,
      assignments: leadAssignments,
      callLogs: myCallLogs,
      demos: myDemos,
      admissions: scopedAdmissions,
    });
    return {
      preset: chartPreset,
      startIso: bounds.startIso,
      endIso: bounds.endIso,
      series,
    };
  }, [
    effectiveUserId,
    isCounsellorScoped,
    leadAssignments,
    myCallLogs,
    myDemos,
    myLeads,
    overviewPeriod,
    todayIso,
    validAdmissions,
  ]);

  const revenueMonthOptions = useMemo(() => {
    const currentMonth = getCurrentIstMonthKey();
    const discovered = collectActivityMonths({
      leads: myLeads,
      followups: myFollowups,
      callLogs: myCallLogs,
      demos: myDemos,
      admissions:
        effectiveUserId && isCounsellorScoped
          ? validAdmissions.filter((a) => a.counsellorId === effectiveUserId)
          : validAdmissions,
    });
    return Array.from(new Set([currentMonth, ...discovered])).sort((a, b) =>
      b.localeCompare(a),
    );
  }, [effectiveUserId, isCounsellorScoped, myCallLogs, myDemos, myFollowups, myLeads, validAdmissions]);

  const revenueSummary = useMemo(() => {
    const scopedAdmissions =
      effectiveUserId && isCounsellorScoped
        ? validAdmissions.filter((a) => a.counsellorId === effectiveUserId)
        : validAdmissions;
    return computeCounsellorMonthlyRevenue({
      monthKey: revenueMonth,
      todayIso,
      leads: myLeads,
      callLogs: myCallLogs,
      admissions: scopedAdmissions,
    });
  }, [effectiveUserId, isCounsellorScoped, myCallLogs, myLeads, revenueMonth, todayIso, validAdmissions]);

  const exportIndividualReport = useCallback(
    (format: "csv" | "xlsx") => {
      const headers = ["Metric", "Value", "Period"];
      const rangeLabel = reportBounds.label;
      const m = reportData.metrics;
      const rows = [
        ["Total Assigned Leads", String(m.assignedLeads), rangeLabel],
        ["Attempted Calls", String(m.attemptedCalls), rangeLabel],
        ["Total Connected Leads", String(m.connectedLeads), rangeLabel],
        ["Processing Stage Data", String(m.processingLeads), rangeLabel],
        ["Stuck Stage Data", String(m.stuckLeads), rangeLabel],
        ["Demo Booked Count", String(m.demosBooked), rangeLabel],
        ["Total Admissions", String(m.admissions), rangeLabel],
        ["Processing Stage Leads Base", String(m.processingStageBase), rangeLabel],
        ["Conversion % (Processing -> Admission)", `${m.conversionRate}%`, rangeLabel],
        ["Points Earned", String(m.totalPoints), rangeLabel],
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
    [reportBounds.label, reportData.metrics, reportPreset, todayIso],
  );

  const sourceByNameLower = useMemo(() => {
    const map = new Map<string, (typeof workspace.sources)[number]>();
    for (const s of workspace.sources) {
      map.set(s.name.trim().toLowerCase(), s);
    }
    return map;
  }, [workspace.sources]);

  const accessibleAvailableLeads = useMemo(() => {
    if (!isCounsellorScoped) return availableLeads;
    return availableLeads.filter((l) => {
      const matchedSource = sourceByNameLower.get((l.sourceName ?? "").trim().toLowerCase());
      return isDataSourceAccessibleToUser(matchedSource, effectiveUserId, "academic_counsellor");
    });
  }, [availableLeads, effectiveUserId, isCounsellorScoped, sourceByNameLower]);

  return {
    session,
    effectiveUserId,
    inspectedStaff,
    isInspectingStaff,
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
    reportMetrics: reportData.metrics,
    reportSeries: reportData.series,
    reportComparison: reportData.comparison,
    overviewPeriod,
    setOverviewPeriod,
    overviewMetricBuckets,
    overviewGraphData,
    revenueMonth,
    setRevenueMonth,
    revenueMonthOptions,
    revenueSummary,
    scoreboardPeriod,
    setScoreboardPeriod,
    scoreboardEntries,
    scoreboardLoading,
    yesterdayTopSlides,
    availableLeads: accessibleAvailableLeads,
    myLeads,
    myVacationLeads,
    filteredMyLeads,
    toCallLeads,
    toCallTodayLeads,
    overdueLeadIdSet,
    dueTodayLeadIdSet,
    followupDateByLeadId: todayCallSets.followupDateByLeadId,
    stageSummary,
    myCallLogs,
    myFollowups,
    myDemos,
    demoReportsByDemoId,
    availableMentors,
    packages,
    admissions: validAdmissions,
    myCounsellorPointsLedger,
    pointSummary,
    faqQuestions,
    overview,
    exportIndividualReport,
    refreshAll,
  };
}
