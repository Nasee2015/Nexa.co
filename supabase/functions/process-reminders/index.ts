// Supabase Edge Function: process-reminders
// Purpose: Server-side scheduled cron entrypoint (invoked via Supabase Scheduled
//          Functions / pg_cron HTTP call) to process due reminders and retry queue
//          without relying on an open client browser tab.
// Status:  Prepared code artifact — NOT deployed until Supabase project & secrets are linked.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

Deno.serve(async (req: Request) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  const cronSecret = Deno.env.get("REMINDER_CRON_SECRET")

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(
      JSON.stringify({ error: "Missing Supabase server environment variables" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    )
  }

  if (cronSecret && req.headers.get("x-cron-secret") !== cronSecret) {
    return new Response(JSON.stringify({ error: "Unauthorized scheduler call" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    })
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey)

  const [remindersRes, retryRes] = await Promise.all([
    adminClient.rpc("run_scheduled_reminders_batch", { p_company_id: null }),
    adminClient.rpc("retry_failed_automation_jobs"),
  ])

  if (remindersRes.error || retryRes.error) {
    return new Response(
      JSON.stringify({
        error: remindersRes.error?.message || retryRes.error?.message,
      }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    )
  }

  return new Response(
    JSON.stringify({
      ok: true,
      remindersDispatched: remindersRes.data ?? 0,
      retriesProcessed: retryRes.data ?? 0,
      executedAt: new Date().toISOString(),
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  )
})
