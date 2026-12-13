import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchAvailableUnassignedLeads,
  fetchCrmAdmissionRecords,
  fetchCrmCallLogs,
  fetchCrmFaqQuestions,
  fetchCrmPackages,
  fetchDemoReports,
} from "@/services";
import type {
  CrmAdmissionRecord,
  CrmAvailableUnassignedLead,
  CrmCallLogRecord,
  CrmDemoReportRecord,
  CrmFaqQuestionRecord,
  CrmLeadRecord,
  CrmPackageOption,
  CrmPointTransactionRecord,
  MarketingDateFilterPreset,
} from "@/types";
import { buildCsvDocument, buildXlsxWorkbook, normalizeErrorMessage } from "@/utils";
import { useAuth } from "./use-auth";
import { useCrmRoleOperations } from "./use-crm-role-data";
import { useCrmWorkspace } from "./use-crm";
import { resolveMarketingDateBounds } from "./use-marketing-head";

const PRIORITY_WEIGHT: Record<string, number> = {
  HOT: 4,
  URGENT: 4,
  WARM: 3,
  HIGH: 3,
  NORMAL: 2,
  MEDIUM: 2,
  COLD: 1,
  LOW: 1,
};

function priorityWeight(priority: string | undefined): number {
  return PRIORITY_WEIGHT[(priority ?? "NORMAL").trim().toUpperCase()] ?? 2;
}

function isDateWithin(val: string | null | undefined, startIso: string, endIso: string): boolean {
  if (!val) return false;
  const part = val.slice(0, 10);
  return part >= startIso && part <= endIso;
}

