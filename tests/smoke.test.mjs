import assert from "node:assert/strict"
import { createServer } from "vite"

const vite = await createServer({
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "silent",
})

try {
  const {
    WAYTONE_ORGANIZATION,
    getSupabaseConfigurationSummary,
    createEmptyDashboardSnapshot,
    fetchWaytoneDashboardSnapshot,
  } = await vite.ssrLoadModule("/frontend/src/services/index.ts")
  const { getSupabaseEnvStatus } = await vite.ssrLoadModule(
    "/frontend/src/utils/index.ts"
  )
  const { WAYTONE_PLANNED_MODULES } = await vite.ssrLoadModule(
    "/frontend/src/modules/index.ts"
  )
  const { WAYTONE_NAV_ITEMS, DESIGN_SYSTEM_NAV_META, resolveRouteMeta } =
    await vite.ssrLoadModule("/frontend/src/routes/navigation.ts")
  const { THEME_STORAGE_KEY } = await vite.ssrLoadModule(
    "/frontend/src/contexts/theme-context.ts"
  )
  const uiComponents = await vite.ssrLoadModule(
    "/frontend/src/components/index.ts"
  )

  let passed = 0
  async function test(name, fn) {
    await fn()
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

  test("Step 15.2 navigation configures all 17 Waytone ERP routes and route metadata", () => {
    const expectedLabels = [
      "Dashboard",
      "Admissions",
      "Students",
      "Parents",
      "Courses",
      "Batches",
      "Classes",
      "Mentors",
      "Employees",
      "HR & Attendance",
      "Tasks",
      "Performance",
      "Finance",
      "Fee Management",
      "Reports",
      "Notifications",
      "Settings",
    ]
    assert.deepEqual(
      WAYTONE_NAV_ITEMS.map((item) => item.label),
      expectedLabels
    )
    assert.equal(DESIGN_SYSTEM_NAV_META.path, "/design-system")
    assert.equal(resolveRouteMeta("/").title, "Dashboard")
    assert.equal(resolveRouteMeta("/fees").title, "Fee Management")
    assert.equal(resolveRouteMeta("/design-system").title, "UI Design System")
    assert.equal(THEME_STORAGE_KEY, "waytone-erp-theme")
  })

  test("Step 15.2 exports all required reusable UI components", () => {
    const requiredExports = [
      "Button",
      "Input",
      "Textarea",
      "Select",
      "Checkbox",
      "RadioGroup",
      "RadioGroupItem",
      "Switch",
      "Modal",
      "Dialog",
      "ConfirmationDialog",
      "DropdownMenu",
      "Tabs",
      "Badge",
      "Avatar",
      "Tooltip",
      "Card",
      "DataTable",
      "SearchInput",
      "FilterPanel",
      "Pagination",
      "EmptyState",
      "LoadingState",
      "ErrorState",
      "Toaster",
      "PageHeader",
      "Breadcrumb",
    ]
    for (const exportName of requiredExports) {
      assert.ok(
        exportName in uiComponents,
        `Missing exported component: ${exportName}`
      )
    }
  })

  await test("Step 15.3 dashboard service defaults cleanly to zero counts and empty states", async () => {
    const empty = createEmptyDashboardSnapshot("Empty check")
    assert.equal(empty.hasDatabaseTables, false)
    assert.equal(empty.overview.totalStudents, 0)
    assert.equal(empty.overview.newAdmissions, 0)
    assert.equal(empty.overview.activeBatches, 0)
    assert.equal(empty.overview.totalMentors, 0)
    assert.equal(empty.overview.todaysAttendancePercentage, null)
    assert.equal(empty.overview.pendingFeesAmount, null)
    assert.deepEqual(empty.students.courseWiseCounts, [])
    assert.deepEqual(empty.recentActivities, [])

    const snapshot = await fetchWaytoneDashboardSnapshot()
    assert.equal(typeof snapshot.statusMessage, "string")
    assert.equal(Array.isArray(snapshot.recentActivities), true)
  })

  console.log(`\nALL ${passed} WAYTONE ERP STEP 15.3 SMOKE TESTS PASSED.`)
} finally {
  await vite.close()
}
