import type { User } from "@supabase/supabase-js";
import type { AuthenticatedStaffSession } from "@/types";
import { resolveWaytoneRoleFromDbName, WAYTONE_ROLE_LABELS } from "@/utils";
import {
  getSupabaseConfigurationSummary,
  setAuthRememberMePreference,
  supabase,
} from "./supabase";

function isMissingTableError(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    msg.includes("could not find the table") ||
    msg.includes("does not exist")
  );
}

export async function resolveStaffSessionFromSupabaseUser(
  user: User,
): Promise<AuthenticatedStaffSession> {
  const config = getSupabaseConfigurationSummary();
  if (!config.isConfigured || !supabase) {
    throw new Error(config.message);
  }

  // Record last login timestamp cleanly when RPC exists
  try {
    await supabase.rpc("sync_user_last_login");
  } catch {
    // Non-blocking until migration is applied.
  }

  const [{ data: membershipRow, error: membershipErr }, { data: profileRow, error: profileErr }] =
    await Promise.all([
      supabase
        .from("company_memberships")
        .select("id, company_id, status, roles(name)")
        .eq("user_id", user.id)
        .order("status", { ascending: true })
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("user_profiles")
        .select("full_name, phone, alternate_phone, account_status")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

  if (isMissingTableError(membershipErr) || isMissingTableError(profileErr)) {
    throw new Error(
      "Waytone CRM staff profile and role tables (company_memberships, user_profiles, roles) are not deployed on Supabase yet. Run the Waytone CRM database migrations in Supabase SQL Editor.",
    );
  }

  if (membershipErr) {
    throw new Error(`Database authorization check failed (${membershipErr.message}).`);
  }

  if (profileErr) {
    throw new Error(`Staff profile check failed (${profileErr.message}).`);
  }

  if (!membershipRow || membershipRow.status !== "active") {
    await supabase.auth.signOut();
    throw new Error(
      "Your Waytone staff membership is inactive or unassigned. Contact the Waytone CEO.",
    );
  }

  const accountStatus =
    (profileRow?.account_status as AuthenticatedStaffSession["accountStatus"] | undefined) ??
    "active";
  if (accountStatus !== "active") {
    await supabase.auth.signOut();
    throw new Error("Your account is deactivated. Contact your Waytone CEO.");
  }

  const roleRelation = membershipRow.roles as { name?: string } | null | undefined;
  const verifiedRole = resolveWaytoneRoleFromDbName(roleRelation?.name, false);

  const metaName =
    typeof user.user_metadata?.full_name === "string" ? user.user_metadata.full_name : "";

  return {
    userId: user.id,
    email: user.email ?? "",
    fullName:
      profileRow?.full_name ||
      metaName ||
      (user.email ? user.email.split("@")[0] : "Waytone Staff"),
    phone: profileRow?.phone || profileRow?.alternate_phone || "",
    companyId: membershipRow.company_id,
    membershipId: membershipRow.id,
    role: verifiedRole,
    roleLabel: WAYTONE_ROLE_LABELS[verifiedRole],
    isPlatformAdmin: false,
    accountStatus,
  };
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
  rememberMe = true,
): Promise<AuthenticatedStaffSession> {
  const config = getSupabaseConfigurationSummary();
  if (!config.isConfigured || !supabase) {
    throw new Error(
      "Authentication service is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.",
    );
  }

  setAuthRememberMePreference(rememberMe);

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });

  if (error || !data.user) {
    throw new Error(error?.message ?? "Invalid email or password.");
  }

  return resolveStaffSessionFromSupabaseUser(data.user);
}

export async function signOutStaffSession(): Promise<void> {
  if (!supabase) {
    return;
  }
  await supabase.auth.signOut();
}

export async function requestPasswordResetEmail(
  email: string,
  redirectTo: string,
): Promise<void> {
  const config = getSupabaseConfigurationSummary();
  if (!config.isConfigured || !supabase) {
    throw new Error(config.message);
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo,
  });
  if (error) {
    throw new Error(error.message);
  }
}

export async function updateStaffPassword(newPassword: string): Promise<void> {
  const config = getSupabaseConfigurationSummary();
  if (!config.isConfigured || !supabase) {
    throw new Error(config.message);
  }

  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    throw new Error(error.message);
  }
}
