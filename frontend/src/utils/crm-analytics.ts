import {
  getCurrentIstMonthKey,
  getIstDateOffsetIso,
  toIstDateIso,
} from "./date";
import {
  resolveLeadCanonicalStage,
  WAYTONE_DEAD_END_STAGES,
  WAYTONE_PROCESSING_STAGES,
  WAYTONE_STUCK_STAGES,
} from "./data";
import type {
  CounsellorReportPeriod,
  CrmAdmissionRecord,
  CrmCallLogRecord,
  CrmDemoBookingRecord,
  CrmFollowupItem,
  CrmLeadRecord,
  CrmMarketingCampaignRecord,
  CrmMarketingCampaignReportRecord,
} from "@/types";

export type CrmActivityMetricMode =
  | "all"
  | "demo"
  | "admission"
  | "call_connected"
  | "followup";

export interface CrmActivityBucket {
  readonly key: string;
  readonly label: string;
  readonly callConnected: number;
  readonly demo: number;
  readonly admission: number;
  readonly followup: number;
}

export interface CrmActivitySeriesResult {
  readonly buckets: CrmActivityBucket[];
  readonly totals: {
    readonly callConnected: number;
    readonly demo: number;
    readonly admission: number;
    readonly followup: number;
  };
  readonly granularity: "day" | "month";
}

export interface BuildCrmActivitySeriesParams {
  leads: readonly CrmLeadRecord[];
  followups: readonly CrmFollowupItem[];
  callLogs: readonly CrmCallLogRecord[];
  demos: readonly CrmDemoBookingRecord[];
  admissions: readonly CrmAdmissionRecord[];
  employeeId?: string;
  monthFilter?: string;
  dateFilter?: string;
}

function toIsoDay(value: string | null | undefined): string {
  return toIstDateIso(value);
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function formatIsoMonthLabel(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return monthKey;
  const monthIdx = Number(match[2]) - 1;
  const monthName = SHORT_MONTHS[monthIdx] ?? match[2];
  return `${monthName} ${match[1]}`;
}

function formatIsoDayLabel(dayKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey.trim());
  if (!match) return dayKey;
  const monthIdx = Number(match[2]) - 1;
  const monthName = SHORT_MONTHS[monthIdx] ?? match[2];
  return `${Number(match[3])} ${monthName}`;
}

interface NormalizedEvent {
  date: string;
  type: "call_connected" | "demo" | "admission" | "followup";
}

function extractNormalizedEvents(
  params: Pick<
    BuildCrmActivitySeriesParams,
    "leads" | "followups" | "callLogs" | "demos" | "admissions" | "employeeId"
  >,
): NormalizedEvent[] {
  const empFilter =
    params.employeeId && params.employeeId !== "all" ? params.employeeId : null;
  const events: NormalizedEvent[] = [];

  const connectedLeadIds = new Set<string>();
  for (const call of params.callLogs) {
    if (call.outcome.trim().toLowerCase() !== "connected") continue;
    if (empFilter && call.employeeId !== empFilter) continue;
    if (call.leadId) {
      if (connectedLeadIds.has(call.leadId)) continue;
      connectedLeadIds.add(call.leadId);
    }
    const date = toIsoDay(call.interactionDate);
    if (date) {
      events.push({ date, type: "call_connected" });
    }
  }

  const demoLeadIds = new Set<string>();
  for (const demo of params.demos) {
    if (empFilter && demo.counsellorId !== empFilter && demo.mentorId !== empFilter) {
      continue;
    }
    if (demo.leadId) {
      if (demoLeadIds.has(demo.leadId)) continue;
      demoLeadIds.add(demo.leadId);
    }
    const date = toIsoDay(demo.scheduledDate || demo.assignedDate);
    if (date) {
      events.push({ date, type: "demo" });
    }
  }
  for (const lead of params.leads) {
    if (demoLeadIds.has(lead.id)) continue;
    const stageLower = lead.stageName.trim().toLowerCase();
    if (stageLower !== "demo booked" && stageLower !== "demo completed") continue;
    if (empFilter && lead.assignedTo !== empFilter) continue;
    demoLeadIds.add(lead.id);
    const date = toIsoDay(lead.enquiryDate || lead.createdAt);
    if (date) {
      events.push({ date, type: "demo" });
    }
  }

  const admissionLeadIds = new Set<string>();
  for (const adm of params.admissions) {
    if (empFilter && adm.counsellorId !== empFilter) continue;
    if (adm.leadId) {
      if (admissionLeadIds.has(adm.leadId)) continue;
      admissionLeadIds.add(adm.leadId);
    }
    const date = toIsoDay(adm.paymentDate || adm.confirmedAt);
    if (date) {
      events.push({ date, type: "admission" });
    }
  }
  for (const lead of params.leads) {
    if (admissionLeadIds.has(lead.id)) continue;
    const isWon =
      lead.status === "Converted" ||
      lead.status === "Won" ||
      lead.stageName.trim().toLowerCase() === "admission";
    if (!isWon) continue;
    if (empFilter && lead.assignedTo !== empFilter) continue;
    admissionLeadIds.add(lead.id);
    const date = toIsoDay(lead.updatedAt || lead.enquiryDate || lead.createdAt);
    if (date) {
      events.push({ date, type: "admission" });
    }
  }

  // Count at most 1 follow-up per lead (do not count re-follow-ups separately)
  const followupLeadIds = new Set<string>();
  const orderedFollowups = [...params.followups].sort((a, b) => {
    if (a.status === "Scheduled" && b.status !== "Scheduled") return -1;
    if (a.status !== "Scheduled" && b.status === "Scheduled") return 1;
    return (b.scheduledDate || b.followupDate).localeCompare(a.scheduledDate || a.followupDate);
  });
  for (const followup of orderedFollowups) {
    if (empFilter && followup.assignedTo !== empFilter) continue;
    if (followup.leadId) {
      if (followupLeadIds.has(followup.leadId)) continue;
      followupLeadIds.add(followup.leadId);
    }
    const date = toIsoDay(followup.scheduledDate || followup.followupDate);
    if (date) {
      events.push({ date, type: "followup" });
    }
  }

  return events;
}

export function collectActivityMonths(
  params: Pick<
    BuildCrmActivitySeriesParams,
    "leads" | "followups" | "callLogs" | "demos" | "admissions"
  >,
): string[] {
  const months = new Set<string>([getCurrentIstMonthKey()]);
  const events = extractNormalizedEvents({ ...params, employeeId: "all" });
  for (const ev of events) {
    months.add(ev.date.slice(0, 7));
  }
  return Array.from(months).sort((a, b) => b.localeCompare(a));
}

export function buildCrmActivitySeries(
  params: BuildCrmActivitySeriesParams,
): CrmActivitySeriesResult {
  const allEvents = extractNormalizedEvents(params);
  const dateFilter = toIsoDay(params.dateFilter);
  const monthFilter =
    params.monthFilter && params.monthFilter !== "all" ? params.monthFilter.trim() : "";

  const scopedEvents = allEvents.filter((ev) => {
    if (dateFilter) return ev.date === dateFilter;
    if (monthFilter) return ev.date.slice(0, 7) === monthFilter;
    return true;
  });

  const totals = {
    callConnected: 0,
    demo: 0,
    admission: 0,
    followup: 0,
  };

  for (const ev of scopedEvents) {
    if (ev.type === "call_connected") totals.callConnected += 1;
    else if (ev.type === "demo") totals.demo += 1;
    else if (ev.type === "admission") totals.admission += 1;
    else if (ev.type === "followup") totals.followup += 1;
  }

  const distinctMonths = new Set(scopedEvents.map((e) => e.date.slice(0, 7)));
  const granularity: "day" | "month" =
    dateFilter || monthFilter || distinctMonths.size <= 1 ? "day" : "month";

  const bucketMap = new Map<
    string,
    { callConnected: number; demo: number; admission: number; followup: number }
  >();

  for (const ev of scopedEvents) {
    const key = granularity === "month" ? ev.date.slice(0, 7) : ev.date;
    const cur = bucketMap.get(key) ?? {
      callConnected: 0,
      demo: 0,
      admission: 0,
      followup: 0,
    };
    if (ev.type === "call_connected") cur.callConnected += 1;
    else if (ev.type === "demo") cur.demo += 1;
    else if (ev.type === "admission") cur.admission += 1;
    else if (ev.type === "followup") cur.followup += 1;
    bucketMap.set(key, cur);
  }

  if (dateFilter && !bucketMap.has(dateFilter) && scopedEvents.length === 0) {
    // Keep buckets empty so empty state renders cleanly when zero activity exists on selected date
  }

  const buckets: CrmActivityBucket[] = Array.from(bucketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, counts]) => ({
      key,
      label: granularity === "month" ? formatIsoMonthLabel(key) : formatIsoDayLabel(key),
      ...counts,
    }));

  return {
    buckets,
    totals,
    granularity,
  };
}

export type MarketingPerformancePeriod = "today" | "week" | "month" | "custom";

export interface MarketingPeriodBucket {
  readonly key: string;
  readonly label: string;
  readonly totalCalls: number;
  readonly connectedCalls: number;
  readonly followups: number;
  readonly demos: number;
  readonly admissions: number;
  readonly lostLeads: number;
}

export interface MarketingPeriodSeriesResult {
  readonly buckets: MarketingPeriodBucket[];
  readonly totals: {
    readonly totalCalls: number;
    readonly connectedCalls: number;
    readonly followups: number;
    readonly demos: number;
    readonly admissions: number;
    readonly lostLeads: number;
  };
  readonly granularity: "hour_slot" | "day" | "month";
}

/** Convert screen points into a smooth SVG cubic Bezier curved path (Catmull-Rom spline). */
export function buildCurvedSvgPath(
  pts: ReadonlyArray<{ x: number; y: number }>,
  minY?: number,
  maxY?: number,
): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  const clampY = (val: number) => {
    let next = val;
    if (typeof minY === "number") next = Math.max(minY, next);
    if (typeof maxY === "number") next = Math.min(maxY, next);
    return next;
  };
  if (pts.length === 2) {
    const midX = (pts[0].x + pts[1].x) / 2;
    return `M ${pts[0].x} ${pts[0].y} C ${midX} ${pts[0].y}, ${midX} ${pts[1].y}, ${pts[1].x} ${pts[1].y}`;
  }

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i === 0 ? 0 : i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2 < pts.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

function getIstHourNumber(value: string | null | undefined): number {
  if (!value) return 12;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return 12;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return 12;
  const hourStr = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: false,
  }).format(d);
  const parsed = Number(hourStr);
  return Number.isFinite(parsed) ? Math.min(23, Math.max(0, parsed)) : 12;
}

const IST_SLOT_DEFS = [
  { key: "slot-0", label: "6–9 AM", minHour: 0, maxHour: 8 },
  { key: "slot-1", label: "9–12 PM", minHour: 9, maxHour: 11 },
  { key: "slot-2", label: "12–3 PM", minHour: 12, maxHour: 14 },
  { key: "slot-3", label: "3–6 PM", minHour: 15, maxHour: 17 },
  { key: "slot-4", label: "6–9 PM", minHour: 18, maxHour: 20 },
  { key: "slot-5", label: "9–12 AM", minHour: 21, maxHour: 23 },
] as const;

function resolveIstSlotKey(value: string | null | undefined): string {
  const hr = getIstHourNumber(value);
  const found = IST_SLOT_DEFS.find((s) => hr >= s.minHour && hr <= s.maxHour);
  return found?.key ?? "slot-2";
}

function enumerateIsoDays(startIso: string, endIso: string, maxDays = 60): string[] {
  const start = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return startIso ? [startIso] : [];
  }
  const days: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && days.length < maxDays) {
    days.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return days;
}

