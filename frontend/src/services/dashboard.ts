import type { DashboardSnapshot } from "@/types";
import { getSupabaseEnvStatus } from "@/utils";
import { getSupabaseConfigurationSummary, supabase } from "./supabase";

export function createEmptyDashboardSnapshot(
  statusMessage: string,
  options: { hasDatabaseTables?: boolean; isDatabaseConfigured?: boolean } = {},
): DashboardSnapshot {
  return {
    hasDatabaseTables: options.hasDatabaseTables ?? false,
    isDatabaseConfigured: options.isDatabaseConfigured ?? false,
    statusMessage,
    overview: {
      totalLeads: 0,
      newEnquiries: 0,
      activeFollowups: 0,
      demoBookings: 0,
      admissionsConverted: 0,
      conversionRate: 0,
    },
    admissions: {
      newEnquiries: 0,
      contacted: 0,
      interested: 0,
      demoBooked: 0,
      admissionCompleted: 0,
    },
    demos: {
      scheduledDemos: 0,
      attendedCompleted: 0,
      noShowCancelled: 0,
      reportsSubmitted: 0,
    },
    team: {
      activeStaff: 0,
      callsLogged: 0,
      completedFollowups: 0,
      approvedPoints: 0,
    },
    recentActivities: [],
  };
}

const EXPECTED_CRM_TABLES = [
  "leads",
  "lead_followups",
  "lead_interactions",
  "crm_demos",
  "crm_demo_reports",
  "company_memberships",
] as const;

async function inspectAvailableSchemaTables(): Promise<Set<string>> {
  const env = getSupabaseEnvStatus();
  if (!env.isConfigured) {
    return new Set();
  }

  try {
    const response = await fetch(`${env.url.replace(/\/+$/, "")}/rest/v1/`, {
      headers: {
        apikey: env.anonKey,
        Accept: "application/openapi+json",
      },
    });
    if (!response.ok) {
      return new Set();
    }

    const spec = (await response.json()) as { paths?: Record<string, unknown> };
    const tableNames = new Set<string>();
    for (const pathKey of Object.keys(spec.paths ?? {})) {
      const normalized = pathKey.replace(/^\//, "").trim();
      if (normalized) {
        tableNames.add(normalized);
      }
    }
    return tableNames;
  } catch {
    return new Set();
  }
}

async function countTableRows(
  availableTables: Set<string>,
  tableName: string,
): Promise<number> {
  if (!supabase || !availableTables.has(tableName)) {
    return 0;
  }

  const { count, error } = await supabase
    .from(tableName)
    .select("*", { count: "exact", head: true });

  if (error || typeof count !== "number") {
    return 0;
  }
  return count;
}

/**
 * Fetches live CRM metrics from Supabase when CRM tables exist.
 * Falls back cleanly to zero-valued empty structures without demo data.
 */
export async function fetchWaytoneDashboardSnapshot(): Promise<DashboardSnapshot> {
  const configSummary = getSupabaseConfigurationSummary();
  if (!configSummary.isConfigured || !supabase) {
    return createEmptyDashboardSnapshot(
      "Database environment not configured; displaying zero-value empty state.",
      { hasDatabaseTables: false, isDatabaseConfigured: false },
    );
  }

  const availableTables = await inspectAvailableSchemaTables();
  const hasAnyTable = EXPECTED_CRM_TABLES.some((table) => availableTables.has(table));

  if (!hasAnyTable) {
    return createEmptyDashboardSnapshot(
      "Connected to Supabase. CRM database tables are not deployed yet; displaying empty state.",
      { hasDatabaseTables: false, isDatabaseConfigured: true },
    );
  }

  const [totalLeads, activeFollowups, demoBookings, activeStaff, callsLogged, reportsSubmitted] =
    await Promise.all([
      countTableRows(availableTables, "leads"),
      countTableRows(availableTables, "lead_followups"),
      countTableRows(availableTables, "crm_demos"),
      countTableRows(availableTables, "company_memberships"),
      countTableRows(availableTables, "lead_interactions"),
      countTableRows(availableTables, "crm_demo_reports"),
    ]);

  const emptyBase = createEmptyDashboardSnapshot("Live CRM operational counts loaded.", {
    hasDatabaseTables: true,
    isDatabaseConfigured: true,
  });

  return {
    ...emptyBase,
    overview: {
      ...emptyBase.overview,
      totalLeads,
      activeFollowups,
      demoBookings,
    },
    demos: {
      ...emptyBase.demos,
      scheduledDemos: demoBookings,
      reportsSubmitted,
    },
    team: {
      ...emptyBase.team,
      activeStaff,
      callsLogged,
    },
  };
}
