import { useCallback, useEffect, useState } from "react";
import {
  fetchCrmAdmissionRecords,
  fetchCrmCallLogs,
  fetchCrmCallStats,
  fetchCrmFaqs,
  fetchCrmLeaderboard,
  fetchCrmPointTransactions,
  fetchCrmStaffDirectory,
  fetchLeadDeleteRequests,
  fetchRoleScopedDemos,
  type CrmCallStatsSummary,
} from "@/services";
import type {
  CrmAdmissionRecord,
  CrmCallLogRecord,
  CrmDemoBookingRecord,
  CrmEmployeeOption,
  CrmFaqRecord,
  CrmLeaderboardEntry,
  CrmLeadDeleteRequestRecord,
  CrmPointTransactionRecord,
  StaffAccountRecord,
} from "@/types";
import { normalizeErrorMessage } from "@/utils";
import { useAuth } from "./use-auth";

export interface CrmRoleOperationsData {
  callStats: CrmCallStatsSummary;
  callLogs: CrmCallLogRecord[];
  admissions: CrmAdmissionRecord[];
  leaderboard: CrmLeaderboardEntry[];
  pointTransactions: CrmPointTransactionRecord[];
  demos: CrmDemoBookingRecord[];
  faqs: CrmFaqRecord[];
  staffDirectory: StaffAccountRecord[];
  leadDeleteRequests: CrmLeadDeleteRequestRecord[];
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useCrmRoleOperations(
  companyId: string | null,
  employees: readonly CrmEmployeeOption[],
): CrmRoleOperationsData {
  const { session } = useAuth();
  const [reloadToken, setReloadToken] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [callStats, setCallStats] = useState<CrmCallStatsSummary>({
    totalCalls: 0,
    connectedCalls: 0,
    staffCallCounts: [],
    myTotalCallsToday: 0,
    myConnectedCalls: 0,
  });
  const [callLogs, setCallLogs] = useState<CrmCallLogRecord[]>([]);
  const [admissions, setAdmissions] = useState<CrmAdmissionRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<CrmLeaderboardEntry[]>([]);
  const [pointTransactions, setPointTransactions] = useState<CrmPointTransactionRecord[]>([]);
  const [demos, setDemos] = useState<CrmDemoBookingRecord[]>([]);
  const [faqs, setFaqs] = useState<CrmFaqRecord[]>([]);
  const [staffDirectory, setStaffDirectory] = useState<StaffAccountRecord[]>([]);
  const [leadDeleteRequests, setLeadDeleteRequests] = useState<CrmLeadDeleteRequestRecord[]>([]);

  const refresh = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadToken((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!companyId || !session) {
      return;
    }

    let isCancelled = false;

    async function load() {
      try {
        const [callsRes, callLogRes, admRes, lbRes, ptRes, demoRes, faqRes, staffRes, delReqRes] = await Promise.all([
          fetchCrmCallStats(companyId!, session!.userId),
          fetchCrmCallLogs(companyId!, employees),
          fetchCrmAdmissionRecords(companyId!, employees),
          fetchCrmLeaderboard(companyId!),
          fetchCrmPointTransactions(companyId!, employees),
          fetchRoleScopedDemos(companyId!, session, employees),
          fetchCrmFaqs(companyId!),
          session!.role === "ceo" ||
          session!.role === "marketing_manager" ||
          session!.role === "academic_counsellor"
            ? fetchCrmStaffDirectory(companyId!)
            : Promise.resolve([]),
          fetchLeadDeleteRequests(companyId!, employees),
        ]);

        if (!isCancelled) {
          setCallStats(callsRes);
          setCallLogs(callLogRes);
          setAdmissions(admRes);
          setLeaderboard(lbRes);
          setPointTransactions(ptRes);
          setDemos(demoRes);
          setFaqs(faqRes);
          setStaffDirectory(staffRes);
          setLeadDeleteRequests(delReqRes);
        }
      } catch (err) {
        if (!isCancelled) {
          setError(normalizeErrorMessage(err));
        }
      } finally {
        if (!isCancelled) {
          setIsLoading(false);
        }
      }
    }

    void load();
    return () => {
      isCancelled = true;
    };
  }, [companyId, employees, reloadToken, session]);

  return {
    callStats,
    callLogs,
    admissions,
    leaderboard,
    pointTransactions,
    demos,
    faqs,
    staffDirectory,
    leadDeleteRequests,
    isLoading,
    error,
    refresh,
  };
}
