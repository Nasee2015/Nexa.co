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
      totalStudents: 0,
      newAdmissions: 0,
      activeBatches: 0,
      totalMentors: 0,
      todaysAttendancePercentage: null,
      pendingFeesAmount: null,
    },
    admissions: {
      newEnquiries: 0,
      contacted: 0,
      interested: 0,
      demoBooked: 0,
      admissionCompleted: 0,
    },
    students: {
      totalStudents: 0,
      activeStudents: 0,
      inactiveStudents: 0,
      courseWiseCounts: [],
    },
    batches: {
      activeBatches: 0,
      upcomingBatches: 0,
      completedBatches: 0,
      availableSeats: 0,
    },
    attendance: {
      presentToday: 0,
      absentToday: 0,
      onLeave: 0,
      attendancePercentage: null,
    },
    finance: {
      totalFeeCollection: 0,
      pendingFees: 0,
      monthlyIncome: 0,
      monthlyExpenses: 0,
    },
    tasks: {
      pendingTasks: 0,
      inProgress: 0,
      completed: 0,
      overdue: 0,
    },
    recentActivities: [],
  };
}

const EXPECTED_OPERATIONAL_TABLES = [
  "students",
  "admissions",
  "batches",
  "mentors",
  "attendance_records",
  "fee_records",
  "tasks",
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
 * Fetches live operational counts from Supabase when database tables exist.
 * Falls back cleanly to zero-valued empty structures until module tables are created.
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
  const hasAnyTable = EXPECTED_OPERATIONAL_TABLES.some((table) =>
    availableTables.has(table),
  );

  if (!hasAnyTable) {
    return createEmptyDashboardSnapshot(
      "Connected to Supabase. Operational tables are not created yet; displaying empty state.",
      { hasDatabaseTables: false, isDatabaseConfigured: true },
    );
  }

  const [totalStudents, newAdmissions, activeBatches, totalMentors] = await Promise.all([
    countTableRows(availableTables, "students"),
    countTableRows(availableTables, "admissions"),
    countTableRows(availableTables, "batches"),
    countTableRows(availableTables, "mentors"),
  ]);

  const emptyBase = createEmptyDashboardSnapshot(
    "Live operational counts loaded from Supabase.",
    { hasDatabaseTables: true, isDatabaseConfigured: true },
  );

  return {
    ...emptyBase,
    overview: {
      ...emptyBase.overview,
      totalStudents,
      newAdmissions,
      activeBatches,
      totalMentors,
    },
    students: {
      ...emptyBase.students,
      totalStudents,
    },
    batches: {
      ...emptyBase.batches,
      activeBatches,
    },
  };
}
