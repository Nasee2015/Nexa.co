import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchCrmWorkAssignments,
  fetchLeadCounsellors,
  fetchMarketingCampaignReports,
  fetchMarketingCampaigns,
  fetchMarketingTeamMembers,
} from "@/services";
import type {
  CrmLeadCounsellorRecord,
  CrmLeadRecord,
  CrmMarketingCampaignRecord,
  CrmMarketingCampaignReportRecord,
  CrmTeamMemberRecord,
  CrmWorkAssignmentRecord,
  MarketingDateFilterPreset,
  StaffAccountRecord,
} from "@/types";
import { getTodayIstIso, normalizeErrorMessage, toIstDateIso } from "@/utils";
import { useAuth } from "./use-auth";
import { useCrmRoleOperations } from "./use-crm-role-data";
import { useCrmWorkspace } from "./use-crm";

export interface StaffComparisonRow {
  readonly userId: string;
  readonly staffName: string;
  readonly email: string;
  readonly assignedLeads: number;
  readonly totalCalls: number;
  readonly connectedCalls: number;
  readonly followupsCount: number;
  readonly pendingFollowups: number;
  readonly demoBookings: number;
  readonly admissions: number;
  readonly conversionRate: number;
  readonly totalPoints: number;
}

export interface CallTrendBucket {
  readonly label: string;
  readonly totalCalls: number;
  readonly connectedCalls: number;
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function resolveMarketingDateBounds(
  preset: MarketingDateFilterPreset,
  anchorIso: string,
  customStart: string,
  customEnd: string,
): { startIso: string; endIso: string } {
  if (preset === "custom") {
    return {
      startIso: customStart || anchorIso,
      endIso: customEnd || anchorIso,
    };
  }
  const base = new Date(`${anchorIso}T00:00:00Z`);
  if (preset === "today") {
    return { startIso: anchorIso, endIso: anchorIso };
  }
  if (preset === "yesterday") {
    const y = new Date(base);
    y.setUTCDate(y.getUTCDate() - 1);
    const iso = toIsoDate(y);
    return { startIso: iso, endIso: iso };
  }
  if (preset === "this_week") {
    const w = new Date(base);
    const day = w.getUTCDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    w.setUTCDate(w.getUTCDate() - diffToMonday);
    return { startIso: toIsoDate(w), endIso: anchorIso };
  }
  // this_month
  const m = new Date(base);
  m.setUTCDate(1);
  return { startIso: toIsoDate(m), endIso: anchorIso };
}

function isIsoWithinRange(value: string | null | undefined, startIso: string, endIso: string): boolean {
  if (!value) return false;
  const datePart = toIstDateIso(value);
  if (!datePart) return false;
  return datePart >= startIso && datePart <= endIso;
}

export function useMarketingHeadData() {
  const { session } = useAuth();
  const { workspace, isLoading: wsLoading, error: wsError, refresh: refreshWs } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);

  const [todayIso] = useState(() => getTodayIstIso());
  const [datePreset, setDatePreset] = useState<MarketingDateFilterPreset>("this_month");
  const [customStartDate, setCustomStartDate] = useState<string>(todayIso);
  const [customEndDate, setCustomEndDate] = useState<string>(todayIso);