export function buildMarketingPeriodSeries(params: {
  preset: MarketingPerformancePeriod;
  startIso: string;
  endIso: string;
  leads: readonly CrmLeadRecord[];
  callLogs: readonly CrmCallLogRecord[];
  followups: readonly CrmFollowupItem[];
  demos: readonly CrmDemoBookingRecord[];
  admissions: readonly CrmAdmissionRecord[];
}): MarketingPeriodSeriesResult {
  const start = params.startIso <= params.endIso ? params.startIso : params.endIso;
  const end = params.startIso <= params.endIso ? params.endIso : params.startIso;

  const isSingleDay = params.preset === "today" || start === end;
  const daySpan = enumerateIsoDays(start, end, 90);
  const granularity: "hour_slot" | "day" | "month" = isSingleDay
    ? "hour_slot"
    : daySpan.length > 45
      ? "month"
      : "day";

  const bucketMap = new Map<
    string,
    {
      label: string;
      totalCalls: number;
      connectedCalls: number;
      followups: number;
      demos: number;
      admissions: number;
      lostLeads: number;
    }
  >();

  if (granularity === "hour_slot") {
    for (const slot of IST_SLOT_DEFS) {
      bucketMap.set(slot.key, {
        label: slot.label,
        totalCalls: 0,
        connectedCalls: 0,
        followups: 0,
        demos: 0,
        admissions: 0,
        lostLeads: 0,
      });
    }
  } else if (granularity === "day") {
    for (const dayKey of daySpan) {
      bucketMap.set(dayKey, {
        label: formatIsoDayLabel(dayKey),
        totalCalls: 0,
        connectedCalls: 0,
        followups: 0,
        demos: 0,
        admissions: 0,
        lostLeads: 0,
      });
    }
  }

  const getBucketKey = (isoDate: string, rawTimestamp: string | null | undefined): string => {
    if (granularity === "hour_slot") return resolveIstSlotKey(rawTimestamp);
    if (granularity === "month") return isoDate.slice(0, 7);
    return isoDate;
  };

  const ensureBucket = (key: string, isoDate: string) => {
    let cur = bucketMap.get(key);
    if (!cur) {
      cur = {
        label: granularity === "month" ? formatIsoMonthLabel(key) : formatIsoDayLabel(isoDate),
        totalCalls: 0,
        connectedCalls: 0,
        followups: 0,
        demos: 0,
        admissions: 0,
        lostLeads: 0,
      };
      bucketMap.set(key, cur);
    }
    return cur;
  };

  const inRange = (isoDate: string) => Boolean(isoDate && isoDate >= start && isoDate <= end);
  const leadById = new Map(params.leads.map((l) => [l.id, l]));

  for (const call of params.callLogs) {
    const day = toIsoDay(call.interactionDate);
    if (!inRange(day)) continue;
    const key = getBucketKey(day, call.interactionDate);
    const b = ensureBucket(key, day);
    b.totalCalls += 1;
    if (isConnectedMarketingCallLog(call, leadById.get(call.leadId))) {
      b.connectedCalls += 1;
    }
  }

  // Follow-ups: 1 count per unique lead across the range
  const seenFollowupLeads = new Set<string>();
  const orderedFollowups = [...params.followups].sort((a, b) =>
    (b.createdAt || b.scheduledDate || b.followupDate).localeCompare(
      a.createdAt || a.scheduledDate || a.followupDate,
    ),
  );
  for (const f of orderedFollowups) {
    const raw = f.createdAt || f.scheduledDate || f.followupDate;
    const day = toIsoDay(raw);
    if (!inRange(day)) continue;
    if (f.leadId) {
      if (seenFollowupLeads.has(f.leadId)) continue;
      seenFollowupLeads.add(f.leadId);
    }
    const key = getBucketKey(day, raw);
    ensureBucket(key, day).followups += 1;
  }

  // Demos: 1 count per unique lead
  const seenDemoLeads = new Set<string>();
  for (const d of params.demos) {
    const raw = d.assignedDate || d.scheduledDate;
    const day = toIsoDay(raw);
    if (!inRange(day)) continue;
    if (d.leadId) {
      if (seenDemoLeads.has(d.leadId)) continue;
      seenDemoLeads.add(d.leadId);
    }
    const key = getBucketKey(day, raw);
    ensureBucket(key, day).demos += 1;
  }
  for (const l of params.leads) {
    if (seenDemoLeads.has(l.id)) continue;
    const stageLower = l.stageName.trim().toLowerCase();
    if (
      stageLower !== "demo booked" &&
      stageLower !== "demo scheduled" &&
      stageLower !== "demo completed"
    ) {
      continue;
    }
    const raw = l.updatedAt || l.enquiryDate || l.createdAt;
    const day = toIsoDay(raw);
    if (!inRange(day)) continue;
    seenDemoLeads.add(l.id);
    ensureBucket(getBucketKey(day, raw), day).demos += 1;
  }

  // Admissions: 1 count per unique lead
  const seenAdmissionLeads = new Set<string>();
  for (const a of params.admissions) {
    const raw = a.confirmedAt || a.paymentDate;
    const day = toIsoDay(raw);
    if (!inRange(day)) continue;
    if (a.leadId) {
      if (seenAdmissionLeads.has(a.leadId)) continue;
      seenAdmissionLeads.add(a.leadId);
    }
    ensureBucket(getBucketKey(day, raw), day).admissions += 1;
  }
  for (const l of params.leads) {
    if (seenAdmissionLeads.has(l.id)) continue;
    const isWon =
      l.status === "Converted" ||
      l.status === "Won" ||
      l.stageName.trim().toLowerCase() === "admission";
    if (!isWon) continue;
    const raw = l.updatedAt || l.enquiryDate || l.createdAt;
    const day = toIsoDay(raw);
    if (!inRange(day)) continue;
    seenAdmissionLeads.add(l.id);
    ensureBucket(getBucketKey(day, raw), day).admissions += 1;
  }

  const deadSet = new Set<string>(WAYTONE_DEAD_END_STAGES);
  for (const l of params.leads) {
    const isDead = deadSet.has(resolveLeadCanonicalStage(l)) || l.status === "Lost";
    if (!isDead) continue;
    const raw = l.updatedAt || l.lastContactedAt || l.enquiryDate || l.createdAt;
    const day = toIsoDay(raw);
    if (!inRange(day)) continue;
    ensureBucket(getBucketKey(day, raw), day).lostLeads += 1;
  }

  const buckets: MarketingPeriodBucket[] = Array.from(bucketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, counts]) => ({
      key,
      ...counts,
    }));

  const totals = buckets.reduce(
    (acc, item) => ({
      totalCalls: acc.totalCalls + item.totalCalls,
      connectedCalls: acc.connectedCalls + item.connectedCalls,
      followups: acc.followups + item.followups,
      demos: acc.demos + item.demos,
      admissions: acc.admissions + item.admissions,
      lostLeads: acc.lostLeads + item.lostLeads,
    }),
    { totalCalls: 0, connectedCalls: 0, followups: 0, demos: 0, admissions: 0, lostLeads: 0 },
  );

  return { buckets, totals, granularity };
}

export interface CounsellorPeriodReportMetrics {
  readonly assignedLeads: number;
  readonly attemptedCalls: number;
  readonly connectedLeads: number;
  readonly processingLeads: number;
  readonly stuckLeads: number;
  readonly demosBooked: number;
  readonly admissions: number;
  readonly processingStageBase: number;
  readonly conversionRate: number;
}

export interface CounsellorReportGraphBucket {
  readonly key: string;
  readonly label: string;
  readonly assignedLeads: number;
  readonly attemptedCalls: number;
  readonly connectedLeads: number;
  readonly processingLeads: number;
  readonly stuckLeads: number;
  readonly demosBooked: number;
  readonly admissions: number;
}

export interface CounsellorReportSeriesResult {
  readonly chartType: "bar" | "line";
  readonly metrics: CounsellorPeriodReportMetrics;
  readonly buckets: CounsellorReportGraphBucket[];
}

