// Supabase Edge Function: crm-admin-users
// Purpose: Server-side privileged staff account management for Waytone CRM (Create Staff, Assign Role,
//          Assign Team & Reporting Manager, Edit Staff Details, Activate/Deactivate Account, Reset Password).
// Security: Validates caller JWT against `Company CEO` role in `company_memberships`.
//           Rolls back Auth user automatically if profile/membership provisioning fails so no orphan Auth users exist.
//           Never trusts client-supplied role overrides or stores plaintext passwords.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return jsonResponse({ error: "Missing Supabase server configuration." }, 500);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return jsonResponse({ error: "Authentication token required." }, 401);
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  const { data: userData, error: userErr } = await callerClient.auth.getUser();
  const caller = userData?.user;
  if (userErr || !caller) {
    return jsonResponse({ error: "Invalid session token." }, 401);
  }

  const payload = (await req.json()) as {
    action: "create_staff" | "update_staff" | "toggle_status" | "reset_password" | "set_password";
    companyId: string;
    userId?: string;
    email?: string;
    password?: string;
    fullName?: string;
    phone?: string;
    roleName?: "Company CEO" | "Marketing Manager" | "Academic Counsellor" | "Demo Mentor";
    teamName?: string;
    reportingManagerId?: string | null;
    accountStatus?: "active" | "inactive";
    isActive?: boolean;
    redirectTo?: string;
  };

  if (!payload.companyId) {
    return jsonResponse({ error: "companyId is required." }, 400);
  }

  // Verify caller holds active Company CEO / Company Admin role inside companyId
  const { data: membershipRow } = await adminClient
    .from("company_memberships")
    .select("id, roles(name)")
    .eq("company_id", payload.companyId)
    .eq("user_id", caller.id)
    .eq("status", "active")
    .maybeSingle();

  const roleRelation = membershipRow?.roles as { name?: string } | null | undefined;
  const callerRoleName = (roleRelation?.name ?? "").trim().toLowerCase();
  const isAuthorized =
    callerRoleName === "company ceo" ||
    callerRoleName === "company admin" ||
    callerRoleName === "ceo";

  if (!isAuthorized) {
    return jsonResponse({ error: "Only Company CEO can manage Waytone CRM staff accounts." }, 403);
  }

  if (payload.action === "create_staff") {
    if (!payload.email || !payload.password || !payload.fullName || !payload.roleName) {
      return jsonResponse({ error: "Email, password, fullName, and roleName are required." }, 400);
    }
    if (payload.password.length < 8) {
      return jsonResponse({ error: "Password must be at least 8 characters long." }, 400);
    }

    const cleanEmail = payload.email.trim().toLowerCase();
    const initialStatus = payload.accountStatus === "inactive" ? "inactive" : "active";

    const { data: createdAuth, error: createErr } = await adminClient.auth.admin.createUser({
      email: cleanEmail,
      password: payload.password,
      email_confirm: true,
      ...(initialStatus === "inactive" ? { ban_duration: "876000h" } : {}),
      user_metadata: { full_name: payload.fullName.trim() },
    });

    if (createErr || !createdAuth?.user) {
      return jsonResponse({ error: createErr?.message ?? "Failed to create Auth user." }, 400);
    }

    const newUserId = createdAuth.user.id;

    // Atomically provision user_profiles, company_memberships, crm_team_members, and audit logs.
    // Roll back Auth account on failure so no orphaned Auth user can remain without a staff profile.
    const { error: provisionErr } = await adminClient.rpc("admin_provision_waytone_staff_profile", {
      p_company_id: payload.companyId,
      p_user_id: newUserId,
      p_actor_id: caller.id,
      p_full_name: payload.fullName.trim(),
      p_email: cleanEmail,
      p_phone: payload.phone?.trim() ?? "",
      p_role_name: payload.roleName,
      p_team_name: payload.teamName?.trim() ?? "",
      p_reporting_manager_id: payload.reportingManagerId || null,
      p_status: initialStatus,
    });

    if (provisionErr) {
      await adminClient.auth.admin.deleteUser(newUserId);
      return jsonResponse(
        { error: `Staff profile provisioning failed cleanly (rolled back): ${provisionErr.message}` },
        400,
      );
    }

    return jsonResponse({ userId: newUserId, status: initialStatus });
  }

  if (payload.action === "update_staff" && payload.userId) {
    if (payload.userId === caller.id && payload.accountStatus === "inactive") {
      return jsonResponse({ error: "You cannot deactivate your own active CEO session." }, 400);
    }

    const clearManager = payload.reportingManagerId === "" || payload.reportingManagerId === null;
    const { error: updateErr } = await adminClient.rpc("admin_update_waytone_staff_profile", {
      p_company_id: payload.companyId,
      p_user_id: payload.userId,
      p_actor_id: caller.id,
      p_full_name: payload.fullName?.trim() ?? null,
      p_phone: payload.phone !== undefined ? payload.phone.trim() : null,
      p_role_name: payload.roleName ?? null,
      p_team_name: payload.teamName !== undefined ? payload.teamName.trim() : null,
      p_reporting_manager_id: payload.reportingManagerId || null,
      p_clear_manager: clearManager,
      p_status: payload.accountStatus ?? null,
    });

    if (updateErr) {
      return jsonResponse({ error: updateErr.message }, 400);
    }

    if (payload.fullName || payload.accountStatus) {
      await adminClient.auth.admin.updateUserById(payload.userId, {
        ...(payload.fullName ? { user_metadata: { full_name: payload.fullName.trim() } } : {}),
        ...(payload.accountStatus
          ? { ban_duration: payload.accountStatus === "inactive" ? "876000h" : "none" }
          : {}),
      });
    }

    return jsonResponse({ updated: true });
  }

  if (payload.action === "toggle_status" && payload.userId) {
    if (payload.userId === caller.id && !payload.isActive) {
      return jsonResponse({ error: "You cannot deactivate your own active CEO account." }, 400);
    }

    const statusStr = payload.isActive ? "active" : "inactive";
    const { error: toggleErr } = await adminClient.rpc("admin_update_waytone_staff_profile", {
      p_company_id: payload.companyId,
      p_user_id: payload.userId,
      p_actor_id: caller.id,
      p_status: statusStr,
    });

    if (toggleErr) {
      return jsonResponse({ error: toggleErr.message }, 400);
    }

    await adminClient.auth.admin.updateUserById(payload.userId, {
      ban_duration: payload.isActive ? "none" : "876000h",
    });

    return jsonResponse({ status: statusStr });
  }

  if (payload.action === "set_password" && payload.userId && payload.password) {
    if (payload.password.length < 8) {
      return jsonResponse({ error: "New password must be at least 8 characters long." }, 400);
    }

    const { error: pwErr } = await adminClient.auth.admin.updateUserById(payload.userId, {
      password: payload.password,
    });
    if (pwErr) {
      return jsonResponse({ error: pwErr.message }, 400);
    }

    await Promise.all([
      adminClient.from("crm_audit_logs").insert({
        company_id: payload.companyId,
        action: "staff_password_updated_by_ceo",
        actor_id: caller.id,
        metadata: { target_user_id: payload.userId },
      }),
      adminClient.from("audit_logs").insert({
        company_id: payload.companyId,
        user_id: caller.id,
        action: "staff_password_updated_by_ceo",
        module: "auth_users",
        record_type: "staff_account",
        record_id: payload.userId,
        new_values: { reset_method: "ceo_admin_override" },
      }),
    ]);

    return jsonResponse({ passwordUpdated: true });
  }

  if (payload.action === "reset_password" && payload.email) {
    const cleanEmail = payload.email.trim().toLowerCase();
    const { error: resetErr } = await adminClient.auth.resetPasswordForEmail(
      cleanEmail,
      payload.redirectTo ? { redirectTo: payload.redirectTo } : undefined,
    );
    if (resetErr) {
      return jsonResponse({ error: resetErr.message }, 400);
    }

    await adminClient.from("audit_logs").insert({
      company_id: payload.companyId,
      user_id: caller.id,
      action: "staff_password_reset_email_sent",
      module: "auth_users",
      record_type: "staff_account",
      record_id: payload.userId ?? null,
      new_values: { email: cleanEmail },
    });

    return jsonResponse({ sent: true });
  }

  return jsonResponse({ error: "Unsupported user management action." }, 400);
});
