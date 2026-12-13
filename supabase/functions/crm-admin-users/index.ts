// Supabase Edge Function: crm-admin-users
// Purpose: Server-side privileged staff account management for Waytone CRM (Create Staff, Assign Role,
//          Edit Staff Details, Activate/Deactivate Account, Reset Password).
// Security: Validates caller JWT against `platform_admins` OR `Company CEO` role in `company_memberships`.
//           Never trust client-supplied role overrides.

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
    action: "create_staff" | "update_staff" | "toggle_status" | "reset_password";
    companyId: string;
    userId?: string;
    email?: string;
    password?: string;
    fullName?: string;
    phone?: string;
    roleName?: "Company CEO" | "Marketing Manager" | "Academic Counsellor" | "Demo Mentor";
    isActive?: boolean;
  };

  if (!payload.companyId) {
    return jsonResponse({ error: "companyId is required." }, 400);
  }

  // Verify caller is Platform Admin OR active Company CEO / Company Admin inside companyId
  const [{ data: adminRow }, { data: membershipRow }] = await Promise.all([
    adminClient
      .from("platform_admins")
      .select("id")
      .eq("user_id", caller.id)
      .eq("status", "active")
      .maybeSingle(),
    adminClient
      .from("company_memberships")
      .select("id, roles(name)")
      .eq("company_id", payload.companyId)
      .eq("user_id", caller.id)
      .eq("status", "active")
      .maybeSingle(),
  ]);

  const roleRelation = membershipRow?.roles as { name?: string } | null | undefined;
  const callerRoleName = (roleRelation?.name ?? "").trim().toLowerCase();
  const isAuthorized =
    Boolean(adminRow?.id) ||
    callerRoleName === "company ceo" ||
    callerRoleName === "company admin";

  if (!isAuthorized) {
    return jsonResponse({ error: "Only Company CEO or Super Admin can manage CRM users." }, 403);
  }

  if (payload.action === "create_staff") {
    if (!payload.email || !payload.password || !payload.fullName || !payload.roleName) {
      return jsonResponse({ error: "Email, password, fullName, and roleName are required." }, 400);
    }

    const { data: roleRow, error: roleErr } = await adminClient
      .from("roles")
      .select("id")
      .is("company_id", null)
      .eq("name", payload.roleName)
      .single();

    if (roleErr || !roleRow?.id) {
      return jsonResponse({ error: `Role "${payload.roleName}" not found.` }, 400);
    }

    const { data: createdAuth, error: createErr } = await adminClient.auth.admin.createUser({
      email: payload.email.trim().toLowerCase(),
      password: payload.password,
      email_confirm: true,
      user_metadata: { full_name: payload.fullName.trim() },
    });

    if (createErr || !createdAuth?.user) {
      return jsonResponse({ error: createErr?.message ?? "Failed to create Auth user." }, 400);
    }

    const newUserId = createdAuth.user.id;

    await adminClient.from("user_profiles").upsert({
      id: newUserId,
      full_name: payload.fullName.trim(),
      email: payload.email.trim().toLowerCase(),
      phone: payload.phone?.trim() ?? null,
      alternate_phone: payload.phone?.trim() ?? null,
      account_status: "active",
    });

    await adminClient.from("company_memberships").upsert({
      company_id: payload.companyId,
      user_id: newUserId,
      role_id: roleRow.id,
      designation: payload.roleName,
      status: "active",
    });

    await adminClient.from("crm_audit_logs").insert({
      company_id: payload.companyId,
      action: "staff_created",
      actor_id: caller.id,
      metadata: { target_user_id: newUserId, role_name: payload.roleName },
    });

    return jsonResponse({ userId: newUserId });
  }

  if (payload.action === "update_staff" && payload.userId) {
    if (payload.fullName || payload.phone !== undefined) {
      await adminClient
        .from("user_profiles")
        .update({
          ...(payload.fullName ? { full_name: payload.fullName.trim() } : {}),
          ...(payload.phone !== undefined ? { phone: payload.phone.trim() || null } : {}),
        })
        .eq("id", payload.userId);
    }

    if (payload.roleName) {
      const { data: roleRow } = await adminClient
        .from("roles")
        .select("id")
        .is("company_id", null)
        .eq("name", payload.roleName)
        .single();

      if (roleRow?.id) {
        await adminClient
          .from("company_memberships")
          .update({ role_id: roleRow.id, designation: payload.roleName })
          .eq("company_id", payload.companyId)
          .eq("user_id", payload.userId);
      }
    }

    await adminClient.from("crm_audit_logs").insert({
      company_id: payload.companyId,
      action: "staff_updated",
      actor_id: caller.id,
      metadata: { target_user_id: payload.userId, role_name: payload.roleName },
    });

    return jsonResponse({ updated: true });
  }

  if (payload.action === "toggle_status" && payload.userId) {
    const statusStr = payload.isActive ? "active" : "inactive";

    await adminClient
      .from("company_memberships")
      .update({ status: statusStr })
      .eq("company_id", payload.companyId)
      .eq("user_id", payload.userId);

    await adminClient
      .from("user_profiles")
      .update({ account_status: statusStr })
      .eq("id", payload.userId);

    await adminClient.from("crm_audit_logs").insert({
      company_id: payload.companyId,
      action: payload.isActive ? "staff_activated" : "staff_deactivated",
      actor_id: caller.id,
      metadata: { target_user_id: payload.userId },
    });

    return jsonResponse({ status: statusStr });
  }

  if (payload.action === "reset_password" && payload.email) {
    const { error: resetErr } = await adminClient.auth.resetPasswordForEmail(
      payload.email.trim().toLowerCase(),
    );
    if (resetErr) {
      return jsonResponse({ error: resetErr.message }, 400);
    }
    return jsonResponse({ sent: true });
  }

  return jsonResponse({ error: "Unsupported user management action." }, 400);
});
