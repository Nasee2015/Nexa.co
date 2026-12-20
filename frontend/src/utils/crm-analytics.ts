import { getCurrentIstMonthKey, toIstDateIso } from "./date";
import type {
  CrmAdmissionRecord,
  CrmCallLogRecord,
  CrmDemoBookingRecord,
  CrmFollowupItem,
  CrmLeadRecord,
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
