import { useCallback, useEffect, useState } from "react";
import {
  createEmptyDashboardSnapshot,
  fetchWaytoneDashboardSnapshot,
} from "@/services";
import type { DashboardSnapshot } from "@/types";

export interface UseDashboardResult {
  data: DashboardSnapshot;
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useDashboard(): UseDashboardResult {
  const [data, setData] = useState<DashboardSnapshot>(() =>
    createEmptyDashboardSnapshot("Initializing dashboard metrics..."),
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState<number>(0);

  const refresh = useCallback(() => {
    setIsLoading(true);
    setError(null);
    setReloadToken((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let isCancelled = false;

    async function load() {
      try {
        const snapshot = await fetchWaytoneDashboardSnapshot();
        if (!isCancelled) {
          setError(null);
          setData(snapshot);
        }
      } catch (err) {
        if (!isCancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load Waytone dashboard summary.",
          );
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
  }, [reloadToken]);

  return { data, isLoading, error, refresh };
}
