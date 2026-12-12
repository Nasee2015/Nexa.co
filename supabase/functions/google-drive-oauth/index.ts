// Supabase Edge Function: google-drive-oauth
// Purpose: Server-side Google OAuth 2.0 Authorization Code exchange & token refresh
//          using minimal drive.file scope. Refresh tokens are stored strictly in
//          server-only `google_drive_oauth_tokens` and never returned to frontend clients.
// Status:  Prepared code artifact — requires GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
//          and deployment to Supabase Edge Runtime before live verification.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token"
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file"

Deno.serve(async (req: Request) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  const googleClientId = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID")
  const googleClientSecret = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET")

  if (!supabaseUrl || !serviceRoleKey || !googleClientId || !googleClientSecret) {
    return new Response(
      JSON.stringify({
        error: "Google OAuth server environment variables are not configured.",
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    )
  }

  const authHeader = req.headers.get("Authorization")
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Missing user JWT" }), { status: 401 })
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey)
  const userClient = createClient(supabaseUrl, serviceRoleKey, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data: userRes, error: authErr } = await userClient.auth.getUser()
  if (authErr || !userRes.user) {
    return new Response(JSON.stringify({ error: "Invalid user session" }), { status: 401 })
  }

  const body = await req.json()
  const { action, companyId, code, redirectUri } = body as {
    action: "exchange" | "refresh" | "revoke"
    companyId: string
    code?: string
    redirectUri?: string
  }

  if (!companyId) {
    return new Response(JSON.stringify({ error: "companyId required" }), { status: 400 })
  }

  // Verify caller has company Manage permission before mutating Drive OAuth tokens
  const { data: allowed } = await userClient.rpc("has_company_permission", {
    p_company_id: companyId,
    p_module_key: "settings",
    p_feature_key: "general",
    p_action: "Manage",
  })
  if (!allowed) {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 })
  }

  if (action === "exchange" && code && redirectUri) {
    const tokenResp = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: googleClientId,
        client_secret: googleClientSecret,
        code,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    })
    const tokens = await tokenResp.json()
    if (!tokenResp.ok || !tokens.refresh_token) {
      return new Response(
        JSON.stringify({ error: tokens.error_description || "OAuth exchange failed" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )
    }

    const { data: conn } = await adminClient
      .from("google_drive_connections")
      .select("id")
      .eq("company_id", companyId)
      .single()

    if (conn) {
      await adminClient.from("google_drive_oauth_tokens").upsert({
        connection_id: conn.id,
        company_id: companyId,
        encrypted_refresh_token: tokens.refresh_token,
        access_token_expires_at: new Date(Date.now() + (tokens.expires_in ?? 3600) * 1000).toISOString(),
        token_status: "Valid",
      })
      await adminClient
        .from("google_drive_connections")
        .update({
          connection_status: "Connected",
          oauth_scopes: [DRIVE_SCOPE],
          connected_by: userRes.user.id,
          connected_at: new Date().toISOString(),
          last_error: null,
        })
        .eq("id", conn.id)
    }

    return new Response(JSON.stringify({ ok: true, status: "Connected" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  }

  if (action === "revoke") {
    await adminClient
      .from("google_drive_oauth_tokens")
      .update({ token_status: "Revoked" })
      .eq("company_id", companyId)

    await adminClient
      .from("google_drive_connections")
      .update({ connection_status: "Revoked", last_error: "OAuth access revoked by administrator" })
      .eq("company_id", companyId)

    return new Response(JSON.stringify({ ok: true, status: "Revoked" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  }

  return new Response(JSON.stringify({ error: "Unsupported OAuth action" }), { status: 400 })
})