function formatWeekdayDayLabel(dayKey: string): string {
  const parsed = new Date(`${dayKey}T12:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return formatIsoDayLabel(dayKey);
  const weekday = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    timeZone: "Asia/Kolkata",
  }).format(parsed);
  return `${weekday} ${formatIsoDayLabel(dayKey)}`;
}

export function computeCounsellorPeriodReport(params: {
  startIso: string;
  endIso: string;
  leads: readonly CrmLeadRecord[];
  assignments: ReadonlyArray<{ leadId: string; assignedAt: string }>;
  callLogs: readonly CrmCallLogRecord[];
  demos: readonly CrmDemoBookingRecord[];
  admissions: readonly CrmAdmissionRecord[];
}): CounsellorPeriodReportMetrics {
  const start = params.startIso <= params.endIso ? params.startIso : params.endIso;
  const end = params.startIso <= params.endIso ? params.endIso : params.startIso;
  const inRange = (day: string) => Boolean(day) && day >= start && day <= end;

  const scopedLeadMap = new Map(params.leads.map((l) => [l.id, l]));
  const stuckSet = new Set<string>(WAYTONE_STUCK_STAGES);
  const processingSet = new Set<string>(WAYTONE_PROCESSING_STAGES);

  // 1. Total Assigned Leads in period
  const assignedLeadIds = new Set<string>();
  for (const a of params.assignments) {
    if (scopedLeadMap.has(a.leadId) && inRange(toIsoDay(a.assignedAt))) {
      assignedLeadIds.add(a.leadId);
    }
  }
  for (const l of params.leads) {
    if (inRange(toIsoDay(l.createdAt))) {
      assignedLeadIds.add(l.id);
    }
  }

  // 2. Total Attempted & Connected Leads in period
  const attemptedLeadIds = new Set<string>();
  const connectedLeadIds = new Set<string>();
  for (const c of params.callLogs) {
    if (!inRange(toIsoDay(c.interactionDate))) continue;
    const lead = scopedLeadMap.get(c.leadId);
    if (!lead) continue;
    attemptedLeadIds.add(lead.id);
    const canonical = resolveLeadCanonicalStage(lead);
    if (canonical !== "New Enquiry" && !stuckSet.has(canonical)) {
      connectedLeadIds.add(lead.id);
    }
  }
  for (const l of params.leads) {
    if (!l.lastContactedAt || !inRange(toIsoDay(l.lastContactedAt))) continue;
    attemptedLeadIds.add(l.id);
    const canonical = resolveLeadCanonicalStage(l);
    if (canonical !== "New Enquiry" && !stuckSet.has(canonical)) {
      connectedLeadIds.add(l.id);
    }
  }

  // 2b. Processing Stage & Stuck Stage leads active/touched in period
  const calledInRangeLeadIds = new Set<string>();
  for (const c of params.callLogs) {
    if (inRange(toIsoDay(c.interactionDate))) {
      calledInRangeLeadIds.add(c.leadId);
    }
  }
  const processingLeadsPeriodIds = new Set<string>();
  const stuckLeadsPeriodIds = new Set<string>();
  for (const l of params.leads) {
    const canonical = resolveLeadCanonicalStage(l);
    const activityDay = toIsoDay(l.updatedAt || l.lastContactedAt || l.enquiryDate || l.createdAt);
    const touchedInPeriod = inRange(activityDay) || calledInRangeLeadIds.has(l.id);
    if (!touchedInPeriod) continue;
    if (processingSet.has(canonical)) {
      processingLeadsPeriodIds.add(l.id);
    } else if (stuckSet.has(canonical)) {
      stuckLeadsPeriodIds.add(l.id);
    }
  }

  // 3. Demo Booked Count in period (1 per unique lead)
  const demoLeadIds = new Set<string>();
  for (const d of params.demos) {
    if (inRange(toIsoDay(d.assignedDate || d.scheduledDate))) {
      demoLeadIds.add(d.leadId);
    }
  }
  for (const l of params.leads) {
    const canonical = resolveLeadCanonicalStage(l);
    if (
      (canonical === "Demo Booked" || canonical === "Demo Completed") &&
      inRange(toIsoDay(l.updatedAt || l.enquiryDate || l.createdAt))
    ) {
      demoLeadIds.add(l.id);
    }
  }

  // 4. Total Admissions in period (1 per unique lead, excluding Already Admission Done)
  const alreadyAdmLeadIds = new Set(
    params.leads
      .filter((l) => resolveLeadCanonicalStage(l) === "Already Admission Done")
      .map((l) => l.id),
  );
  const admissionLeadIds = new Set<string>();
  for (const a of params.admissions) {
    if (alreadyAdmLeadIds.has(a.leadId)) continue;
    if (inRange(toIsoDay(a.confirmedAt || a.paymentDate))) {
      admissionLeadIds.add(a.leadId);
    }
  }
  for (const l of params.leads) {
    if (
      resolveLeadCanonicalStage(l) === "Admission" &&
      inRange(toIsoDay(l.updatedAt || l.enquiryDate || l.createdAt))
    ) {
      admissionLeadIds.add(l.id);
    }
  }

  // 5. Conversion Rate: Processing Stage -> Admission (NEVER from New Enquiry / Stuck / Not Interested)
  const processingAndWonIds = new Set<string>(admissionLeadIds);
  for (const l of params.leads) {
    const canonical = resolveLeadCanonicalStage(l);
    if (processingSet.has(canonical)) {
      processingAndWonIds.add(l.id);
    }
  }
  const processingStageBase = processingAndWonIds.size;
  const conversionRate =
    processingStageBase > 0
      ? Math.min(100, Math.round((admissionLeadIds.size / processingStageBase) * 100))
      : 0;

  return {
    assignedLeads: assignedLeadIds.size,
    attemptedCalls: attemptedLeadIds.size,
    connectedLeads: connectedLeadIds.size,
    processingLeads: processingLeadsPeriodIds.size,
    stuckLeads: stuckLeadsPeriodIds.size,
    demosBooked: demoLeadIds.size,
    admissions: admissionLeadIds.size,
    processingStageBase,
    conversionRate,
  };
}

export function buildCounsellorReportSeries(params: {
  preset: CounsellorReportPeriod;
  startIso: string;
  endIso: string;
  leads: readonly CrmLeadRecord[];
  assignments: ReadonlyArray<{ leadId: string; assignedAt: string }>;
  callLogs: readonly CrmCallLogRecord[];
  demos: readonly CrmDemoBookingRecord[];
  admissions: readonly CrmAdmissionRecord[];
}): CounsellorReportSeriesResult {
  const start = params.startIso <= params.endIso ? params.startIso : params.endIso;
  const end = params.startIso <= params.endIso ? params.endIso : params.startIso;

  const metrics = computeCounsellorPeriodReport({
    startIso: start,
    endIso: end,
    leads: params.leads,
    assignments: params.assignments,
    callLogs: params.callLogs,
    demos: params.demos,
    admissions: params.admissions,
  });

  if (params.preset === "day") {
    return {
      chartType: "bar",
      metrics,
      buckets: [
        {
          key: start,
          label: formatIsoDayLabel(start),
          assignedLeads: metrics.assignedLeads,
          attemptedCalls: metrics.attemptedCalls,
          connectedLeads: metrics.connectedLeads,
          processingLeads: metrics.processingLeads,
          stuckLeads: metrics.stuckLeads,
          demosBooked: metrics.demosBooked,
          admissions: metrics.admissions,
        },
      ],
    };
  }

  const daySpan = enumerateIsoDays(start, end, 90);
  const useMonths = params.preset === "total" || daySpan.length > 45;
  const inRange = (day: string) => Boolean(day) && day >= start && day <= end;

  const bucketMap = new Map<
    string,
    {
      label: string;
      assignedSet: Set<string>;
      attemptedSet: Set<string>;
      connectedSet: Set<string>;
      processingSet: Set<string>;
      stuckSet: Set<string>;
      demoSet: Set<string>;
      admissionSet: Set<string>;
    }
  >();

  const ensureBucket = (key: string, label: string) => {
    const existing = bucketMap.get(key);
    if (existing) return existing;
    const created = {
      label,
      assignedSet: new Set<string>(),
      attemptedSet: new Set<string>(),
      connectedSet: new Set<string>(),
      processingSet: new Set<string>(),
      stuckSet: new Set<string>(),
      demoSet: new Set<string>(),
      admissionSet: new Set<string>(),
    };
    bucketMap.set(key, created);
    return created;
  };

  if (!useMonths) {
    for (const dayKey of daySpan) {
      ensureBucket(
        dayKey,
        params.preset === "week" ? formatWeekdayDayLabel(dayKey) : formatIsoDayLabel(dayKey),
      );
    }
  }

  const getKeyAndLabel = (day: string) => {
    if (useMonths) {
      const mKey = day.slice(0, 7);
      return { key: mKey, label: formatIsoMonthLabel(mKey) };
    }
    return {
      key: day,
      label: params.preset === "week" ? formatWeekdayDayLabel(day) : formatIsoDayLabel(day),
    };
  };

  const scopedLeadMap = new Map(params.leads.map((l) => [l.id, l]));
  const processingStageSet = new Set<string>(WAYTONE_PROCESSING_STAGES);
  const stuckSet = new Set<string>(WAYTONE_STUCK_STAGES);

  for (const a of params.assignments) {
    const day = toIsoDay(a.assignedAt);
    if (!scopedLeadMap.has(a.leadId) || !inRange(day)) continue;
    const { key, label } = getKeyAndLabel(day);
    ensureBucket(key, label).assignedSet.add(a.leadId);
  }
  for (const l of params.leads) {
    const day = toIsoDay(l.createdAt);
    if (!inRange(day)) continue;
    const { key, label } = getKeyAndLabel(day);
    ensureBucket(key, label).assignedSet.add(l.id);
  }

  for (const c of params.callLogs) {
    const day = toIsoDay(c.interactionDate);
    if (!inRange(day)) continue;
    const lead = scopedLeadMap.get(c.leadId);
    if (!lead) continue;
    const canonical = resolveLeadCanonicalStage(lead);
    const { key, label } = getKeyAndLabel(day);
    const bucket = ensureBucket(key, label);
    bucket.attemptedSet.add(lead.id);
    if (processingStageSet.has(canonical)) {
      bucket.processingSet.add(lead.id);
    } else if (stuckSet.has(canonical)) {
      bucket.stuckSet.add(lead.id);
    }
    if (canonical !== "New Enquiry" && !stuckSet.has(canonical)) {
      bucket.connectedSet.add(lead.id);
    }
  }
  for (const l of params.leads) {
    const canonical = resolveLeadCanonicalStage(l);
    const actDay = toIsoDay(l.updatedAt || l.lastContactedAt || l.enquiryDate || l.createdAt);
    if (actDay && inRange(actDay)) {
      const { key, label } = getKeyAndLabel(actDay);
      const bucket = ensureBucket(key, label);
      if (processingStageSet.has(canonical)) {
        bucket.processingSet.add(l.id);
      } else if (stuckSet.has(canonical)) {
        bucket.stuckSet.add(l.id);
      }
    }

    const callDay = toIsoDay(l.lastContactedAt);
    if (!callDay || !inRange(callDay)) continue;
    const { key, label } = getKeyAndLabel(callDay);
    const callBucket = ensureBucket(key, label);
    callBucket.attemptedSet.add(l.id);
    if (canonical === "New Enquiry" || stuckSet.has(canonical)) continue;
    callBucket.connectedSet.add(l.id);
  }

  for (const d of params.demos) {
    const day = toIsoDay(d.assignedDate || d.scheduledDate);
    if (!inRange(day)) continue;
    const { key, label } = getKeyAndLabel(day);
    ensureBucket(key, label).demoSet.add(d.leadId);
  }
  for (const l of params.leads) {
    const canonical = resolveLeadCanonicalStage(l);
    if (canonical !== "Demo Booked" && canonical !== "Demo Completed") continue;
    const day = toIsoDay(l.updatedAt || l.enquiryDate || l.createdAt);
    if (!inRange(day)) continue;
    const { key, label } = getKeyAndLabel(day);
    ensureBucket(key, label).demoSet.add(l.id);
  }

  for (const a of params.admissions) {
    const day = toIsoDay(a.confirmedAt || a.paymentDate);
    if (!inRange(day)) continue;
    const { key, label } = getKeyAndLabel(day);
    ensureBucket(key, label).admissionSet.add(a.leadId);
  }
  for (const l of params.leads) {
    if (resolveLeadCanonicalStage(l) !== "Admission") continue;
    const day = toIsoDay(l.updatedAt || l.enquiryDate || l.createdAt);
    if (!inRange(day)) continue;
    const { key, label } = getKeyAndLabel(day);
    ensureBucket(key, label).admissionSet.add(l.id);
  }

  const buckets: CounsellorReportGraphBucket[] = Array.from(bucketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, bucket]) => ({
      key,
      label: bucket.label,
      assignedLeads: bucket.assignedSet.size,
      attemptedCalls: bucket.attemptedSet.size,
      connectedLeads: bucket.connectedSet.size,
      processingLeads: bucket.processingSet.size,
      stuckLeads: bucket.stuckSet.size,
      demosBooked: bucket.demoSet.size,
      admissions: bucket.admissionSet.size,
    }));

  return {
    chartType: "line",
    metrics,
    buckets,
  };
}

export type CeoPeriodPreset = "today" | "week" | "month" | "year" | "total";

export interface CounsellorDailyCallConnectRow {
  readonly dayIso: string;
  readonly dayLabel: string;
  readonly connectedCalls: number;
  readonly points: number;
  readonly amount: number;
}

export interface CounsellorAdmissionCommissionRow {
  readonly admissionId: string;
  readonly leadId: string;
  readonly studentName: string;
  readonly packageName: string;
  readonly paidAmount: number;
  readonly commissionAmount: number;
  readonly paymentDate: string;
}

export interface CounsellorMonthlyRevenueSummary {
  readonly monthKey: string;
  readonly monthLabel: string;
  readonly todayConnectedCalls: number;
  readonly todayCallConnectPoints: number;
  readonly monthConnectedCalls: number;
  readonly monthCallConnectPoints: number;
  readonly monthCallConnectAmount: number;
  readonly monthAdmissionCount: number;
  readonly monthAdmissionPaidFees: number;
  readonly monthAdmissionCommission: number;
  readonly totalMonthRevenue: number;
  readonly dailyCallConnectBreakdown: readonly CounsellorDailyCallConnectRow[];
  readonly admissionCommissionBreakdown: readonly CounsellorAdmissionCommissionRow[];
}

const CALL_CONNECT_NON_CONNECTED_OUTCOMES = new Set([
  "switch off",
  "switched off",
  "busy",
  "call not responding",
  "call not attending",
  "call not connected",
  "not connected",
  "wrong lead",
  "wrong data",
]);

/**
 * Computes Counsellor Monthly Revenue / Incentive Box:
 *   - 1 Call Connect in a Day = 2 points (counted once per lead per IST day)
 *   - 1 Admission = 10% commission on Admission Paid Fees (paidAmount)
 */
export function computeCounsellorMonthlyRevenue(params: {
  monthKey: string;
  todayIso: string;
  leads: ReadonlyArray<{
    id: string;
    studentName?: string | null;
    leadName?: string | null;
    stageName?: string | null;
    status?: string | null;
    latestCallOutcome?: string | null;
    lastContactedAt?: string | null;
  }>;
  callLogs: ReadonlyArray<{
    leadId: string;
    interactionDate: string;
    outcome?: string | null;
  }>;
  admissions: ReadonlyArray<{
    id?: string;
    leadId: string;
    studentName?: string;
    packageName?: string;
    paidAmount?: number | null;
    paymentDate?: string | null;
    confirmedAt?: string | null;
  }>;
  pointsPerConnectedCall?: number;
  admissionCommissionRate?: number;
}): CounsellorMonthlyRevenueSummary {
  const {
    monthKey,
    todayIso,
    leads,
    callLogs,
    admissions,
    pointsPerConnectedCall = 2,
    admissionCommissionRate = 0.1,
  } = params;
  const targetMonth = /^\d{4}-\d{2}$/.test(monthKey) ? monthKey : todayIso.slice(0, 7);
  const stuckSet = new Set<string>(WAYTONE_STUCK_STAGES);
  const leadMap = new Map(leads.map((l) => [l.id, l]));

  // Today Call Connect matches "Connected Leads Today"
  const calledTodayIds = new Set<string>();
  for (const c of callLogs) {
    if (toIsoDay(c.interactionDate) === todayIso) {
      calledTodayIds.add(c.leadId);
    }
  }
  for (const l of leads) {
    if (l.lastContactedAt && toIsoDay(l.lastContactedAt) === todayIso) {
      calledTodayIds.add(l.id);
    }
  }

  let todayConnectedCalls = 0;
  for (const l of leads) {
    if (!calledTodayIds.has(l.id)) continue;
    const canonical = resolveLeadCanonicalStage(l);
    if (canonical !== "New Enquiry" && !stuckSet.has(canonical)) {
      todayConnectedCalls += 1;
    }
  }

  // Month Call Connect: strictly connected calls (NEVER New Enquiry / Stuck / Attempted non-connected)
  const monthConnectedDayLeadKeys = new Set<string>();
  for (const c of callLogs) {
    const day = toIsoDay(c.interactionDate);
    if (!day || day.slice(0, 7) !== targetMonth) continue;
    const lead = leadMap.get(c.leadId);
    if (!lead) continue;
    const canonical = resolveLeadCanonicalStage(lead);
    if (canonical === "New Enquiry" || stuckSet.has(canonical)) continue;
    const outcomeLower = (c.outcome ?? "").trim().toLowerCase();
    if (outcomeLower && CALL_CONNECT_NON_CONNECTED_OUTCOMES.has(outcomeLower)) continue;
    monthConnectedDayLeadKeys.add(`${day}:${lead.id}`);
  }
  for (const l of leads) {
    const day = toIsoDay(l.lastContactedAt);
    if (!day || day.slice(0, 7) !== targetMonth) continue;
    const canonical = resolveLeadCanonicalStage(l);
    if (canonical !== "New Enquiry" && !stuckSet.has(canonical)) {
      monthConnectedDayLeadKeys.add(`${day}:${l.id}`);
    }
  }

  const dailyCounts = new Map<string, number>();
  for (const composite of monthConnectedDayLeadKeys) {
    const dayIso = composite.slice(0, 10);
    dailyCounts.set(dayIso, (dailyCounts.get(dayIso) ?? 0) + 1);
  }
  const dailyCallConnectBreakdown: CounsellorDailyCallConnectRow[] = Array.from(
    dailyCounts.entries(),
  )
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([dayIso, connectedCalls]) => {
      const points = connectedCalls * pointsPerConnectedCall;
      return {
        dayIso,
        dayLabel: formatIsoDayLabel(dayIso),
        connectedCalls,
        points,
        amount: points,
      };
    });

  const monthConnectedCalls = monthConnectedDayLeadKeys.size;
  const todayCallConnectPoints = todayConnectedCalls * pointsPerConnectedCall;
  const monthCallConnectPoints = monthConnectedCalls * pointsPerConnectedCall;
  const monthCallConnectAmount = monthCallConnectPoints;

  let monthAdmissionCount = 0;
  let monthAdmissionPaidFees = 0;
  const seenAdmissions = new Set<string>();
  const admissionCommissionBreakdown: CounsellorAdmissionCommissionRow[] = [];
  const alreadyAdmissionLeadIds = new Set(
    leads
      .filter((l) => resolveLeadCanonicalStage(l) === "Already Admission Done")
      .map((l) => l.id),
  );
  for (const a of admissions) {
    if (alreadyAdmissionLeadIds.has(a.leadId)) continue;
    const admDay = toIsoDay(a.paymentDate || a.confirmedAt);
    if (!admDay || admDay.slice(0, 7) !== targetMonth) continue;
    const uniqueKey = a.id ? `id:${a.id}` : `lead:${a.leadId}:${admDay}`;
    if (seenAdmissions.has(uniqueKey)) continue;
    seenAdmissions.add(uniqueKey);
    const paidAmount = Math.max(0, Number(a.paidAmount) || 0);
    const commissionAmount = Math.round(paidAmount * admissionCommissionRate * 100) / 100;
    monthAdmissionCount += 1;
    monthAdmissionPaidFees += paidAmount;
    admissionCommissionBreakdown.push({
      admissionId: a.id ?? a.leadId,
      leadId: a.leadId,
      studentName: a.studentName || leadMap.get(a.leadId)?.studentName || leadMap.get(a.leadId)?.leadName || "Student",
      packageName: a.packageName || "Course Admission",
      paidAmount,
      commissionAmount,
      paymentDate: admDay,
    });
  }

  const monthAdmissionCommission =
    Math.round(monthAdmissionPaidFees * admissionCommissionRate * 100) / 100;
  const totalMonthRevenue =
    Math.round((monthCallConnectAmount + monthAdmissionCommission) * 100) / 100;

  return {
    monthKey: targetMonth,
    monthLabel: formatIsoMonthLabel(targetMonth),
    todayConnectedCalls,
    todayCallConnectPoints,
    monthConnectedCalls,
    monthCallConnectPoints,
    monthCallConnectAmount,
    monthAdmissionCount,
    monthAdmissionPaidFees,
    monthAdmissionCommission,
    totalMonthRevenue,
    dailyCallConnectBreakdown,
    admissionCommissionBreakdown,
  };
}

export interface CeoOverviewMetrics {
  readonly totalAssignedLeads: number;
  readonly totalUnassignedLeads: number;
  readonly demoConverted: number;
  readonly processingStageCount: number;
  readonly deadStageCount: number;
  readonly admissionConverted: number;
}

export interface CeoStaffComparisonRow {
  readonly userId: string;
  readonly fullName: string;
  readonly callConnected: number;
  readonly demoConverted: number;
  readonly processingStageCount: number;
  readonly stuckStageCount: number;
  readonly deadStageCount: number;
  readonly admissions: number;
}

export type CounsellorRankingCriterion =
  | "overall"
  | "call_connected"
  | "processing"
  | "demo"
  | "admission"
  | "low_dead"
  | "low_stuck";

export interface CounsellorOverallScoreboardRow extends CeoStaffComparisonRow {
  readonly rank: number;
  readonly score: number;
  readonly criterionValue: number;
}

export function buildCeoPeriodOptions(params: {
  todayIso: string;
  currentMonthKey: string;
  leads: readonly CrmLeadRecord[];
  callLogs: readonly CrmCallLogRecord[];
  demos: readonly CrmDemoBookingRecord[];
  admissions: readonly CrmAdmissionRecord[];
}): { monthOptions: string[]; yearOptions: string[] } {
  const discovered = collectActivityMonths({
    leads: params.leads,
    followups: [],
    callLogs: params.callLogs,
    demos: params.demos,
    admissions: params.admissions,
  });
  const monthSet = new Set([params.currentMonthKey, ...discovered]);
  const monthOptions = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

  const yearSet = new Set([params.todayIso.slice(0, 4)]);
  for (const m of monthOptions) {
    yearSet.add(m.slice(0, 4));
  }
  const yearOptions = Array.from(yearSet).sort((a, b) => b.localeCompare(a));

  return { monthOptions, yearOptions };
}

export function resolveCeoPeriodBounds(
  preset: CeoPeriodPreset,
  todayIso: string,
  selectedMonthKey?: string,
  selectedYear?: string,
): { startIso: string; endIso: string } {
  if (preset === "today") {
    return { startIso: todayIso, endIso: todayIso };
  }
  if (preset === "week") {
    return { startIso: getIstDateOffsetIso(-6), endIso: todayIso };
  }
  if (preset === "month") {
    const m = selectedMonthKey && /^\d{4}-\d{2}$/.test(selectedMonthKey)
      ? selectedMonthKey
      : todayIso.slice(0, 7);
    const [yrStr, moStr] = m.split("-");
    const lastDay = new Date(Date.UTC(Number(yrStr), Number(moStr), 0)).getUTCDate();
    return {
      startIso: `${m}-01`,
      endIso: `${m}-${String(lastDay).padStart(2, "0")}`,
    };
  }
  if (preset === "year") {
    const yr = selectedYear && /^\d{4}$/.test(selectedYear) ? selectedYear : todayIso.slice(0, 4);
    return { startIso: `${yr}-01-01`, endIso: `${yr}-12-31` };
  }
  return { startIso: "1970-01-01", endIso: "2099-12-31" };
}

export function formatCeoPeriodSummary(
  preset: CeoPeriodPreset,
  bounds: { startIso: string; endIso: string },
  formatDateFn: (iso: string) => string,
): string {
  if (preset === "total") return "All Time";
  return `${formatDateFn(bounds.startIso)} – ${formatDateFn(bounds.endIso)}`;
}

export function computeCeoOverviewMetrics(params: {
  startIso: string;
  endIso: string;
  staffId?: string;
  staffIds?: readonly string[];
  leads: readonly CrmLeadRecord[];
  assignments?: ReadonlyArray<{ leadId: string; assignedTo: string; assignedAt: string }>;
  callLogs: readonly CrmCallLogRecord[];
  demos: readonly CrmDemoBookingRecord[];
  admissions: readonly CrmAdmissionRecord[];
}): CeoOverviewMetrics {
  const start = params.startIso <= params.endIso ? params.startIso : params.endIso;
  const end = params.startIso <= params.endIso ? params.endIso : params.startIso;
  const inRange = (day: string) => Boolean(day) && day >= start && day <= end;
  const selectedStaffSet: Set<string> | null =
    params.staffIds && params.staffIds.length > 0
      ? new Set(params.staffIds)
      : params.staffId && params.staffId !== "all"
        ? new Set([params.staffId])
        : null;

  const processingSet = new Set<string>(WAYTONE_PROCESSING_STAGES);
  const deadSet = new Set<string>(WAYTONE_DEAD_END_STAGES);

  const scopedLeads = selectedStaffSet
    ? params.leads.filter((l) => Boolean(l.assignedTo && selectedStaffSet.has(l.assignedTo)))
    : params.leads;

  const assignedLeadIds = new Set<string>();
  for (const a of params.assignments ?? []) {
    if (
      (selectedStaffSet === null || selectedStaffSet.has(a.assignedTo)) &&
      inRange(toIsoDay(a.assignedAt))
    ) {
      assignedLeadIds.add(a.leadId);
    }
  }
  for (const l of scopedLeads) {
    if (l.assignedTo && inRange(toIsoDay(l.createdAt))) {
      assignedLeadIds.add(l.id);
    }
  }

  const unassignedLeadIds = new Set<string>();
  if (selectedStaffSet === null) {
    for (const l of params.leads) {
      if (!l.assignedTo && inRange(toIsoDay(l.updatedAt || l.createdAt || l.enquiryDate))) {
        unassignedLeadIds.add(l.id);
      }
    }
  }

  const calledLeadIdsInPeriod = new Set<string>();
  for (const c of params.callLogs) {
    if (
      (selectedStaffSet === null || (c.employeeId && selectedStaffSet.has(c.employeeId))) &&
      inRange(toIsoDay(c.interactionDate))
    ) {
      calledLeadIdsInPeriod.add(c.leadId);
    }
  }

  const demoIds = new Set<string>();
  for (const d of params.demos) {
    if (
      (selectedStaffSet === null ||
        (d.counsellorId && selectedStaffSet.has(d.counsellorId)) ||
        (d.mentorId && selectedStaffSet.has(d.mentorId))) &&
      inRange(toIsoDay(d.assignedDate || d.scheduledDate))
    ) {
      demoIds.add(d.leadId);
    }
  }
  for (const l of scopedLeads) {
    const c = resolveLeadCanonicalStage(l);
    if (
      (c === "Demo Booked" || c === "Demo Completed") &&
      inRange(toIsoDay(l.updatedAt || l.enquiryDate || l.createdAt))
    ) {
      demoIds.add(l.id);
    }
  }

  const processingIds = new Set<string>();
  const deadIds = new Set<string>();
  for (const l of scopedLeads) {
    const c = resolveLeadCanonicalStage(l);
    const touched =
      inRange(toIsoDay(l.updatedAt || l.lastContactedAt || l.enquiryDate || l.createdAt)) ||
      calledLeadIdsInPeriod.has(l.id);
    if (!touched) continue;
    if (processingSet.has(c)) {
      processingIds.add(l.id);
    } else if (deadSet.has(c)) {
      deadIds.add(l.id);
    }
  }

  const admissionIds = new Set<string>();
  for (const a of params.admissions) {
    if (
      (selectedStaffSet === null || (a.counsellorId && selectedStaffSet.has(a.counsellorId))) &&
      inRange(toIsoDay(a.confirmedAt || a.paymentDate))
    ) {
      admissionIds.add(a.leadId);
    }
  }
  for (const l of scopedLeads) {
    if (
      resolveLeadCanonicalStage(l) === "Admission" &&
      inRange(toIsoDay(l.updatedAt || l.enquiryDate || l.createdAt))
    ) {
      admissionIds.add(l.id);
    }
  }

  return {
    totalAssignedLeads: assignedLeadIds.size,
    totalUnassignedLeads: unassignedLeadIds.size,
    demoConverted: demoIds.size,
    processingStageCount: processingIds.size,
    deadStageCount: deadIds.size,
    admissionConverted: admissionIds.size,
  };
}

export type CeoOverviewGraphMetricKey =
  | "assignedLeads"
  | "attemptedCalls"
  | "callConnected"
  | "demoConverted"
  | "processingStageCount"
  | "deadStageCount"
  | "admissions";

export interface CeoOverviewTrendBucket {
  readonly key: string;
  readonly label: string;
  readonly assignedLeads: number;
  readonly attemptedCalls: number;
  readonly callConnected: number;
  readonly demoConverted: number;
  readonly processingStageCount: number;
  readonly deadStageCount: number;
  readonly admissions: number;
  readonly byStaff: Readonly<
    Record<
      string,
      {
        readonly assignedLeads: number;
        readonly attemptedCalls: number;
        readonly callConnected: number;
        readonly demoConverted: number;
        readonly processingStageCount: number;
        readonly deadStageCount: number;
        readonly admissions: number;
      }
    >
  >;
}

export interface CeoOverviewCurvedSeriesResult {
  readonly buckets: CeoOverviewTrendBucket[];
  readonly granularity: "hour_slot" | "day" | "month";
  readonly totals: {
    readonly assignedLeads: number;
    readonly attemptedCalls: number;
    readonly callConnected: number;
    readonly demoConverted: number;
    readonly processingStageCount: number;
    readonly deadStageCount: number;
    readonly admissions: number;
  };
}

export function buildCeoOverviewCurvedSeries(params: {
  preset: CeoPeriodPreset;
  startIso: string;
  endIso: string;
  staffIds?: readonly string[];
  comparisonStaffIds: readonly string[];
  leads: readonly CrmLeadRecord[];
  assignments?: ReadonlyArray<{ leadId: string; assignedTo: string; assignedAt: string }>;
  callLogs: readonly CrmCallLogRecord[];
  demos: readonly CrmDemoBookingRecord[];
  admissions: readonly CrmAdmissionRecord[];
}): CeoOverviewCurvedSeriesResult {
  const start = params.startIso <= params.endIso ? params.startIso : params.endIso;
  const end = params.startIso <= params.endIso ? params.endIso : params.startIso;

  const isSingleDay = params.preset === "today" || start === end;
  const daySpan = enumerateIsoDays(start, end, 90);
  const granularity: "hour_slot" | "day" | "month" = isSingleDay
    ? "hour_slot"
    : params.preset === "year" || params.preset === "total" || daySpan.length > 45
      ? "month"
      : "day";

  const selectedScopeSet =
    params.staffIds && params.staffIds.length > 0 ? new Set(params.staffIds) : null;
  const trackedStaffIds = Array.from(new Set(params.comparisonStaffIds));
  const trackedStaffSet = new Set(trackedStaffIds);

  type BucketSets = {
    label: string;
    assigned: Set<string>;
    attempt: Set<string>;
    callConn: Set<string>;
    demo: Set<string>;
    proc: Set<string>;
    dead: Set<string>;
    adm: Set<string>;
    staffSets: Map<
      string,
      {
        assigned: Set<string>;
        attempt: Set<string>;
        callConn: Set<string>;
        demo: Set<string>;
        proc: Set<string>;
        dead: Set<string>;
        adm: Set<string>;
      }
    >;
  };

  const createEmptyStaffSets = () => ({
    assigned: new Set<string>(),
    attempt: new Set<string>(),
    callConn: new Set<string>(),
    demo: new Set<string>(),
    proc: new Set<string>(),
    dead: new Set<string>(),
    adm: new Set<string>(),
  });

  const bucketMap = new Map<string, BucketSets>();
  const initBucket = (key: string, label: string): BucketSets => {
    const existing = bucketMap.get(key);
    if (existing) return existing;
    const staffSets = new Map<string, ReturnType<typeof createEmptyStaffSets>>();
    for (const sid of trackedStaffIds) {
      staffSets.set(sid, createEmptyStaffSets());
    }
    const created: BucketSets = {
      label,
      assigned: new Set(),
      attempt: new Set(),
      callConn: new Set(),
      demo: new Set(),
      proc: new Set(),
      dead: new Set(),
      adm: new Set(),
      staffSets,
    };
    bucketMap.set(key, created);
    return created;
  };

  if (granularity === "hour_slot") {
    for (const slot of IST_SLOT_DEFS) {
      initBucket(slot.key, slot.label);
    }
  } else if (granularity === "day") {
    for (const dayKey of daySpan) {
      initBucket(dayKey, formatIsoDayLabel(dayKey));
    }
  } else if (params.preset === "year" && start.length >= 4) {
    const yr = start.slice(0, 4);
    for (let m = 1; m <= 12; m += 1) {
      const mKey = `${yr}-${String(m).padStart(2, "0")}`;
      initBucket(mKey, formatIsoMonthLabel(mKey));
    }
  }

  const getBucketKey = (isoDay: string, rawTimestamp: string | null | undefined): string => {
    if (granularity === "hour_slot") return resolveIstSlotKey(rawTimestamp);
    if (granularity === "month") return isoDay.slice(0, 7);
    return isoDay;
  };

  const ensureBucketForTs = (isoDay: string, rawTimestamp: string | null | undefined) => {
    const key = getBucketKey(isoDay, rawTimestamp);
    const label = granularity === "month" ? formatIsoMonthLabel(key) : formatIsoDayLabel(isoDay);
    return initBucket(key, label);
  };

  const inRange = (day: string) => Boolean(day) && day >= start && day <= end;
  const inScope = (uid: string | null | undefined) =>
    selectedScopeSet === null || Boolean(uid && selectedScopeSet.has(uid));

  const recordMetric = (
    rawTs: string | null | undefined,
    metric: "assigned" | "attempt" | "callConn" | "demo" | "proc" | "dead" | "adm",
    leadId: string,
    staffUid: string | null | undefined,
  ) => {
    const day = toIsoDay(rawTs);
    if (!inRange(day) || !inScope(staffUid)) return;
    const b = ensureBucketForTs(day, rawTs);
    b[metric].add(leadId);
    if (staffUid && trackedStaffSet.has(staffUid)) {
      b.staffSets.get(staffUid)?.[metric].add(leadId);
    }
  };

  const leadById = new Map(params.leads.map((l) => [l.id, l]));
  const processingSet = new Set<string>(WAYTONE_PROCESSING_STAGES);
  const deadSet = new Set<string>(WAYTONE_DEAD_END_STAGES);
  const stuckSet = new Set<string>(WAYTONE_STUCK_STAGES);

  // 1. Assigned leads
  for (const a of params.assignments ?? []) {
    recordMetric(a.assignedAt, "assigned", a.leadId, a.assignedTo);
  }
  for (const l of params.leads) {
    if (l.assignedTo) {
      recordMetric(l.createdAt, "assigned", l.id, l.assignedTo);
    }
  }

  // 2. Attempted Calls & Call Connected
  for (const c of params.callLogs) {
    const lead = leadById.get(c.leadId);
    const staffUid = c.employeeId || lead?.assignedTo || null;
    recordMetric(c.interactionDate, "attempt", c.leadId, staffUid);
    if (isConnectedMarketingCallLog(c, lead)) {
      recordMetric(c.interactionDate, "callConn", c.leadId, staffUid);
    }
  }
  for (const l of params.leads) {
    if (!l.lastContactedAt) continue;
    recordMetric(l.lastContactedAt, "attempt", l.id, l.assignedTo);
    const canonical = resolveLeadCanonicalStage(l);
    if (canonical !== "New Enquiry" && !stuckSet.has(canonical)) {
      recordMetric(l.lastContactedAt, "callConn", l.id, l.assignedTo);
    }
  }

  // 3. Demo converted
  for (const d of params.demos) {
    const lead = leadById.get(d.leadId);
    const staffUid = d.counsellorId || d.mentorId || lead?.assignedTo || null;
    recordMetric(d.assignedDate || d.scheduledDate, "demo", d.leadId, staffUid);
  }
  for (const l of params.leads) {
    const canonical = resolveLeadCanonicalStage(l);
    if (canonical === "Demo Booked" || canonical === "Demo Completed") {
      recordMetric(l.updatedAt || l.enquiryDate || l.createdAt, "demo", l.id, l.assignedTo);
    }
  }

  // 4. Processing & Dead stage leads
  for (const l of params.leads) {
    const canonical = resolveLeadCanonicalStage(l);
    const ts = l.updatedAt || l.lastContactedAt || l.enquiryDate || l.createdAt;
    if (processingSet.has(canonical)) {
      recordMetric(ts, "proc", l.id, l.assignedTo);
    } else if (deadSet.has(canonical)) {
      recordMetric(ts, "dead", l.id, l.assignedTo);
    }
  }

  // 5. Admissions
  for (const a of params.admissions) {
    const lead = leadById.get(a.leadId);
    const staffUid = a.counsellorId || lead?.assignedTo || null;
    recordMetric(a.confirmedAt || a.paymentDate, "adm", a.leadId, staffUid);
  }
  for (const l of params.leads) {
    if (resolveLeadCanonicalStage(l) === "Admission") {
      recordMetric(l.updatedAt || l.enquiryDate || l.createdAt, "adm", l.id, l.assignedTo);
    }
  }

  const buckets: CeoOverviewTrendBucket[] = Array.from(bucketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, item]) => {
      const byStaff: Record<
        string,
        {
          assignedLeads: number;
          attemptedCalls: number;
          callConnected: number;
          demoConverted: number;
          processingStageCount: number;
          deadStageCount: number;
          admissions: number;
        }
      > = {};
      for (const sid of trackedStaffIds) {
        const s = item.staffSets.get(sid);
        byStaff[sid] = {
          assignedLeads: s?.assigned.size ?? 0,
          attemptedCalls: s?.attempt.size ?? 0,
          callConnected: s?.callConn.size ?? 0,
          demoConverted: s?.demo.size ?? 0,
          processingStageCount: s?.proc.size ?? 0,
          deadStageCount: s?.dead.size ?? 0,
          admissions: s?.adm.size ?? 0,
        };
      }
      return {
        key,
        label: item.label,
        assignedLeads: item.assigned.size,
        attemptedCalls: item.attempt.size,
        callConnected: item.callConn.size,
        demoConverted: item.demo.size,
        processingStageCount: item.proc.size,
        deadStageCount: item.dead.size,
        admissions: item.adm.size,
        byStaff,
      };
    });

  const totals = buckets.reduce(
    (acc, b) => ({
      assignedLeads: acc.assignedLeads + b.assignedLeads,
      attemptedCalls: acc.attemptedCalls + b.attemptedCalls,
      callConnected: acc.callConnected + b.callConnected,
      demoConverted: acc.demoConverted + b.demoConverted,
      processingStageCount: acc.processingStageCount + b.processingStageCount,
      deadStageCount: acc.deadStageCount + b.deadStageCount,
      admissions: acc.admissions + b.admissions,
    }),
    {
      assignedLeads: 0,
      attemptedCalls: 0,
      callConnected: 0,
      demoConverted: 0,
      processingStageCount: 0,
      deadStageCount: 0,
      admissions: 0,
    },
  );

  return { buckets, granularity, totals };
}

export function computeCeoStaffComparisonRows(params: {
  startIso: string;
  endIso: string;
  staffList: ReadonlyArray<{ userId: string; fullName: string }>;
  leads: readonly CrmLeadRecord[];
  callLogs: readonly CrmCallLogRecord[];
  demos: readonly CrmDemoBookingRecord[];
  admissions: readonly CrmAdmissionRecord[];
}): CeoStaffComparisonRow[] {
  const start = params.startIso <= params.endIso ? params.startIso : params.endIso;
  const end = params.startIso <= params.endIso ? params.endIso : params.startIso;
  const inRange = (day: string) => Boolean(day) && day >= start && day <= end;

  const leadMap = new Map(params.leads.map((l) => [l.id, l]));
  const stuckSet = new Set<string>(WAYTONE_STUCK_STAGES);
  const processingSet = new Set<string>(WAYTONE_PROCESSING_STAGES);
  const deadSet = new Set<string>(WAYTONE_DEAD_END_STAGES);

  return params.staffList.map((staff) => {
    const uid = staff.userId;
    const ownedLeads = params.leads.filter((l) => l.assignedTo === uid);

    const calledByStaffLeadIds = new Set<string>();
    const connectedLeadIds = new Set<string>();
    for (const c of params.callLogs) {
      if (c.employeeId !== uid || !inRange(toIsoDay(c.interactionDate))) continue;
      calledByStaffLeadIds.add(c.leadId);
      const lead = leadMap.get(c.leadId);
      const canonical = lead ? resolveLeadCanonicalStage(lead) : "Follow-up";
      if (canonical !== "New Enquiry" && !stuckSet.has(canonical)) {
        connectedLeadIds.add(c.leadId);
      }
    }
    for (const l of ownedLeads) {
      if (!l.lastContactedAt || !inRange(toIsoDay(l.lastContactedAt))) continue;
      const canonical = resolveLeadCanonicalStage(l);
      if (canonical !== "New Enquiry" && !stuckSet.has(canonical)) {
        connectedLeadIds.add(l.id);
      }
    }

    const demoIds = new Set<string>();
    for (const d of params.demos) {
      if (
        (d.counsellorId === uid || d.mentorId === uid) &&
        inRange(toIsoDay(d.assignedDate || d.scheduledDate))
      ) {
        demoIds.add(d.leadId);
      }
    }
    for (const l of ownedLeads) {
      const c = resolveLeadCanonicalStage(l);
      if (
        (c === "Demo Booked" || c === "Demo Completed") &&
        inRange(toIsoDay(l.updatedAt || l.enquiryDate || l.createdAt))
      ) {
        demoIds.add(l.id);
      }
    }

    const processingIds = new Set<string>();
    const stuckIds = new Set<string>();
    const deadIds = new Set<string>();
    for (const l of ownedLeads) {
      const c = resolveLeadCanonicalStage(l);
      const touched =
        inRange(toIsoDay(l.updatedAt || l.lastContactedAt || l.enquiryDate || l.createdAt)) ||
        calledByStaffLeadIds.has(l.id);
      if (!touched) continue;
      if (processingSet.has(c)) {
        processingIds.add(l.id);
      } else if (stuckSet.has(c)) {
        stuckIds.add(l.id);
      } else if (deadSet.has(c)) {
        deadIds.add(l.id);
      }
    }

    const admissionIds = new Set<string>();
    for (const a of params.admissions) {
      if (a.counsellorId === uid && inRange(toIsoDay(a.confirmedAt || a.paymentDate))) {
        admissionIds.add(a.leadId);
      }
    }
    for (const l of ownedLeads) {
      if (
        resolveLeadCanonicalStage(l) === "Admission" &&
        inRange(toIsoDay(l.updatedAt || l.enquiryDate || l.createdAt))
      ) {
        admissionIds.add(l.id);
      }
    }

    return {
      userId: uid,
      fullName: staff.fullName,
      callConnected: connectedLeadIds.size,
      demoConverted: demoIds.size,
      processingStageCount: processingIds.size,
      stuckStageCount: stuckIds.size,
      deadStageCount: deadIds.size,
      admissions: admissionIds.size,
    };
  });
}

function extractCriterionValue(
  row: CeoStaffComparisonRow & { score: number },
  criterion: CounsellorRankingCriterion,
): number {
  if (criterion === "call_connected") return row.callConnected;
  if (criterion === "processing") return row.processingStageCount;
  if (criterion === "demo") return row.demoConverted;
  if (criterion === "admission") return row.admissions;
  if (criterion === "low_dead") return row.deadStageCount;
  if (criterion === "low_stuck") return row.stuckStageCount;
  return row.score;
}

export function computeCounsellorOverallScoreboard(params: {
  startIso: string;
  endIso: string;
  criterion?: CounsellorRankingCriterion;
  staffDirectory: ReadonlyArray<{
    userId: string;
    fullName: string;
    role: string;
    accountStatus: string;
  }>;
  leads: readonly CrmLeadRecord[];
  callLogs: readonly CrmCallLogRecord[];
  demos: readonly CrmDemoBookingRecord[];
  admissions: readonly CrmAdmissionRecord[];
}): CounsellorOverallScoreboardRow[] {
  const criterion = params.criterion ?? "overall";
  const counsellors = params.staffDirectory.filter(
    (s) => s.accountStatus === "active" && s.role === "academic_counsellor",
  );

  const baseRows = computeCeoStaffComparisonRows({
    startIso: params.startIso,
    endIso: params.endIso,
    staffList: counsellors,
    leads: params.leads,
    callLogs: params.callLogs,
    demos: params.demos,
    admissions: params.admissions,
  });

  const scored = baseRows
    .map((r) => {
      const rawScore =
        r.callConnected * 1 +
        r.processingStageCount * 2 +
        r.demoConverted * 5 +
        r.admissions * 10 -
        r.stuckStageCount * 1 -
        r.deadStageCount * 1;
      const withScore = {
        ...r,
        score: Math.max(0, rawScore),
      };
      return {
        ...withScore,
        criterionValue: extractCriterionValue(withScore, criterion),
      };
    })
    .sort((a, b) => {
      if (criterion === "low_dead" || criterion === "low_stuck") {
        // Lower Dead/Stuck count ranks higher; tie-break by highest positive score
        if (a.criterionValue !== b.criterionValue) {
          return a.criterionValue - b.criterionValue;
        }
        if (b.score !== a.score) return b.score - a.score;
        return a.fullName.localeCompare(b.fullName);
      }
      if (b.criterionValue !== a.criterionValue) {
        return b.criterionValue - a.criterionValue;
      }
      if (b.score !== a.score) return b.score - a.score;
      if (b.admissions !== a.admissions) return b.admissions - a.admissions;
      if (b.demoConverted !== a.demoConverted) return b.demoConverted - a.demoConverted;
      if (b.processingStageCount !== a.processingStageCount) {
        return b.processingStageCount - a.processingStageCount;
      }
      if (b.callConnected !== a.callConnected) return b.callConnected - a.callConnected;
      return a.fullName.localeCompare(b.fullName);
    });

  return scored.map((row, idx) => ({
    ...row,
    rank: idx + 1,
  }));
}

export interface ResolvedAimTypeDisplay {
  readonly baseType: "Admissions" | "Lead" | "Data" | "Count" | "Other";
  readonly subLabel: string;
  readonly cardMetricLabel: string;
  readonly updateInputLabel: string;
  readonly pendingBadgeLabel: string;
  readonly isAdmissionMetric: boolean;
}

export function resolveAimTypeDisplay(
  aimType: string | null | undefined,
): ResolvedAimTypeDisplay {
  const raw = (aimType ?? "").trim();
  const lower = raw.toLowerCase();

  if (!raw || lower === "admissions" || lower === "admission") {
    return {
      baseType: "Admissions",
      subLabel: "",
      cardMetricLabel: "Admission Completed",
      updateInputLabel: "Admission Completed (In This Update)",
      pendingBadgeLabel: "Admissions",
      isAdmissionMetric: true,
    };
  }
  if (lower === "lead" || lower === "leads") {
    return {
      baseType: "Lead",
      subLabel: "",
      cardMetricLabel: "Lead Collected",
      updateInputLabel: "Lead Collected (In This Update)",
      pendingBadgeLabel: "Lead",
      isAdmissionMetric: false,
    };
  }
  if (lower === "data") {
    return {
      baseType: "Data",
      subLabel: "",
      cardMetricLabel: "Data Collected",
      updateInputLabel: "Data Collected (In This Update)",
      pendingBadgeLabel: "Data",
      isAdmissionMetric: false,
    };
  }
  if (lower === "count" || lower.startsWith("count:")) {
    const sub = raw.includes(":") ? raw.split(":").slice(1).join(":").trim() : "";
    const displaySub = sub || "Count";
    return {
      baseType: "Count",
      subLabel: sub,
      cardMetricLabel: displaySub,
      updateInputLabel: `${displaySub} (In This Update)`,
      pendingBadgeLabel: displaySub,
      isAdmissionMetric: false,
    };
  }
  return {
    baseType: "Other",
    subLabel: raw,
    cardMetricLabel: raw,
    updateInputLabel: `${raw} (In This Update)`,
    pendingBadgeLabel: raw,
    isAdmissionMetric: lower.includes("adm"),
  };
}

export interface ComputedCampaignAimProgress {
  readonly id: string;
  readonly aimType: string;
  readonly aim: string;
  readonly sourceId?: string | null;
  readonly sourceName?: string;
  readonly aimDisplay: ResolvedAimTypeDisplay;
  readonly achieved: number;
  readonly target: number | null;
  readonly pending: number | null;
}

export type MarketingCampaignReportChartPeriod = "today" | "week" | "month" | "all_time";

export interface ComputedMarketingCampaignRow {
  readonly campaign: CrmMarketingCampaignRecord;
  readonly aimDisplay: ResolvedAimTypeDisplay;
  readonly allAims: readonly ComputedCampaignAimProgress[];
  readonly matchedLeadsCount: number;
  readonly reportedDataCollected: number;
  readonly totalDataCollected: number;
  readonly goalBalance: number | null;
  readonly budgetBalance: number;
  readonly aimTarget: number | null;
  readonly pendingToAim: number | null;
  readonly totalSpent: number;
  readonly leadCost: number | null;
  readonly totalRevenue: number;
  readonly roas: number | null;
  readonly matchedAdmissions: number;
  readonly goalProgressPct: number | null;
  readonly reports: readonly CrmMarketingCampaignReportRecord[];
}

export interface MarketingCampaignGraphPoint {
  readonly key: string;
  readonly label: string;
  readonly dataCollected: number;
  readonly leadCost: number;
  readonly amountSpent: number;
  readonly budget: number;
  readonly roas: number;
}

function normalizeCampaignMatchToken(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Compute per-campaign Tracking metrics (Data Collected, Lead Cost, ROAS, Spend & Goal Progress)
 * by combining dated campaign reports with real CRM leads/admissions linked via source or campaign name.
 */
export function computeMarketingCampaignTracking(params: {
  campaigns: readonly CrmMarketingCampaignRecord[];
  reports: readonly CrmMarketingCampaignReportRecord[];
  leads: readonly CrmLeadRecord[];
  admissions: readonly CrmAdmissionRecord[];
}): ComputedMarketingCampaignRow[] {
  const reportsByCampaign = new Map<string, CrmMarketingCampaignReportRecord[]>();
  for (const r of params.reports) {
    const list = reportsByCampaign.get(r.campaignId) ?? [];
    list.push(r);
    reportsByCampaign.set(r.campaignId, list);
  }

  const admissionsByLeadId = new Map<string, CrmAdmissionRecord[]>();
  for (const a of params.admissions) {
    const list = admissionsByLeadId.get(a.leadId) ?? [];
    list.push(a);
    admissionsByLeadId.set(a.leadId, list);
  }

  return params.campaigns.map((campaign) => {
    const campaignReports = [...(reportsByCampaign.get(campaign.id) ?? [])].sort((a, b) =>
      a.reportDate.localeCompare(b.reportDate),
    );
    const startDay = campaign.startingDate || "1970-01-01";
    const endDay = campaign.endingDate || "2099-12-31";
    const targetSourceToken = normalizeCampaignMatchToken(
      campaign.sourceName || campaign.campaignName,
    );

    const matchedLeads = params.leads.filter((lead) => {
      const leadDay = toIsoDay(lead.enquiryDate || lead.createdAt);
      if (!leadDay || leadDay < startDay || leadDay > endDay) return false;
      if (campaign.sourceId && lead.sourceId === campaign.sourceId) return true;
      const leadSourceToken = normalizeCampaignMatchToken(lead.sourceName);
      return Boolean(targetSourceToken && leadSourceToken && leadSourceToken === targetSourceToken);
    });

    const reportedData = campaignReports.reduce((sum, r) => sum + r.dataCollected, 0);
    const reportedSpent = campaignReports.reduce((sum, r) => sum + r.amountSpent, 0);
    const reportedRevenue = campaignReports.reduce((sum, r) => sum + r.revenueGenerated, 0);

    const totalDataCollected = Math.max(
      matchedLeads.length,
      reportedData > 0 ? reportedData : campaign.dataCollectedManual,
    );
    const totalSpent =
      reportedSpent > 0 ? reportedSpent : Math.max(0, campaign.amountSpent);

    let matchedAdmissionsFromLeads = 0;
    let matchedRevenue = 0;
    for (const lead of matchedLeads) {
      const adms = admissionsByLeadId.get(lead.id) ?? [];
      if (adms.length > 0) {
        matchedAdmissionsFromLeads += 1;
        for (const a of adms) {
          matchedRevenue += a.paidAmount > 0 ? a.paidAmount : a.packageAmount;
        }
      } else if (resolveLeadCanonicalStage(lead) === "Admission") {
        matchedAdmissionsFromLeads += 1;
      }
    }

    const aimDisplay = resolveAimTypeDisplay(campaign.aimType);
    const reportedCount = reportedData > 0 ? reportedData : campaign.dataCollectedManual;
    const matchedAdmissions = aimDisplay.isAdmissionMetric
      ? Math.max(matchedAdmissionsFromLeads, reportedCount)
      : matchedAdmissionsFromLeads;

    const totalRevenue = Math.max(
      matchedRevenue,
      reportedRevenue > 0 ? reportedRevenue : campaign.revenueGenerated,
    );

    const goalBalance =
      campaign.numericalGoal !== null && campaign.numericalGoal >= 0
        ? Math.max(0, campaign.numericalGoal - totalDataCollected)
        : null;
    const budgetBalance = Math.max(0, campaign.budget - totalSpent);

    const aimNumberMatch = campaign.aim.match(/\d+/);
    const aimTarget = aimNumberMatch ? Number(aimNumberMatch[0]) : null;
    const primaryAchieved = aimDisplay.isAdmissionMetric
      ? matchedAdmissions
      : totalDataCollected;
    const pendingToAim =
      aimTarget !== null ? Math.max(0, aimTarget - primaryAchieved) : null;

    const extraSumByAimId = new Map<string, number>();
    for (const rep of campaignReports) {
      for (const u of rep.aimUpdates ?? []) {
        extraSumByAimId.set(u.aimId, (extraSumByAimId.get(u.aimId) ?? 0) + u.count);
      }
    }

    const additionalProgress: ComputedCampaignAimProgress[] = (
      campaign.additionalAims ?? []
    ).map((extra) => {
      const extraDisplay = resolveAimTypeDisplay(extra.aimType);
      const loggedExtra = extraSumByAimId.get(extra.id) ?? 0;

      // If this AIM specifies a Lead Source (or falls back to campaign source), count matching leads & admissions
      const extraSourceToken = normalizeCampaignMatchToken(
        extra.sourceName || (!extra.sourceId ? campaign.sourceName || campaign.campaignName : ""),
      );
      const extraSourceId = extra.sourceId ?? campaign.sourceId;
      const extraMatchedLeads =
        extraSourceId || extraSourceToken
          ? params.leads.filter((lead) => {
              const leadDay = toIsoDay(lead.enquiryDate || lead.createdAt);
              if (!leadDay || leadDay < startDay || leadDay > endDay) return false;
              if (extraSourceId && lead.sourceId === extraSourceId) return true;
              const lt = normalizeCampaignMatchToken(lead.sourceName);
              return Boolean(extraSourceToken && lt && lt === extraSourceToken);
            })
          : [];

      let extraMatchedAdmissions = 0;
      for (const lead of extraMatchedLeads) {
        const adms = admissionsByLeadId.get(lead.id) ?? [];
        if (adms.length > 0 || resolveLeadCanonicalStage(lead) === "Admission") {
          extraMatchedAdmissions += 1;
        }
      }

      const achieved = extraDisplay.isAdmissionMetric
        ? Math.max(loggedExtra, extraMatchedAdmissions)
        : extraDisplay.baseType === "Lead" || extraDisplay.baseType === "Data"
          ? Math.max(loggedExtra, extraMatchedLeads.length)
          : loggedExtra;
      const targetMatch = extra.aim.match(/\d+/);
      const target = targetMatch ? Number(targetMatch[0]) : null;
      const pending = target !== null ? Math.max(0, target - achieved) : null;
      return {
        id: extra.id,
        aimType: extra.aimType,
        aim: extra.aim,
        sourceId: extra.sourceId ?? null,
        sourceName: extra.sourceName ?? "",
        aimDisplay: extraDisplay,
        achieved,
        target,
        pending,
      };
    });

    const allAims: ComputedCampaignAimProgress[] = [
      {
        id: "primary",
        aimType: campaign.aimType || "Admissions",
        aim: campaign.aim,
        sourceId: campaign.sourceId,
        sourceName: campaign.sourceName,
        aimDisplay,
        achieved: primaryAchieved,
        target: aimTarget,
        pending: pendingToAim,
      },
      ...additionalProgress,
    ];

    const leadCost =
      totalSpent > 0 && totalDataCollected > 0
        ? Math.round((totalSpent / totalDataCollected) * 100) / 100
        : null;
    const roas =
      totalSpent > 0 ? Math.round((totalRevenue / totalSpent) * 100) / 100 : null;
    const goalProgressPct =
      campaign.numericalGoal && campaign.numericalGoal > 0
        ? Math.min(100, Math.round((totalDataCollected / campaign.numericalGoal) * 100))
        : null;

    return {
      campaign,
      aimDisplay,
      allAims,
      matchedLeadsCount: matchedLeads.length,
      reportedDataCollected: reportedCount,
      totalDataCollected,
      goalBalance,
      budgetBalance,
      aimTarget,
      pendingToAim,
      totalSpent,
      leadCost,
      totalRevenue,
      roas,
      matchedAdmissions,
      goalProgressPct,
      reports: campaignReports,
    };
  });
}

/**
 * Build graph points for Marketing Campaign Reports — supports comparing all campaigns
 * or inspecting dated activity buckets of a single selected campaign.
 */
export function buildMarketingCampaignGraphPoints(params: {
  rows: readonly ComputedMarketingCampaignRow[];
  selectedCampaignId?: string | null;
  leads: readonly CrmLeadRecord[];
  admissions: readonly CrmAdmissionRecord[];
}): MarketingCampaignGraphPoint[] {
  const selectedId =
    params.selectedCampaignId && params.selectedCampaignId !== "all"
      ? params.selectedCampaignId
      : null;

  if (!selectedId) {
    return params.rows.map((row) => ({
      key: row.campaign.id,
      label: row.campaign.campaignName,
      dataCollected: row.totalDataCollected,
      leadCost: row.leadCost ?? 0,
      amountSpent: row.totalSpent,
      budget: row.campaign.budget,
      roas: row.roas ?? 0,
    }));
  }

  const targetRow = params.rows.find((r) => r.campaign.id === selectedId);
  if (!targetRow) return [];

  const admissionsByLeadId = new Map<string, CrmAdmissionRecord[]>();
  for (const a of params.admissions) {
    const list = admissionsByLeadId.get(a.leadId) ?? [];
    list.push(a);
    admissionsByLeadId.set(a.leadId, list);
  }

  const bucketMap = new Map<
    string,
    { dataCollected: number; reportedData: number; amountSpent: number; revenue: number }
  >();
  const ensureBucket = (day: string) => {
    const existing = bucketMap.get(day);
    if (existing) return existing;
    const created = { dataCollected: 0, reportedData: 0, amountSpent: 0, revenue: 0 };
    bucketMap.set(day, created);
    return created;
  };

  for (const rep of targetRow.reports) {
    const b = ensureBucket(rep.reportDate);
    b.reportedData += rep.dataCollected;
    b.amountSpent += rep.amountSpent;
    b.revenue += rep.revenueGenerated;
  }

  const startDay = targetRow.campaign.startingDate || "1970-01-01";
  const endDay = targetRow.campaign.endingDate || "2099-12-31";
  const targetSourceToken = normalizeCampaignMatchToken(
    targetRow.campaign.sourceName || targetRow.campaign.campaignName,
  );

  for (const lead of params.leads) {
    const leadDay = toIsoDay(lead.enquiryDate || lead.createdAt);
    if (!leadDay || leadDay < startDay || leadDay > endDay) continue;
    const matchesSource =
      (targetRow.campaign.sourceId && lead.sourceId === targetRow.campaign.sourceId) ||
      Boolean(
        targetSourceToken &&
          normalizeCampaignMatchToken(lead.sourceName) === targetSourceToken,
      );
    if (!matchesSource) continue;

    const b = ensureBucket(leadDay);
    b.dataCollected += 1;
    const adms = admissionsByLeadId.get(lead.id) ?? [];
    for (const a of adms) {
      b.revenue += a.paidAmount > 0 ? a.paidAmount : a.packageAmount;
    }
  }

  // Ensure initial campaign snapshot renders even before dated reports are logged
  if (bucketMap.size === 0 && targetRow.campaign.startingDate) {
    const b = ensureBucket(targetRow.campaign.startingDate);
    b.reportedData = targetRow.totalDataCollected;
    b.amountSpent = targetRow.totalSpent;
    b.revenue = targetRow.totalRevenue;
  }

  return Array.from(bucketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, val]) => {
      const dataCollected = Math.max(val.dataCollected, val.reportedData);
      const leadCost =
        val.amountSpent > 0 && dataCollected > 0
          ? Math.round((val.amountSpent / dataCollected) * 100) / 100
          : 0;
      const roas =
        val.amountSpent > 0 ? Math.round((val.revenue / val.amountSpent) * 100) / 100 : 0;

      return {
        key: day,
        label: formatIsoDayLabel(day),
        dataCollected,
        leadCost,
        amountSpent: val.amountSpent,
        budget: targetRow.campaign.budget,
        roas,
      };
    });
}

export interface CampaignPeriodChartSeries {
  readonly chartType: "bar" | "line";
  readonly startIso: string;
  readonly endIso: string;
  readonly points: MarketingCampaignGraphPoint[];
}

/**
 * Period-aware Campaign Report Graph series:
 * - Today -> "bar" chart
 * - Week / Month / All Time -> "line" (curved line chart)
 * Supports selecting a specific AIM (primary or additional AIM #2+) or all AIMs.
 */
export function buildMarketingCampaignPeriodChartSeries(params: {
  rows: readonly ComputedMarketingCampaignRow[];
  selectedCampaignId?: string | null;
  selectedAimId?: string | null;
  period: MarketingCampaignReportChartPeriod;
  todayIso: string;
  leads: readonly CrmLeadRecord[];
  admissions: readonly CrmAdmissionRecord[];
}): CampaignPeriodChartSeries {
  const chartType: "bar" | "line" = params.period === "today" ? "bar" : "line";

  let startIso = params.todayIso;
  const endIso = params.todayIso;
  if (params.period === "week") {
    const base = new Date(`${params.todayIso}T00:00:00Z`);
    base.setUTCDate(base.getUTCDate() - 6);
    startIso = base.toISOString().slice(0, 10);
  } else if (params.period === "month") {
    startIso = `${params.todayIso.slice(0, 7)}-01`;
  } else if (params.period === "all_time") {
    const startCandidates: string[] = [];
    for (const r of params.rows) {
      if (r.campaign.startingDate) startCandidates.push(r.campaign.startingDate);
      for (const rep of r.reports) {
        if (rep.reportDate) startCandidates.push(rep.reportDate);
      }
    }
    startCandidates.sort((a, b) => a.localeCompare(b));
    startIso = startCandidates[0] ?? getIstDateOffsetIso(-29);
  }

  const admissionsByLeadId = new Map<string, CrmAdmissionRecord[]>();
  for (const a of params.admissions) {
    const list = admissionsByLeadId.get(a.leadId) ?? [];
    list.push(a);
    admissionsByLeadId.set(a.leadId, list);
  }

  const selectedId =
    params.selectedCampaignId && params.selectedCampaignId !== "all"
      ? params.selectedCampaignId
      : null;

  // All-campaigns comparison on Today renders 1 Bar per campaign for Today
  if (!selectedId && params.period === "today") {
    const points: MarketingCampaignGraphPoint[] = params.rows.map((row) => {
      const c = row.campaign;
      const startDay = c.startingDate || "1970-01-01";
      const endDay = c.endingDate || "2099-12-31";
      const todayReps = row.reports.filter((rep) => rep.reportDate === params.todayIso);
      const repData = todayReps.reduce((s, r) => s + r.dataCollected, 0);
      const repSpent = todayReps.reduce((s, r) => s + r.amountSpent, 0);
      const repRev = todayReps.reduce((s, r) => s + r.revenueGenerated, 0);

      const srcToken = normalizeCampaignMatchToken(c.sourceName || c.campaignName);
      let todayLeadsCount = 0;
      let todayAdmRev = 0;
      for (const lead of params.leads) {
        const day = toIsoDay(lead.enquiryDate || lead.createdAt);
        if (day !== params.todayIso || day < startDay || day > endDay) continue;
        const matched =
          (c.sourceId && lead.sourceId === c.sourceId) ||
          Boolean(srcToken && normalizeCampaignMatchToken(lead.sourceName) === srcToken);
        if (!matched) continue;
        todayLeadsCount += 1;
        for (const adm of admissionsByLeadId.get(lead.id) ?? []) {
          todayAdmRev += adm.paidAmount > 0 ? adm.paidAmount : adm.packageAmount;
        }
      }

      const dataCollected = Math.max(repData, todayLeadsCount);
      const revenue = Math.max(repRev, todayAdmRev);
      const leadCost =
        repSpent > 0 && dataCollected > 0
          ? Math.round((repSpent / dataCollected) * 100) / 100
          : 0;
      const roas = repSpent > 0 ? Math.round((revenue / repSpent) * 100) / 100 : 0;

      return {
        key: c.id,
        label: c.campaignName,
        dataCollected,
        leadCost,
        amountSpent: repSpent,
        budget: c.budget,
        roas,
      };
    });
    return { chartType, startIso, endIso, points };
  }

  const targetRows = selectedId
    ? params.rows.filter((r) => r.campaign.id === selectedId)
    : params.rows;

  const bucketMap = new Map<
    string,
    { dataCollected: number; reportedData: number; amountSpent: number; revenue: number; budget: number }
  >();

  // Populate continuous calendar days for Week/Month/Today so the curved line chart shows a true trend
  if (params.period !== "all_time") {
    for (const day of enumerateIsoDays(startIso, endIso)) {
      bucketMap.set(day, {
        dataCollected: 0,
        reportedData: 0,
        amountSpent: 0,
        revenue: 0,
        budget: targetRows[0]?.campaign.budget ?? 0,
      });
    }
  }

  const ensureBucket = (day: string, budgetVal: number) => {
    const existing = bucketMap.get(day);
    if (existing) return existing;
    const created = {
      dataCollected: 0,
      reportedData: 0,
      amountSpent: 0,
      revenue: 0,
      budget: budgetVal,
    };
    bucketMap.set(day, created);
    return created;
  };

  const aimFilterId =
    params.selectedAimId && params.selectedAimId !== "all" ? params.selectedAimId : null;

  for (const row of targetRows) {
    const c = row.campaign;
    const selectedAimObj = aimFilterId
      ? row.allAims.find((a) => a.id === aimFilterId)
      : undefined;

    for (const rep of row.reports) {
      if (rep.reportDate < startIso || rep.reportDate > endIso) continue;
      const b = ensureBucket(rep.reportDate, c.budget);
      b.amountSpent += rep.amountSpent;
      b.revenue += rep.revenueGenerated;
      if (!aimFilterId) {
        const extraSum = (rep.aimUpdates ?? []).reduce((s, u) => s + u.count, 0);
        b.reportedData += rep.dataCollected + extraSum;
      } else if (aimFilterId === "primary") {
        b.reportedData += rep.dataCollected;
      } else {
        const matchUpdate = (rep.aimUpdates ?? []).find((u) => u.aimId === aimFilterId);
        b.reportedData += matchUpdate?.count ?? 0;
      }
    }

    const startDay = c.startingDate || "1970-01-01";
    const endDay = c.endingDate || "2099-12-31";
    const srcIdToCheck = selectedAimObj?.sourceId ?? c.sourceId;
    const srcTokenToCheck = normalizeCampaignMatchToken(
      selectedAimObj?.sourceName ||
        (!selectedAimObj?.sourceId ? c.sourceName || c.campaignName : ""),
    );

    if (srcIdToCheck || srcTokenToCheck) {
      for (const lead of params.leads) {
        const leadDay = toIsoDay(lead.enquiryDate || lead.createdAt);
        if (!leadDay || leadDay < startDay || leadDay > endDay) continue;
        if (leadDay < startIso || leadDay > endIso) continue;
        const matchesSource =
          (srcIdToCheck && lead.sourceId === srcIdToCheck) ||
          Boolean(srcTokenToCheck && normalizeCampaignMatchToken(lead.sourceName) === srcTokenToCheck);
        if (!matchesSource) continue;

        const adms = admissionsByLeadId.get(lead.id) ?? [];
        const isAdmLead = adms.length > 0 || resolveLeadCanonicalStage(lead) === "Admission";

        if (selectedAimObj?.aimDisplay.isAdmissionMetric) {
          if (isAdmLead) {
            const b = ensureBucket(leadDay, c.budget);
            b.dataCollected += 1;
          }
        } else {
          const b = ensureBucket(leadDay, c.budget);
          b.dataCollected += 1;
        }
        const bRev = ensureBucket(leadDay, c.budget);
        for (const a of adms) {
          bRev.revenue += a.paidAmount > 0 ? a.paidAmount : a.packageAmount;
        }
      }
    }
  }

  // For All Time when no date buckets fell inside map yet, ensure campaign start date exists
  if (bucketMap.size === 0 && targetRows.length > 0 && params.period === "all_time") {
    for (const r of targetRows) {
      if (r.campaign.startingDate) {
        ensureBucket(r.campaign.startingDate, r.campaign.budget);
      }
    }
  }

  const points = Array.from(bucketMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, val]) => {
      const dataCollected = Math.max(val.dataCollected, val.reportedData);
      const leadCost =
        val.amountSpent > 0 && dataCollected > 0
          ? Math.round((val.amountSpent / dataCollected) * 100) / 100
          : 0;
      const roas =
        val.amountSpent > 0 ? Math.round((val.revenue / val.amountSpent) * 100) / 100 : 0;
      return {
        key: day,
        label: params.period === "today" ? `Today (${formatIsoDayLabel(day)})` : formatIsoDayLabel(day),
        dataCollected,
        leadCost,
        amountSpent: val.amountSpent,
        budget: val.budget,
        roas,
      };
    });

  return { chartType, startIso, endIso, points };
}

export interface MarketingOverviewMetrics {
  readonly totalLeads: number;
  readonly unassignedLeadsCount: number;
  readonly isLowUnassignedLeads: boolean;
  readonly newLeads: number;
  readonly assignedLeads: number;
  readonly totalCalls: number;
  readonly connectedCalls: number;
  readonly pendingFollowups: number;
  readonly demoBookings: number;
  readonly admissions: number;
  readonly lostLeads: number;
  readonly activeCampaigns: number;
  readonly conversionRate: number;
  readonly followupCompletionRate: number;
  readonly demoConversionRate: number;
}

const NON_CONNECTED_CALL_OUTCOMES = new Set([
  "busy",
  "switch off",
  "call not responding",
  "call not attending",
  "call not connected",
  "not connected",
  "no answer",
  "unreachable",
  "failed",
  "not_connected",
]);

export function isConnectedMarketingCallLog(
  call: CrmCallLogRecord,
  lead?: CrmLeadRecord,
): boolean {
  const outcomeLower = call.outcome.trim().toLowerCase();
  if (outcomeLower === "connected") return true;
  if (NON_CONNECTED_CALL_OUTCOMES.has(outcomeLower)) return false;
  if (outcomeLower.length > 0) return true;
  if (!lead) return false;
  const canonical = resolveLeadCanonicalStage(lead);
  const stuckSet = new Set<string>(WAYTONE_STUCK_STAGES);
  return canonical !== "New Enquiry" && !stuckSet.has(canonical);
}

export function computeMarketingOverviewMetrics(params: {
  staffScopedLeads: readonly CrmLeadRecord[];
  allLeads?: readonly CrmLeadRecord[];
  unassignedLeadsCount: number;
  filteredCalls: readonly CrmCallLogRecord[];
  filteredFollowups: readonly CrmFollowupItem[];
  demos: readonly CrmDemoBookingRecord[];
  admissions: readonly CrmAdmissionRecord[];
  campaigns: readonly CrmMarketingCampaignRecord[];
  startIso: string;
  endIso: string;
  selectedStaffId: string;
}): MarketingOverviewMetrics {
  const start = params.startIso <= params.endIso ? params.startIso : params.endIso;
  const end = params.startIso <= params.endIso ? params.endIso : params.startIso;
  const inRange = (value: string | null | undefined) => {
    const day = toIsoDay(value);
    return Boolean(day) && day >= start && day <= end;
  };

  const processingSet = new Set<string>(WAYTONE_PROCESSING_STAGES);
  const deadSet = new Set<string>(WAYTONE_DEAD_END_STAGES);
  const scopedLeadMap = new Map(params.staffScopedLeads.map((l) => [l.id, l]));
  const lookupLeadMap = new Map((params.allLeads ?? params.staffScopedLeads).map((l) => [l.id, l]));

  const totalLeads = params.staffScopedLeads.length;
  const newLeads = params.staffScopedLeads.filter(
    (l) => resolveLeadCanonicalStage(l) === "New Enquiry",
  ).length;
  const assignedLeads = params.staffScopedLeads.filter((l) => Boolean(l.assignedTo)).length;
  const totalCalls = params.filteredCalls.length;
  const connectedCalls = params.filteredCalls.filter((c) =>
    isConnectedMarketingCallLog(c, lookupLeadMap.get(c.leadId)),
  ).length;

  // Pending Follow-ups = Processing Stage count (Follow-up, Demo Booked, Demo Completed, Interest)
  const pendingFollowups = params.staffScopedLeads.filter((l) =>
    processingSet.has(resolveLeadCanonicalStage(l)),
  ).length;

  // Demo Bookings = Pending For Demo class (Demo Booked stage or active Scheduled/In Progress/Rescheduled demo)
  const pendingDemoLeadIds = new Set<string>();
  for (const l of params.staffScopedLeads) {
    if (resolveLeadCanonicalStage(l) === "Demo Booked") {
      pendingDemoLeadIds.add(l.id);
    }
  }
  for (const d of params.demos) {
    if (
      d.status !== "Scheduled" &&
      d.status !== "In Progress" &&
      d.status !== "Rescheduled"
    ) {
      continue;
    }
    const belongsToStaff =
      params.selectedStaffId === "all"
        ? scopedLeadMap.has(d.leadId) || !d.leadId
        : scopedLeadMap.has(d.leadId) || d.counsellorId === params.selectedStaffId;
    if (!belongsToStaff) continue;
    const lead = lookupLeadMap.get(d.leadId);
    if (lead) {
      const canonical = resolveLeadCanonicalStage(lead);
      if (canonical === "Admission" || deadSet.has(canonical)) continue;
    }
    pendingDemoLeadIds.add(d.leadId);
  }
  const demoBookings = pendingDemoLeadIds.size;

  // Admissions in period & staff scope
  const admissionLeadIds = new Set<string>();
  for (const a of params.admissions) {
    if (!inRange(a.confirmedAt || a.paymentDate)) continue;
    if (
      params.selectedStaffId === "all" ||
      scopedLeadMap.has(a.leadId) ||
      a.counsellorId === params.selectedStaffId
    ) {
      admissionLeadIds.add(a.leadId);
    }
  }
  for (const l of params.staffScopedLeads) {
    if (
      resolveLeadCanonicalStage(l) === "Admission" &&
      inRange(l.updatedAt || l.enquiryDate || l.createdAt)
    ) {
      admissionLeadIds.add(l.id);
    }
  }
  const admissions = admissionLeadIds.size;

  // Lost Leads = Dead End Stage (Wrong Lead, Not Interested, Lost) in period & staff scope
  const calledLeadIds = new Set(params.filteredCalls.map((c) => c.leadId));
  const lostLeads = params.staffScopedLeads.filter((l) => {
    const canonical = resolveLeadCanonicalStage(l);
    const isDead = deadSet.has(canonical) || l.status === "Lost";
    if (!isDead) return false;
    return (
      inRange(l.updatedAt || l.lastContactedAt || l.enquiryDate || l.createdAt) ||
      calledLeadIds.has(l.id)
    );
  }).length;

  const activeCampaigns = params.campaigns.filter((c) => c.status === "Active").length;

  const completedFollowupLeads = new Set(
    params.filteredFollowups.filter((f) => f.status === "Completed").map((f) => f.leadId),
  ).size;
  const uniqueFollowupLeads = new Set(params.filteredFollowups.map((f) => f.leadId)).size;

  return {
    totalLeads,
    unassignedLeadsCount: params.unassignedLeadsCount,
    isLowUnassignedLeads: params.unassignedLeadsCount < 200,
    newLeads,
    assignedLeads,
    totalCalls,
    connectedCalls,
    pendingFollowups,
    demoBookings,
    admissions,
    lostLeads,
    activeCampaigns,
    conversionRate: totalLeads > 0 ? Math.min(100, Math.round((admissions / totalLeads) * 100)) : 0,
    followupCompletionRate:
      uniqueFollowupLeads > 0
        ? Math.round((completedFollowupLeads / uniqueFollowupLeads) * 100)
        : 0,
    demoConversionRate:
      demoBookings > 0 ? Math.min(100, Math.round((admissions / demoBookings) * 100)) : 0,
  };
}

export interface YesterdayTopPerformerSlide {
  readonly key: "demo" | "call_connected" | "followup";
  readonly categoryLabel: "Demo" | "Call Connect" | "Follow-up";
  readonly performerName: string;
  readonly count: number;
  readonly unitLabel: string;
}

export function buildYesterdayTopPerformerSlides(
  rows: ReadonlyArray<
    Pick<
      CounsellorOverallScoreboardRow,
      "fullName" | "demoConverted" | "callConnected" | "processingStageCount"
    >
  >,
): YesterdayTopPerformerSlide[] {
  const pickTop = (
    extractor: (row: {
      fullName: string;
      demoConverted: number;
      callConnected: number;
      processingStageCount: number;
    }) => number,
    fallbackLabel: string,
  ): { performerName: string; count: number } => {
    let bestName = fallbackLabel;
    let bestCount = 0;
    for (const r of rows) {
      const val = Number(extractor(r) || 0);
      if (val > bestCount) {
        bestCount = val;
        bestName = r.fullName.trim() || "Counsellor";
      }
    }
    return { performerName: bestName, count: bestCount };
  };

  const demoTop = pickTop((r) => r.demoConverted, "No demos yesterday");
  const callTop = pickTop((r) => r.callConnected, "No connected calls yesterday");
  const followupTop = pickTop((r) => r.processingStageCount, "No follow-ups yesterday");

  return [
    {
      key: "demo",
      categoryLabel: "Demo",
      performerName: demoTop.performerName,
      count: demoTop.count,
      unitLabel: demoTop.count === 1 ? "demo" : "demos",
    },
    {
      key: "call_connected",
      categoryLabel: "Call Connect",
      performerName: callTop.performerName,
      count: callTop.count,
      unitLabel: callTop.count === 1 ? "call" : "calls",
    },
    {
      key: "followup",
      categoryLabel: "Follow-up",
      performerName: followupTop.performerName,
      count: followupTop.count,
      unitLabel: followupTop.count === 1 ? "lead" : "leads",
    },
  ];
}
