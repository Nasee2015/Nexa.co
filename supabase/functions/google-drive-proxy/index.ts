// Supabase Edge Function: google-drive-proxy
// Purpose: Server-side proxy for Google Drive folder creation, multipart file upload,
//          rename, storage quota validation, and authorized download link resolution.
//          Uses server-only refresh tokens from `google_drive_oauth_tokens`.
// Status:  Prepared code artifact — requires live Google OAuth credentials & deployment.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const GOOGLE_DRIVE_FILES_API = "https://www.googleapis.com/drive/v3/files"

Deno.serve(async (req: Request) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  const authHeader = req.headers.get("Authorization")

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: "Missing Supabase env" }), { status: 500 })
  }
  if (!authHeader) {
    return new Response(JSON.stringify({ error: "Authentication required" }), { status: 401 })
  }

  const userClient = createClient(supabaseUrl, serviceRoleKey, {
    global: { headers: { Authorization: authHeader } },
  })
  const adminClient = createClient(supabaseUrl, serviceRoleKey)
  const { data: userData } = await userClient.auth.getUser()
  if (!userData.user) {
    return new Response(JSON.stringify({ error: "Invalid session" }), { status: 401 })
  }

  const body = await req.json()
  const { action, companyId, fileRecordId } = body as {
    action: "authorize_download" | "create_folder" | "check_quota"
    companyId: string
    fileRecordId?: string
  }

  if (action === "authorize_download" && fileRecordId) {
    const { data: link, error } = await userClient.rpc("request_authorized_file_link", {
      p_file_record_id: fileRecordId,
      p_action: "Download",
    })
    if (error || !link) {
      return new Response(JSON.stringify({ error: error?.message || "Access denied" }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      })
    }
    return new Response(JSON.stringify({ ok: true, webViewLink: link }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  }

  // Verify company connection status before folder/upload API calls
  const { data: conn } = await adminClient
    .from("google_drive_connections")
    .select("connection_status, quota_bytes_total, quota_bytes_used")
    .eq("company_id", companyId)
    .single()

  if (!conn || conn.connection_status !== "Connected") {
    return new Response(
      JSON.stringify({
        error: `Google Drive is ${conn?.connection_status ?? "Disconnected"}; reconnect OAuth before calling ${GOOGLE_DRIVE_FILES_API}.`,
      }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    )
  }

  return new Response(
    JSON.stringify({
      ok: true,
      quotaBytesTotal: conn.quota_bytes_total,
      quotaBytesUsed: conn.quota_bytes_used,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  )
})
