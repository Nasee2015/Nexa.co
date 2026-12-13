import assert from "node:assert/strict"
import { createServer } from "vite"

const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "silent",
})

try {
  const { WAYTONE_ORGANIZATION, getSupabaseConfigurationSummary } =
    await vite.ssrLoadModule("/frontend/src/services/index.ts")
  const { getSupabaseEnvStatus } = await vite.ssrLoadModule(
    "/frontend/src/utils/index.ts"
  )
  const { WAYTONE_PLANNED_MODULES } = await vite.ssrLoadModule(
    "/frontend/src/modules/index.ts"
  )

  let passed = 0
  function test(name, fn) {
    fn()
    console.log(`PASS: ${name}`)
    passed += 1
  }

  test("WAYTONE_ORGANIZATION enforces single-company identity", () => {
    assert.equal(WAYTONE_ORGANIZATION.code, "WAYTONE")
    assert.equal(
      WAYTONE_ORGANIZATION.name,
      "Waytone Skill Development Centre"
    )
    assert.equal(WAYTONE_ORGANIZATION.architecture, "single-company")
  })

  test("getSupabaseEnvStatus validates public anon keys and rejects sb_secret_ keys", () => {
    const missing = getSupabaseEnvStatus({})
    assert.equal(missing.isConfigured, false)
    assert.equal(missing.issue, "missing")

    const secretRejected = getSupabaseEnvStatus({
      VITE_SUPABASE_URL: "https://example.supabase.co",
      VITE_SUPABASE_ANON_KEY: "sb_secret_forbidden_example",
    })
    assert.equal(secretRejected.isConfigured, false)
    assert.equal(secretRejected.issue, "forbidden_secret_key")

    const valid = getSupabaseEnvStatus({
      VITE_SUPABASE_URL: "https://example.supabase.co",
      VITE_SUPABASE_ANON_KEY: "sb_publishable_valid_example",
    })
    assert.equal(valid.isConfigured, true)
  })

  test("All 17 Waytone ERP module boundaries are registered cleanly with Planned status", () => {
    assert.equal(WAYTONE_PLANNED_MODULES.length, 17)
    for (const mod of WAYTONE_PLANNED_MODULES) {
      assert.equal(mod.status, "Planned")
    }
  })

  test("getSupabaseConfigurationSummary exposes boolean readiness without leaking secrets", () => {
    const summary = getSupabaseConfigurationSummary()
    assert.equal(typeof summary.isConfigured, "boolean")
    assert.equal("anonKey" in summary, false)
  })

  console.log(`\nALL ${passed} WAYTONE ERP STEP 15.1 SMOKE TESTS PASSED.`)
} finally {
  await vite.close()
}
