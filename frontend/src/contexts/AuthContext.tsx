import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  getSupabaseConfigurationSummary,
  resolveStaffSessionFromSupabaseUser,
  signInWithEmailPassword,
  signOutStaffSession,
  supabase,
} from "@/services";
import type { AuthenticatedStaffSession } from "@/types";
import { normalizeErrorMessage } from "@/utils";
import { AuthContext } from "./auth-context";

export function AuthProvider({ children }: { children: ReactNode }) {
  const config = useMemo(() => getSupabaseConfigurationSummary(), []);
  const [session, setSession] = useState<AuthenticatedStaffSession | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(config.isConfigured && supabase));
  const [authError, setAuthError] = useState<string | null>(null);

  const hydrateCurrentSession = useCallback(async () => {
    if (!config.isConfigured || !supabase) {
      setSession(null);
      setIsLoading(false);
      return;
    }

    try {
      const { data } = await supabase.auth.getSession();
      const user = data?.session?.user ?? null;
      if (!user) {
        setSession(null);
        setAuthError(null);
        return;
      }
      const verified = await resolveStaffSessionFromSupabaseUser(user);
      setSession(verified);
      setAuthError(null);
    } catch (err) {
      setSession(null);
      setAuthError(normalizeErrorMessage(err, "Unable to verify authenticated staff session."));
    } finally {
      setIsLoading(false);
    }
  }, [config.isConfigured]);

  useEffect(() => {
    if (!config.isConfigured || !supabase) {
      return;
    }

    let cancelled = false;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (cancelled) return;
        const user = data?.session?.user ?? null;
        if (!user) {
          setSession(null);
          setAuthError(null);
          return;
        }
        const verified = await resolveStaffSessionFromSupabaseUser(user);
        if (!cancelled) {
          setSession(verified);
          setAuthError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSession(null);
          setAuthError(normalizeErrorMessage(err, "Unable to verify authenticated staff session."));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, nextAuthSession) => {
      if (event === "SIGNED_OUT" || !nextAuthSession?.user) {
        setSession(null);
        setAuthError(null);
        setIsLoading(false);
        return;
      }

      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
        void hydrateCurrentSession();
      }
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [config.isConfigured, hydrateCurrentSession]);

  const signIn = useCallback(async (email: string, password: string, rememberMe = true) => {
    setAuthError(null);
    const verified = await signInWithEmailPassword(email, password, rememberMe);
    setSession(verified);
    return verified;
  }, []);

  const signOut = useCallback(async () => {
    await signOutStaffSession();
    setSession(null);
    setAuthError(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      isLoading,
      isConfigured: config.isConfigured,
      configMessage: config.message,
      authError,
      signIn,
      signOut,
      refreshSession: hydrateCurrentSession,
    }),
    [authError, config.isConfigured, config.message, hydrateCurrentSession, isLoading, session, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