  const [teamMembers, setTeamMembers] = useState<CrmTeamMemberRecord[]>([]);
  const [leadCounsellors, setLeadCounsellors] = useState<CrmLeadCounsellorRecord[]>([]);
  const [workAssignments, setWorkAssignments] = useState<CrmWorkAssignmentRecord[]>([]);
  const [campaigns, setCampaigns] = useState<CrmMarketingCampaignRecord[]>([]);
  const [campaignReports, setCampaignReports] = useState<CrmMarketingCampaignReportRecord[]>([]);
  const [extError, setExtError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const companyId = workspace.companyId;
  const currentUserId = session?.userId ?? null;
  const currentRole = session?.role ?? "ceo";

  const refreshAll = useCallback(() => {
    refreshWs();
    roleOps.refresh();
    setReloadTick((prev) => prev + 1);
  }, [refreshWs, roleOps]);

  useEffect(() => {
    if (!companyId || !session) return;

    let cancelled = false;
    Promise.all([
      fetchMarketingTeamMembers(
        companyId,
        currentRole === "marketing_manager" ? currentUserId : null,
      ),
      fetchLeadCounsellors(companyId, workspace.employees),
      fetchCrmWorkAssignments(companyId, workspace.employees),
      fetchMarketingCampaigns(companyId),
      fetchMarketingCampaignReports(companyId, workspace.employees),
    ])
      .then(([team, lc, work, camp, campReps]) => {
        if (cancelled) return;
        setTeamMembers(team);
        setLeadCounsellors(lc);
        setWorkAssignments(work);
        setCampaigns(camp);
        setCampaignReports(campReps);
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

  const authorizedCounsellors: StaffAccountRecord[] = useMemo(() => {
    const teamUserSet = new Set(teamMembers.map((m) => m.memberUserId));
    const activeDirectory = roleOps.staffDirectory.filter(
      (s) => s.accountStatus === "active" && s.role === "academic_counsellor",
    );

    if (currentRole === "marketing_manager") {
      return activeDirectory.filter((s) => teamUserSet.has(s.userId));
    }
    if (activeDirectory.length > 0) {
      return activeDirectory;
    }
    return workspace.employees.map((e) => ({
      userId: e.userId,
      membershipId: e.membershipId,
      fullName: e.fullName,
      email: "",
      phone: "",
      role: "academic_counsellor" as const,
      roleName: "Academic Counsellor",
      teamName: "",
      reportingManagerId: null,
      reportingManagerName: "—",
      accountStatus: "active" as const,
      lastLoginAt: null,
      createdAt: "",
    }));
  }, [currentRole, roleOps.staffDirectory, teamMembers, workspace.employees]);

  const assignableCounsellors: StaffAccountRecord[] = useMemo(() => {
    if (authorizedCounsellors.length > 0) return authorizedCounsellors;
    const activeFromDir = roleOps.staffDirectory.filter(
      (s) => s.accountStatus === "active" && s.role === "academic_counsellor",
    );
    if (activeFromDir.length > 0) return activeFromDir;
    return workspace.employees
      .filter((e) => !e.designation || e.designation.toLowerCase().includes("counsellor"))
      .map((e) => ({
        userId: e.userId,
        membershipId: e.membershipId,
        fullName: e.fullName,
        email: "",
        phone: "",
        role: "academic_counsellor" as const,
        roleName: e.designation || "Academic Counsellor",
        teamName: "",
        reportingManagerId: null,
        reportingManagerName: "—",
        accountStatus: "active" as const,
        lastLoginAt: null,
        createdAt: "",
      }));
  }, [authorizedCounsellors, roleOps.staffDirectory, workspace.employees]);

  const teamUserIds = useMemo(() => {
    const ids = new Set(authorizedCounsellors.map((c) => c.userId));
    if (currentUserId) ids.add(currentUserId);
    return ids;
  }, [authorizedCounsellors, currentUserId]);

  const dateBounds = useMemo(
    () => resolveMarketingDateBounds(datePreset, todayIso, customStartDate, customEndDate),
    [customEndDate, customStartDate, datePreset, todayIso],
  );

  const leadCounsellorsMap = useMemo(() => {
    const map = new Map<string, CrmLeadCounsellorRecord[]>();
    for (const item of leadCounsellors) {
      const list = map.get(item.leadId) ?? [];
      list.push(item);
      map.set(item.leadId, list);
    }
    return map;
  }, [leadCounsellors]);

  const teamLeads: CrmLeadRecord[] = useMemo(() => {
    if (currentRole !== "marketing_manager" || teamMembers.length === 0) {
      return workspace.leads;
    }
    return workspace.leads.filter((lead) => {
      if (lead.assignedTo && teamUserIds.has(lead.assignedTo)) return true;
      if (!lead.assignedTo && currentUserId && lead.createdAt) return true;
      const multi = leadCounsellorsMap.get(lead.id) ?? [];
      return multi.some((m) => teamUserIds.has(m.counsellorUserId));
    });
  }, [currentRole, currentUserId, leadCounsellorsMap, teamMembers.length, teamUserIds, workspace.leads]);

  const unassignedLeads: CrmLeadRecord[] = useMemo(
    () =>
      workspace.leads.filter(
        (lead) =>
          !lead.assignedTo &&
          lead.status !== "Lost" &&
          lead.status !== "Converted" &&
          lead.status !== "Archived",
      ),
    [workspace.leads],
  );

  const filteredLeads = useMemo(
    () =>
      teamLeads.filter((l) =>
        isIsoWithinRange(l.enquiryDate || l.createdAt, dateBounds.startIso, dateBounds.endIso),
      ),
    [dateBounds.endIso, dateBounds.startIso, teamLeads],
  );

  const filteredCalls = useMemo(
    () =>
      roleOps.callLogs.filter(
        (c) =>
          isIsoWithinRange(c.interactionDate, dateBounds.startIso, dateBounds.endIso) &&
          (currentRole !== "marketing_manager" || !c.employeeId || teamUserIds.has(c.employeeId)),
      ),
    [currentRole, dateBounds.endIso, dateBounds.startIso, roleOps.callLogs, teamUserIds],
  );

  const filteredFollowups = useMemo(
    () =>
      workspace.followups.filter((f) =>
        isIsoWithinRange(f.followupDate, dateBounds.startIso, dateBounds.endIso),
      ),
    [dateBounds.endIso, dateBounds.startIso, workspace.followups],
  );

  const filteredDemos = useMemo(
    () =>
      roleOps.demos.filter((d) =>
        isIsoWithinRange(d.scheduledDate, dateBounds.startIso, dateBounds.endIso),
      ),
    [dateBounds.endIso, dateBounds.startIso, roleOps.demos],
  );

  const overview = useMemo(() => {
    const newLeads = filteredLeads.filter((l) => l.stageName === "New Enquiry").length;
    const assignedLeads = filteredLeads.filter((l) => Boolean(l.assignedTo)).length;
    const totalCalls = filteredCalls.length;
    const connectedCalls = filteredCalls.filter(
      (c) => c.outcome.trim().toLowerCase() === "connected",
    ).length;
    const pendingFollowups = new Set(
      filteredFollowups.filter((f) => f.status === "Scheduled").map((f) => f.leadId),
    ).size;
    const completedFollowupLeads = new Set(
      filteredFollowups.filter((f) => f.status === "Completed").map((f) => f.leadId),
    ).size;
    const uniqueFollowupLeads = new Set(filteredFollowups.map((f) => f.leadId)).size;
    const demoBookings = new Set([
      ...filteredDemos.map((d) => d.leadId),
      ...filteredLeads
        .filter((l) => l.stageName === "Demo Booked" || l.stageName === "Demo Completed")
        .map((l) => l.id),
    ]).size;
    const admissions = filteredLeads.filter(
      (l) => l.status === "Converted" || l.stageName === "Admission",
    ).length;
    const lostLeads = filteredLeads.filter(
      (l) => l.status === "Lost" || l.stageName === "Lost",
    ).length;

    return {
      totalLeads: filteredLeads.length,
      newLeads,
      assignedLeads,
      totalCalls,
      connectedCalls,
      pendingFollowups,
      demoBookings,
      admissions,
      lostLeads,
      conversionRate:
        filteredLeads.length > 0 ? Math.round((admissions / filteredLeads.length) * 100) : 0,
      followupCompletionRate:
        uniqueFollowupLeads > 0
          ? Math.round((completedFollowupLeads / uniqueFollowupLeads) * 100)
          : 0,
      demoConversionRate:
        demoBookings > 0 ? Math.min(100, Math.round((admissions / demoBookings) * 100)) : 0,
    };
  }, [filteredCalls, filteredDemos, filteredFollowups, filteredLeads]);

  const staffComparison: StaffComparisonRow[] = useMemo(() => {
    const pointsMap = new Map(roleOps.leaderboard.map((e) => [e.userId, e.totalPoints]));

    return authorizedCounsellors
      .map((member) => {
        const uid = member.userId;
        const memberLeads = filteredLeads.filter((l) => {
          if (l.assignedTo === uid) return true;
          return (leadCounsellorsMap.get(l.id) ?? []).some((m) => m.counsellorUserId === uid);
        });
        const memberCalls = filteredCalls.filter((c) => c.employeeId === uid);
        const connectedCalls = memberCalls.filter(
          (c) => c.outcome.trim().toLowerCase() === "connected",
        ).length;
        const memberFollowups = filteredFollowups.filter((f) => f.assignedTo === uid);
        const pendingFollowups = new Set(
          memberFollowups.filter((f) => f.status === "Scheduled").map((f) => f.leadId),
        ).size;
        const memberDemos = new Set(filteredDemos.filter((d) => d.counsellorId === uid).map((d) => d.leadId)).size;
        const admissions = memberLeads.filter(
          (l) => l.status === "Converted" || l.stageName === "Admission",
        ).length;

        return {
          userId: uid,
          staffName: member.fullName,
          email: member.email,
          assignedLeads: memberLeads.length,
          totalCalls: memberCalls.length,
          connectedCalls,
          followupsCount: new Set(memberFollowups.map((f) => f.leadId)).size,
          pendingFollowups,
          demoBookings: memberDemos,
          admissions,
          conversionRate:
            memberLeads.length > 0 ? Math.round((admissions / memberLeads.length) * 100) : 0,
          totalPoints: pointsMap.get(uid) ?? 0,
        };
      })
      .sort((a, b) => b.totalPoints - a.totalPoints || b.admissions - a.admissions);
  }, [
    authorizedCounsellors,
    filteredCalls,
    filteredDemos,
    filteredFollowups,
    filteredLeads,
    leadCounsellorsMap,
    roleOps.leaderboard,
  ]);

  const callTrends = useMemo(() => {
    const dailyMap = new Map<string, { totalCalls: number; connectedCalls: number }>();
    const weeklyMap = new Map<string, { totalCalls: number; connectedCalls: number }>();
    const monthlyMap = new Map<string, { totalCalls: number; connectedCalls: number }>();

    for (const c of roleOps.callLogs) {
      const isoDay = c.interactionDate.slice(0, 10);
      if (!isoDay) continue;
      const isConn = c.outcome.trim().toLowerCase() === "connected";

      const dEntry = dailyMap.get(isoDay) ?? { totalCalls: 0, connectedCalls: 0 };
      dEntry.totalCalls += 1;
      if (isConn) dEntry.connectedCalls += 1;
      dailyMap.set(isoDay, dEntry);

      const monthKey = isoDay.slice(0, 7);
      const mEntry = monthlyMap.get(monthKey) ?? { totalCalls: 0, connectedCalls: 0 };
      mEntry.totalCalls += 1;
      if (isConn) mEntry.connectedCalls += 1;
      monthlyMap.set(monthKey, mEntry);

      const dt = new Date(`${isoDay}T00:00:00Z`);
      const weekStart = new Date(dt);
      const dayNum = weekStart.getUTCDay();
      weekStart.setUTCDate(weekStart.getUTCDate() - (dayNum === 0 ? 6 : dayNum - 1));
      const weekKey = `Wk ${toIsoDate(weekStart)}`;
      const wEntry = weeklyMap.get(weekKey) ?? { totalCalls: 0, connectedCalls: 0 };
      wEntry.totalCalls += 1;
      if (isConn) wEntry.connectedCalls += 1;
      weeklyMap.set(weekKey, wEntry);
    }

    const sortMap = (map: Map<string, { totalCalls: number; connectedCalls: number }>, limit: number): CallTrendBucket[] =>
      Array.from(map.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, limit)
        .reverse()
        .map(([label, counts]) => ({ label, ...counts }));

    return {
      daily: sortMap(dailyMap, 7),
      weekly: sortMap(weeklyMap, 6),
      monthly: sortMap(monthlyMap, 6),
    };
  }, [roleOps.callLogs]);

  return {
    session,
    workspace,
    roleOps,
    isLoading: wsLoading || roleOps.isLoading,
    error: wsError || roleOps.error || extError,
    todayIso,
    datePreset,
    setDatePreset,
    customStartDate,
    setCustomStartDate,
    customEndDate,
    setCustomEndDate,
    dateBounds,
    authorizedCounsellors,
    assignableCounsellors,
    teamLeads,
    unassignedLeads,
    filteredLeads,
    filteredCalls,
    filteredFollowups,
    filteredDemos,
    overview,
    staffComparison,
    callTrends,
    leadCounsellorsMap,
    workAssignments,
    campaigns,
    campaignReports,
    refreshAll,
  };
}
