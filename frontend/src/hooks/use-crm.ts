import { useCallback, useEffect, useState } from "react";
import {
  createEmptyCrmWorkspaceSnapshot,
  fetchCrmWorkspaceSnapshot,
} from "@/services";
import type { CrmWorkspaceSnapshot } from "@/types";
import { mapAuthRoleToCrmRoleKey, normalizeErrorMessage } from "@/utils";
import { useAuth } from "./use-auth";

export interface UseCrmWorkspaceResult {
  workspace: CrmWorkspaceSnapshot;
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useCrmWorkspace(): UseCrmWorkspaceResult {
  const { session } = useAuth();
  const [workspace, setWorkspace] = useState<CrmWorkspaceSnapshot>(() =>
    createEmptyCrmWorkspaceSnapshot("Loading Waytone CRM workspace..."),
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
        const snapshot = await fetchCrmWorkspaceSnapshot();
        if (!isCancelled) {
          setError(null);
          setWorkspace(
            session
              ? { ...snapshot, roleKey: mapAuthRoleToCrmRoleKey(session.role) }
              : snapshot,
          );
        }
      } catch (err) {
        if (!isCancelled) {
          setError(normalizeErrorMessage(err, "Unable to load CRM workspace."));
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
  }, [reloadToken, session]);

  return { workspace, isLoading, error, refresh };
}
