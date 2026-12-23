import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  fetchAvailableDemoBookedStudents,
  fetchDemoMentorLeaderboard,
  fetchDemoReports,
  fetchDemoStatusHistory,
} from "@/services";
import type {
  CrmAvailableDemoBookedStudent,
  CrmDemoBookingRecord,
  CrmDemoMentorLeaderboardEntry,
  CrmDemoReportRecord,
  CrmDemoStatusHistoryRecord,
  CrmPointTransactionRecord,
  DemoLeaderboardPeriod,
  MarketingDateFilterPreset,
} from "@/types";
import { getTodayIstIso, normalizeErrorMessage, toIstDateIso } from "@/utils";
import { useAuth } from "./use-auth";
import { useCrmRoleOperations } from "./use-crm-role-data";
import { useCrmWorkspace } from "./use-crm";
import { resolveMarketingDateBounds } from "./use-marketing-head";

function isDateWithin(value: string | null | undefined, startIso: string, endIso: string): boolean {
  if (!value) return false;
  const part = toIstDateIso(value);
  return Boolean(part) && part >= startIso && part <= endIso;
}

export function useDemoMentorData() {
  const { session } = useAuth();
  const { workspace, isLoading: wsLoading, error: wsError, refresh: refreshWs } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);

  const [todayIso] = useState(() => getTodayIstIso());
  const [selectedPreset, setSelectedPreset] = useState<MarketingDateFilterPreset>("this_month");
  const [customStartDate, setCustomStartDate] = useState<string>(todayIso);
  const [customEndDate, setCustomEndDate] = useState<string>(todayIso);

  const [leaderboardPeriod, setLeaderboardPeriod] = useState<DemoLeaderboardPeriod>("all_time");
  const [reports, setReports] = useState<CrmDemoReportRecord[]>([]);
  const [statusHistory, setStatusHistory] = useState<CrmDemoStatusHistoryRecord[]>([]);
  const [mentorLeaderboard, setMentorLeaderboard] = useState<CrmDemoMentorLeaderboardEntry[]>([]);
  const [availableDemoStudents, setAvailableDemoStudents] = useState<
    CrmAvailableDemoBookedStudent[]
  >([]);
  const [extError, setExtError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const companyId = workspace.companyId;
  const currentUserId = session?.userId ?? null;
  const currentRole = session?.role ?? "demo_mentor";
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
  const effectiveMentorId = isInspectingStaff ? requestedStaffId : currentUserId;

  const refreshAll = useCallback(() => {
    refreshWs();
    roleOps.refresh();
    setReloadTick((prev) => prev + 1);
  }, [refreshWs, roleOps]);

  useEffect(() => {
    if (!companyId || !session) return;

    let cancelled = false;
    Promise.all([
      fetchDemoReports(companyId),
      fetchDemoStatusHistory(companyId),
      fetchDemoMentorLeaderboard(companyId, leaderboardPeriod),
      fetchAvailableDemoBookedStudents(companyId, 50),
    ])
      .then(([reps, hist, lb, availDemos]) => {
        if (cancelled) return;
        setReports(reps);
        setStatusHistory(hist);
        setMentorLeaderboard(lb);
        setAvailableDemoStudents(availDemos);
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
  }, [companyId, leaderboardPeriod, reloadTick, session]);

  const dateBounds = useMemo(
    () => resolveMarketingDateBounds(selectedPreset, todayIso, customStartDate, customEndDate),
    [customEndDate, customStartDate, selectedPreset, todayIso],
  );

  // Scoped strictly to logged-in Demo Mentor (or CEO inspecting a specific mentor)
  const myDemos: CrmDemoBookingRecord[] = useMemo(() => {
    if ((currentRole === "demo_mentor" || isInspectingStaff) && effectiveMentorId) {
      return roleOps.demos.filter((d) => d.mentorId === effectiveMentorId);
    }
    return roleOps.demos;
  }, [currentRole, effectiveMentorId, isInspectingStaff, roleOps.demos]);

  const filteredDemos = useMemo(
    () =>
      myDemos.filter((d) =>
        isDateWithin(d.scheduledDate, dateBounds.startIso, dateBounds.endIso),
      ),
    [dateBounds.endIso, dateBounds.startIso, myDemos],
  );

  const reportByDemoId = useMemo(
    () => new Map(reports.map((r) => [r.demoId, r])),
    [reports],
  );

  const myMentorPointsLedger: CrmPointTransactionRecord[] = useMemo(
    () =>
      roleOps.pointTransactions.filter(
        (tx) =>
          tx.pointCategory === "DemoMentor" &&
          (!effectiveMentorId || tx.mentorId === effectiveMentorId),
      ),
    [effectiveMentorId, roleOps.pointTransactions],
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
    let admissionsWon = 0;

    for (const tx of myMentorPointsLedger) {
      if (tx.status !== "Approved" && tx.status !== "Reversed") continue;
      totalPoints += tx.points;
      const d = toIstDateIso(tx.createdAt);
      if (d === todayIso) todayPoints += tx.points;
      if (d >= weekAgoIso) weeklyPoints += tx.points;
      if (d >= monthStartIso) monthlyPoints += tx.points;
      if (tx.transactionType === "Earned" && tx.status === "Approved") {
        admissionsWon += 1;
      }
    }

    return {
      todayPoints,
      weeklyPoints,
      monthlyPoints,
      totalPoints,
      admissionsWon,
    };
  }, [myMentorPointsLedger, todayIso]);

  const myRank = useMemo(() => {
    if (!effectiveMentorId) return "Unranked";
    const match = mentorLeaderboard.find((e) => e.userId === effectiveMentorId);
    return match ? `#${match.rank}` : "Unranked";
  }, [effectiveMentorId, mentorLeaderboard]);

  const scheduleBuckets = useMemo(
    () => ({
      today: myDemos.filter((d) => d.scheduledDate === todayIso),
      upcoming: myDemos.filter(
        (d) =>
          d.scheduledDate > todayIso &&
          (d.status === "Not Started" || d.status === "Scheduled" || d.status === "Rescheduled"),
      ),
      completed: myDemos.filter((d) => d.status === "Completed" || d.status === "Attended"),
      rescheduled: myDemos.filter((d) => d.status === "Rescheduled"),
      cancelled: myDemos.filter(
        (d) =>
          d.status === "Cancelled" ||
          d.status === "Student Absent" ||
          d.status === "No Show",
      ),
    }),
    [myDemos, todayIso],
  );

  const overview = useMemo(
    () => ({
      totalAssigned: filteredDemos.length,
      todaysDemos: scheduleBuckets.today.length,
      upcomingDemos: scheduleBuckets.upcoming.length,
      completedDemos: filteredDemos.filter(
        (d) => d.status === "Completed" || d.status === "Attended",
      ).length,
      pendingReports: filteredDemos.filter(
        (d) =>
          (d.status === "Completed" || d.status === "Attended" || d.status === "In Progress") &&
          !d.hasReport,
      ).length,
      admissionsWon: pointSummary.admissionsWon,
      totalPoints: pointSummary.totalPoints,
    }),
    [filteredDemos, pointSummary.admissionsWon, pointSummary.totalPoints, scheduleBuckets.today.length, scheduleBuckets.upcoming.length],
  );

  return {
    session,
    inspectedStaff,
    isInspectingStaff,
    workspace,
    isLoading: wsLoading || roleOps.isLoading,
    error: wsError || roleOps.error || extError,
    todayIso,
    datePreset: selectedPreset,
    setDatePreset: setSelectedPreset,
    customStartDate,
    setCustomStartDate,
    customEndDate,
    setCustomEndDate,
    dateBounds,
    myDemos,
    availableDemoStudents,
    filteredDemos,
    scheduleBuckets,
    overview,
    reports,
    reportByDemoId,
    statusHistory,
    pointSummary,
    myMentorPointsLedger,
    leaderboardPeriod,
    setLeaderboardPeriod,
    mentorLeaderboard,
    myRank,
    refreshAll,
  };
}