export function useCounsellorData() {
  const { session } = useAuth();
  const { workspace, isLoading: wsLoading, error: wsError, refresh: refreshWs } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);

  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10));

  // My Leads filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [leadDateFilter, setLeadDateFilter] = useState("");
  const [hideLostLeads, setHideLostLeads] = useState(true);

  // Report date range filters
  const [reportPreset, setReportPreset] = useState<MarketingDateFilterPreset>("this_month");
  const [reportCustomStart, setReportCustomStart] = useState(todayIso);
  const [reportCustomEnd, setReportCustomEnd] = useState(todayIso);

  const [availableLeads, setAvailableLeads] = useState<CrmAvailableUnassignedLead[]>([]);
  const [callLogs, setCallLogs] = useState<CrmCallLogRecord[]>([]);
  const [demoReports, setDemoReports] = useState<CrmDemoReportRecord[]>([]);
  const [packages, setPackages] = useState<CrmPackageOption[]>([]);
  const [admissions, setAdmissions] = useState<CrmAdmissionRecord[]>([]);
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
      fetchDemoReports(companyId),
      fetchCrmPackages(companyId),
      fetchCrmAdmissionRecords(companyId, workspace.employees),
      fetchCrmFaqQuestions(companyId, workspace.employees),
    ])
      .then(([avail, calls, reps, pkgs, adms, qs]) => {
        if (cancelled) return;
        setAvailableLeads(avail);
        setCallLogs(calls);
        setDemoReports(reps);
        setPackages(pkgs);
        setAdmissions(adms);
        setFaqQuestions(qs);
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
  }, [companyId, reloadTick, session, workspace.employees]);

  const myLeads: CrmLeadRecord[] = useMemo(() => {
    const raw =
      currentRole === "academic_counsellor" && currentUserId
        ? workspace.leads.filter((l) => l.assignedTo === currentUserId)
        : workspace.leads;

    return [...raw].sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  }, [currentRole, currentUserId, workspace.leads]);

  const filteredMyLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return myLeads.filter((l) => {
      const isLost = l.status === "Lost" || l.stageName === "Lost";
      if (hideLostLeads && isLost && statusFilter !== "Lost") return false;
      if (statusFilter !== "all") {
        const normalizedStage = l.stageName.toLowerCase();
        if (statusFilter === "Admission Won") {
          if (l.status !== "Converted" && normalizedStage !== "admission") return false;
        } else if (statusFilter === "Demo Scheduled") {
          if (normalizedStage !== "demo booked" && normalizedStage !== "demo scheduled") return false;
        } else if (statusFilter === "To Demo") {
          if (normalizedStage !== "to demo" && normalizedStage !== "demo booked") return false;
        } else if (l.stageName !== statusFilter) {
          return false;
        }
      }
      if (priorityFilter !== "all" && l.priority.toUpperCase() !== priorityFilter.toUpperCase()) {
        return false;
      }
      if (sourceFilter !== "all" && l.sourceName !== sourceFilter) return false;
      if (leadDateFilter && l.enquiryDate !== leadDateFilter && l.createdAt.slice(0, 10) !== leadDateFilter) {
        return false;
      }
      if (q) {
        const hay = `${l.leadName} ${l.parentName} ${l.studentName} ${l.primaryPhone} ${l.courseInterested}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [hideLostLeads, leadDateFilter, myLeads, priorityFilter, searchQuery, sourceFilter, statusFilter]);

  const toCallLeads = useMemo(() => {
    return myLeads
      .filter((l) => {
        const isClosed =
          l.status === "Lost" ||
          l.status === "Converted" ||
          l.stageName === "Lost" ||
          l.stageName === "Admission";
        if (isClosed) return false;
        if (priorityFilter !== "all" && l.priority.toUpperCase() !== priorityFilter.toUpperCase()) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const pw = priorityWeight(b.priority) - priorityWeight(a.priority);
        if (pw !== 0) return pw;
        return (a.nextFollowupDate || "9999-12-31").localeCompare(
          b.nextFollowupDate || "9999-12-31",
        );
      });
  }, [myLeads, priorityFilter]);

  const myCallLogs = useMemo(
    () =>
      currentUserId && currentRole === "academic_counsellor"
        ? callLogs.filter((c) => c.employeeId === currentUserId)
        : callLogs,
    [callLogs, currentRole, currentUserId],
  );

  const myFollowups = useMemo(
    () =>
      currentUserId && currentRole === "academic_counsellor"
        ? workspace.followups.filter((f) => f.assignedTo === currentUserId)
        : workspace.followups,
    [currentRole, currentUserId, workspace.followups],
  );

  const myCounsellorPointsLedger: CrmPointTransactionRecord[] = useMemo(
    () =>
      roleOps.pointTransactions.filter(
        (tx) =>
          tx.pointCategory === "Counsellor" &&
          (!currentUserId || tx.staffName === session?.fullName || tx.membershipId === session?.membershipId),
      ),
    [currentUserId, roleOps.pointTransactions, session?.fullName, session?.membershipId],
  );

  const pointSummary = useMemo(() => {
    const todayDate = new Date(`${todayIso}T00:00:00Z`);
    const weekAgo = new Date(todayDate);
    weekAgo.setUTCDate(weekAgo.getUTCDate() - 6);
    const weekAgoIso = weekAgo.toISOString().slice(0, 10);

    const monthStart = new Date(todayDate);
    monthStart.setUTCDate(1);
    const monthStartIso = monthStart.toISOString().slice(0, 10);

    let todayPoints = 0;
    let weeklyPoints = 0;
    let monthlyPoints = 0;
    let totalPoints = 0;

    for (const tx of myCounsellorPointsLedger) {
      if (tx.status !== "Approved" && tx.status !== "Reversed") continue;
      totalPoints += tx.points;
      const d = tx.createdAt.slice(0, 10);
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
    () => roleOps.staffDirectory.filter((s) => s.role === "demo_mentor" && s.accountStatus === "active"),
    [roleOps.staffDirectory],
  );

  const overview = useMemo(() => {
    const newLeads = myLeads.filter((l) => l.stageName === "New Enquiry").length;
    const todaysCalls = myCallLogs.filter((c) => c.interactionDate.slice(0, 10) === todayIso).length;
    const connectedCalls = myCallLogs.filter(
      (c) => c.outcome.trim().toLowerCase() === "connected",
    ).length;
    const pendingFollowups = myFollowups.filter((f) => f.status === "Scheduled").length;
    const demoBookings = myDemos.length;
    const demoCompleted = myDemos.filter(
      (d) => d.status === "Completed" || d.status === "Attended",
    ).length;
    const admissionWon = myLeads.filter(
      (l) => l.status === "Converted" || l.stageName === "Admission",
    ).length;
    const lostLeads = myLeads.filter((l) => l.status === "Lost" || l.stageName === "Lost").length;

    return {
      myTotalLeads: myLeads.length,
      newLeads,
      todaysCalls,
      connectedCalls,
      pendingFollowups,
      demoBookings,
      demoCompleted,
      admissionWon,
      lostLeads,
      myTotalPoints: pointSummary.totalPoints,
    };
  }, [myCallLogs, myDemos, myFollowups, myLeads, pointSummary.totalPoints, todayIso]);

  const reportBounds = useMemo(
    () => resolveMarketingDateBounds(reportPreset, todayIso, reportCustomStart, reportCustomEnd),
    [reportCustomEnd, reportCustomStart, reportPreset, todayIso],
  );

  const reportMetrics = useMemo(() => {
    const periodCalls = myCallLogs.filter((c) =>
      isDateWithin(c.interactionDate, reportBounds.startIso, reportBounds.endIso),
    );
    const connectedCalls = periodCalls.filter(
      (c) => c.outcome.trim().toLowerCase() === "connected",
    ).length;
    const notConnectedCalls = periodCalls.length - connectedCalls;
    const periodFollowups = myFollowups.filter((f) =>
      isDateWithin(f.followupDate, reportBounds.startIso, reportBounds.endIso),
    );
    const followupsCompleted = periodFollowups.filter((f) => f.status === "Completed").length;
    const pendingFollowups = periodFollowups.filter((f) => f.status === "Scheduled").length;
    const periodDemos = myDemos.filter((d) =>
      isDateWithin(d.scheduledDate, reportBounds.startIso, reportBounds.endIso),
    );
    const demoCompleted = periodDemos.filter(
      (d) => d.status === "Completed" || d.status === "Attended",
    ).length;
    const periodLeads = myLeads.filter((l) =>
      isDateWithin(l.enquiryDate || l.createdAt, reportBounds.startIso, reportBounds.endIso),
    );
    const admissionsWon = periodLeads.filter(
      (l) => l.status === "Converted" || l.stageName === "Admission",
    ).length;
    const lostLeads = periodLeads.filter(
      (l) => l.status === "Lost" || l.stageName === "Lost",
    ).length;
    const periodPoints = myCounsellorPointsLedger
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
      followupsCompleted,
      pendingFollowups,
      demoBookings: periodDemos.length,
      demoCompleted,
      admissionsWon,
      lostLeads,
      totalPoints: periodPoints,
      conversionRate,
    };
  }, [myCallLogs, myCounsellorPointsLedger, myDemos, myFollowups, myLeads, reportBounds.endIso, reportBounds.startIso]);

  const exportIndividualReport = useCallback(
    (format: "csv" | "xlsx") => {
      const headers = ["Metric", "Value", "Date Range"];
      const rangeLabel = `${reportBounds.startIso} to ${reportBounds.endIso}`;
      const rows = [
        ["Total Calls", String(reportMetrics.totalCalls), rangeLabel],
        ["Connected Calls", String(reportMetrics.connectedCalls), rangeLabel],
        ["Not Connected Calls", String(reportMetrics.notConnectedCalls), rangeLabel],
        ["Follow-ups Completed", String(reportMetrics.followupsCompleted), rangeLabel],
        ["Pending Follow-ups", String(reportMetrics.pendingFollowups), rangeLabel],
        ["Demo Bookings", String(reportMetrics.demoBookings), rangeLabel],
        ["Demo Completed", String(reportMetrics.demoCompleted), rangeLabel],
        ["Admissions Won", String(reportMetrics.admissionsWon), rangeLabel],
        ["Lost Leads", String(reportMetrics.lostLeads), rangeLabel],
        ["Total Points", String(reportMetrics.totalPoints), rangeLabel],
        ["Conversion Rate (%)", `${reportMetrics.conversionRate}%`, rangeLabel],
      ];

      if (format === "csv") {
        const csv = buildCsvDocument(headers, rows);
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `counsellor-report-${reportBounds.startIso}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        return;
      }

      const bytes = buildXlsxWorkbook("My Performance Report", [headers, ...rows]);
      const safeBytes = new Uint8Array(bytes);
      const blob = new Blob([safeBytes], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `counsellor-report-${reportBounds.startIso}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    },
    [reportBounds.endIso, reportBounds.startIso, reportMetrics],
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
    statusFilter,
    setStatusFilter,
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
    reportBounds,
    reportMetrics,
    availableLeads,
    myLeads,
    filteredMyLeads,
    toCallLeads,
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
