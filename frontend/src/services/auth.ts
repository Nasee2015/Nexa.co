import type { User } from "@supabase/supabase-js";
import type { AuthenticatedStaffSession } from "@/types";
import { resolveWaytoneRoleFromDbName, WAYTONE_ROLE_LABELS } from "@/utils";
import { getSupabaseConfigurationSummary, supabase } from "./supabase";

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

  const [{ data: adminRow, error: adminErr }, { data: companyRow, error: companyErr }] =
    await Promise.all([
      supabase
        .from("platform_admins")
        .select("id, status")
        .eq("user_id", user.id)
        .eq("status", "active")
        .maybeSingle(),
      supabase.from("companies").select("id").eq("slug", "waytone").maybeSingle(),
    ]);

  if (companyErr) {
    throw new Error(
      `Database authorization check failed (${companyErr.message}). Ensure Supabase CRM migrations are executed.`,
    );
  }
  if (adminErr) {
    throw new Error(adminErr.message);
  }

  const companyId = companyRow?.id;
  if (!companyId) {
    throw new Error("Waytone company record is missing in the database.");
  }

  const [{ data: membershipRow }, { data: profileRow }] = await Promise.all([
    supabase
      .from("company_memberships")
      .select("id, status, roles(name)")
      .eq("company_id", companyId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("user_profiles")
      .select("full_name, phone, alternate_phone, account_status")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  const isPlatformAdmin = Boolean(adminRow?.id);

  if (!isPlatformAdmin && (!membershipRow || membershipRow.status !== "active")) {
    await supabase.auth.signOut();
    throw new Error(
      "Your Waytone staff membership is inactive or unassigned. Contact an administrator.",
    );
  }

  const accountStatus =
    (profileRow?.account_status as AuthenticatedStaffSession["accountStatus"] | undefined) ??
    "active";
  if (!isPlatformAdmin && accountStatus !== "active") {
    await supabase.auth.signOut();
    throw new Error("Your account is deactivated. Contact your Waytone CEO.");
  }

  const roleRelation = membershipRow?.roles as { name?: string } | null | undefined;
  const verifiedRole = resolveWaytoneRoleFromDbName(
    roleRelation?.name,
    isPlatformAdmin,
  );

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
    companyId,
    membershipId: membershipRow?.id ?? null,
    role: verifiedRole,
    roleLabel: WAYTONE_ROLE_LABELS[verifiedRole],
    isPlatformAdmin,
    accountStatus,
  };
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
): Promise<AuthenticatedStaffSession> {
  const config = getSupabaseConfigurationSummary();
  if (!config.isConfigured || !supabase) {
    throw new Error(
      "Authentication service is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your environment.",
    );
  }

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
