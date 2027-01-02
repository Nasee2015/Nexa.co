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
    computeCrmDashboardMetrics,
    computeSourcePerformanceRows,
    createEmptyCrmWorkspaceSnapshot,
    exportCrmLeadsToCsv,
    normalizeLeadSourceName,
  } = await vite.ssrLoadModule("/frontend/src/services/index.ts")
  const {
    getSupabaseEnvStatus,
    formatDate,
    formatDateTime,
    formatCurrencyINR,
    normalizePhoneNumber,
    formatPhoneNumber,
    paginateItems,
    filterCollection,
    formatFileSize,
    normalizeErrorMessage,
    validateRequired,
    validateEmail,
    validatePhone,
    validateNumberRange,
    validateDateRange,
    validateRecordFields,
    parseCsvContent,
    parseSpreadsheetFile,
    autoSuggestColumnMapping,
    buildAdmissionImportTemplateCsv,
    buildAdmissionImportTemplateXlsx,
    buildUnifiedStudentDirectory,
    collectAdmissionPhoneReferences,
    evaluateAdmissionImportRows,
    evaluateImportRows,
    buildImportErrorCsv,
    buildLeadImportTemplateCsv,
    buildLeadImportTemplateXlsx,
    CRM_TEMPLATE_HEADERS,
    mapDatabaseRoleNameToCrmRole,
    validateAndNormalizeIndianMobile,
    resolveCrmPermissions,
    buildCrmActivitySeries,
    buildMarketingPeriodSeries,
    collectActivityMonths,
    getTodayIstIso,
    getIstDateOffsetIso,
    toIstDateIso,
    WAYTONE_WHATSAPP_FOLLOWUP_TEMPLATE,
    buildWhatsAppFollowupMessage,
    buildWhatsAppFollowupUrl,
    buildYesterdayTopPerformerSlides,
    buildCeoOverviewCurvedSeries,
    buildCommonReasonOptions,
    buildCounsellorTodayReportText,
    OTHER_LOSS_REASON_VALUE,
    resolveStaffDashboardPath,
    buildCounsellorReportSeries,
    buildCurvedSvgPath,
    computeMarketingOverviewMetrics,
    buildMarketingCampaignGraphPoints,
    buildMarketingCampaignPeriodChartSeries,
    computeMarketingCampaignTracking,
    resolveAimTypeDisplay,
    computeCeoOverviewMetrics,
    computeCeoStaffComparisonRows,
    computeCounsellorOverallScoreboard,
    computeCounsellorDailyStats,
    computeCounsellorMonthlyRevenue,
    computeCounsellorOverviewMetricBuckets,
    computeCounsellorPeriodReport,
    computeCounsellorTodayCallSets,
    resolveCeoPeriodBounds,
    resolveCompactCardAppearance,
    resolveLeadStageGroup,
    resolveDefaultDirectContactSourceValue,
    getLeadCardStageSortOrder,
    computeSourcePieBreakdown,
    extractAvailableLeadSources,
    computeCounsellorAdmissionLeaderboard,
    isDataSourceAccessibleToUser,
    isLeadClosedForCalling,
    isLeadEligibleForLostStage,
    isLeadInVacationStage,
    isLeadLostOrNotInterested,
    hasLeadEnteredProcessingStage,
    summarizeDataSourcesForCeo,
    buildNotesWithGrabAccessMeta,
    isLeadGrabLockedForUser,
    parseGrabAccessMeta,
    shouldHideNotInterestedOption,
    computePostProcessingOutcomes,
    matchesLeadStatusFilter,
    resolveLeadCanonicalStage,
    summarizeDemoStudentOutcomes,
    buildAdmissionInvoiceHtml,
    buildAdmissionNotesWithInvoiceMeta,
    calculateAdmissionFeeSummary,
    formatAdmissionInvoiceNumber,
    parseAdmissionInvoiceMeta,
    summarizeAvailableLeadsBySource,
    WAYTONE_CALL_OUTCOME_STATUSES,
    WAYTONE_LOST_REASON_PRESETS,
    WAYTONE_PIPELINE_STAGE_GROUPS,
  } = await vite.ssrLoadModule("/frontend/src/utils/index.ts")
  const { resolveCounsellorReportBounds } = await vite.ssrLoadModule(
    "/frontend/src/hooks/use-counsellor.ts"
  )
  const { WAYTONE_PLANNED_MODULES } = await vite.ssrLoadModule(
    "/frontend/src/modules/index.ts"
  )
  const {
    WAYTONE_NAV_ITEMS,
    WAYTONE_CRM_SUBMENUS,
    DESIGN_SYSTEM_NAV_META,
    resolveRouteMeta,
  } = await vite.ssrLoadModule("/frontend/src/routes/navigation.ts")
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

  test("All 6 core Waytone CRM modules are registered cleanly and removed ERP modules are absent", () => {
    assert.equal(WAYTONE_PLANNED_MODULES.length, 6)
    const keys = WAYTONE_PLANNED_MODULES.map((mod) => mod.key)
    for (const removed of ["students", "mentors", "classes", "batches", "parents", "courses", "finance", "fees"]) {
      assert.equal(keys.includes(removed), false, `Removed module ${removed} must not be registered`)
    }
    for (const mod of WAYTONE_PLANNED_MODULES) {
      assert.equal(mod.status, "Planned")
    }
  })

  test("getSupabaseConfigurationSummary exposes boolean readiness without leaking secrets", () => {
    const summary = getSupabaseConfigurationSummary()
    assert.equal(typeof summary.isConfigured, "boolean")
    assert.equal("anonKey" in summary, false)
  })

  test("Navigation configures core Waytone CRM routes only (excludes Students, Mentors, Classes, Parents, Courses, Finance)", () => {
    const expectedLabels = [
      "Dashboard",
      "CRM",
      "User & Role Management",
      "CEO Dashboard",
      "Marketing Dashboard",
      "Academic Counsellor Dashboard",
      "Demo Mentor Dashboard",
      "Staff Performance",
      "Reports",
    ]
    assert.deepEqual(
      WAYTONE_NAV_ITEMS.map((item) => item.label),
      expectedLabels
    )
    const allPaths = WAYTONE_NAV_ITEMS.map((item) => item.path)
    for (const removedPath of ["/students", "/mentors", "/classes", "/batches", "/parents", "/courses", "/finance", "/fees"]) {
      assert.equal(allPaths.includes(removedPath), false, `Removed path ${removedPath} must not exist`)
    }
    assert.equal(DESIGN_SYSTEM_NAV_META.path, "/design-system")
    assert.equal(WAYTONE_CRM_SUBMENUS.length, 12)
    assert.equal(resolveRouteMeta("/crm").title, "CRM Dashboard")
    assert.equal(resolveRouteMeta("/crm/leads").title, "All Leads")
    assert.equal(resolveRouteMeta("/crm/students").title, "Students")
    assert.equal(resolveRouteMeta("/crm/data-sources").title, "Data Sources")
    assert.equal(resolveRouteMeta("/crm/faqs").title, "FAQ Management")
    assert.equal(resolveRouteMeta("/admin/users").title, "User & Role Management")
    assert.equal(resolveRouteMeta("/crm/import").title, "Import Leads")
    assert.equal(resolveRouteMeta("/").title, "Dashboard")
    assert.equal(resolveRouteMeta("/students").title, "Page Not Found")
    assert.equal(resolveRouteMeta("/finance").title, "Page Not Found")
    assert.equal(resolveRouteMeta("/design-system").title, "UI Design System")
    assert.equal(THEME_STORAGE_KEY, "waytone-erp-theme")
  })

  test("Step 15.4 exports all required data management, form, modal, filter, feedback, and upload components", () => {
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
      "RecordFormModal",
      "ViewDetailsModal",
      "DeleteConfirmationDialog",
      "ApprovalConfirmationDialog",
      "DropdownMenu",
      "Tabs",
      "Badge",
      "StatusBadge",
      "PriorityBadge",
      "Avatar",
      "Tooltip",
      "Card",
      "DataTable",
      "SearchInput",
      "TableSearch",
      "FilterPanel",
      "AdvancedFilterPanel",
      "DateFilter",
      "StatusFilter",
      "CategoryFilter",
      "ResetFiltersButton",
      "Pagination",
      "EmptyState",
      "LoadingState",
      "ErrorState",
      "ErrorMessage",
      "SuccessMessage",
      "ProgressIndicator",
      "ConfirmationAlert",
      "FileUpload",
      "FormSection",
      "FormField",
      "TextInputField",
      "EmailInputField",
      "PhoneInputField",
      "NumberInputField",
      "DatePickerField",
      "DateRangePickerField",
      "MultiSelectField",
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

  await test("Step 15.4 data management utilities format, paginate, filter, and validate cleanly", async () => {
    assert.equal(formatDate("2026-12-13").includes("2026"), true)
    assert.equal(formatDateTime("2026-12-13T10:30:00Z").includes("2026"), true)
    assert.equal(formatCurrencyINR(12500), "₹12,500.00")
    assert.equal(normalizePhoneNumber("+91 98765-43210"), "+919876543210")
    assert.equal(formatPhoneNumber("9876543210"), "98765 43210")
    assert.equal(formatFileSize(1536), "1.50 KB")
    assert.equal(normalizeErrorMessage(new Error("Boom")), "Boom")

    const sliced = paginateItems([1, 2, 3, 4, 5, 6, 7], 2, 3)
    assert.deepEqual(sliced.items, [4, 5, 6])
    assert.equal(sliced.totalPages, 3)

    const filtered = filterCollection(
      [{ name: "Alpha" }, { name: "Beta" }],
      "alp",
      (item) => item.name
    )
    assert.equal(filtered.length, 1)

    const errors = validateRecordFields(
      { name: "", email: "bad", phone: "123", count: 0 },
      {
        name: [validateRequired("Name")],
        email: [validateEmail("Email")],
        phone: [validatePhone("Phone")],
        count: [validateNumberRange("Count", { min: 1 })],
      }
    )
    assert.ok(errors.name)
    assert.ok(errors.email)
    assert.ok(errors.phone)
    assert.ok(errors.count)
    assert.ok(validateDateRange("2026-12-15", "2026-12-10"))
    assert.equal(validateDateRange("2026-12-10", "2026-12-15"), null)
  })

  await test("Dashboard service defaults cleanly to zero CRM counts and empty states", async () => {
    const empty = createEmptyDashboardSnapshot("Empty check")
    assert.equal(empty.hasDatabaseTables, false)
    assert.equal(empty.overview.totalLeads, 0)
    assert.equal(empty.overview.newEnquiries, 0)
    assert.equal(empty.overview.activeFollowups, 0)
    assert.equal(empty.overview.demoBookings, 0)
    assert.equal(empty.overview.admissionsConverted, 0)
    assert.equal(empty.overview.conversionRate, 0)
    assert.equal(empty.demos.scheduledDemos, 0)
    assert.equal(empty.team.approvedPoints, 0)
    assert.equal("students" in empty, false)
    assert.equal("finance" in empty, false)
    assert.deepEqual(empty.recentActivities, [])

    const snapshot = await fetchWaytoneDashboardSnapshot()
    assert.equal(typeof snapshot.statusMessage, "string")
    assert.equal(Array.isArray(snapshot.recentActivities), true)
  })

  await test("Step 15.6 CRM CSV/Excel parser, mapping, validation, duplicates, metrics, and RBAC checks", async () => {
    const emptyCrm = createEmptyCrmWorkspaceSnapshot("Test empty")
    assert.equal(emptyCrm.metrics.totalLeads, 0)
    assert.equal(emptyCrm.metrics.pipelineOverview.length, 14)

    // Verify RBAC boundaries
    assert.equal(resolveCrmPermissions("crm_employee").import_leads, false)
    assert.equal(resolveCrmPermissions("crm_employee").export_leads, false)
    assert.equal(resolveCrmPermissions("crm_employee").delete_lead, false)
    assert.equal(resolveCrmPermissions("crm_manager").import_leads, true)
    assert.equal(resolveCrmPermissions("crm_manager").delete_lead, false)
    assert.equal(resolveCrmPermissions("company_ceo").delete_lead, true)
    assert.throws(() => exportCrmLeadsToCsv("crm_employee", []))

    // Indian mobile validation & normalization checks
    assert.deepEqual(validateAndNormalizeIndianMobile("+91 98765-43210"), {
      isValid: true,
      normalized: "9876543210",
      error: null,
    })
    assert.equal(validateAndNormalizeIndianMobile("919876543210").normalized, "9876543210")
    assert.equal(validateAndNormalizeIndianMobile("09876543210").normalized, "9876543210")
    assert.equal(validateAndNormalizeIndianMobile("5123456789").isValid, false)
    assert.equal(validateAndNormalizeIndianMobile("").isValid, false)

    // Controlled CSV test fixture (phone-only row passes; duplicates detected; invalid numbers rejected)
    const csvSample = [
      "Phone Number,Parent Name,Student Name,Student Class,Interested Course,Lead Source,Notes",
      "9876500009,,,,,,",
      "+91 98765 00001,Test Parent A,Child One,Grade 8,Web Coding,Instagram,First child",
      "9876500001,Test Parent A,Child Two,Grade 6,Web Coding,Instagram,Second child",
      "5123456789,Bad Number Parent,,,,,Invalid starting digit",
    ].join("\n")

    const parsedCsv = parseCsvContent(csvSample)
    assert.equal(parsedCsv.headers.length, 7)
    assert.equal(parsedCsv.rows.length, 4)

    const suggested = autoSuggestColumnMapping(parsedCsv.headers)
    assert.equal(suggested["Phone Number"], "primaryPhone")
    assert.equal(suggested["Parent Name"], "parentName")
    assert.equal(suggested["Student Class"], "gradeClass")
    assert.equal(suggested["Interested Course"], "courseInterested")

    const evaluated = evaluateImportRows({
      rows: parsedCsv.rows,
      mapping: suggested,
      existingLeads: [],
      knownCourses: ["Web Coding"],
    })
    assert.equal(evaluated[0].bucket, "new", "Phone-only lead must be valid cleanly")
    assert.equal(evaluated[0].mapped.primaryPhone, "9876500009")
    assert.equal(evaluated[0].mapped.assignedEmployee, "")
    assert.equal(evaluated[1].bucket, "new")
    assert.equal(evaluated[1].mapped.primaryPhone, "9876500001")
    assert.equal(evaluated[2].bucket, "duplicate")
    assert.equal(evaluated[2].inFileDuplicateOfRow, 3)
    assert.equal(evaluated[3].bucket, "invalid")
    assert.equal(evaluated[3].rowNumber, 5)
    assert.ok(evaluated[3].validationErrors[0].includes("Invalid Indian mobile number"))

    const errCsv = buildImportErrorCsv([
      { rowNumber: evaluated[3].rowNumber, reason: evaluated[3].validationErrors.join(" "), raw: evaluated[3].raw },
    ])
    assert.ok(errCsv.includes("Row Number"))

    // Verify blank downloadable Excel template generator (.xlsx)
    const blankTemplateBytes = buildLeadImportTemplateXlsx({ includeSampleRow: false })
    const blankFile = new File([blankTemplateBytes], "waytone-crm-blank-lead-template.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    const parsedBlankTemplate = await parseSpreadsheetFile(blankFile)
    assert.equal(parsedBlankTemplate.fileType, "xlsx")
    assert.deepEqual(parsedBlankTemplate.headers, [...CRM_TEMPLATE_HEADERS])
    assert.equal(parsedBlankTemplate.rows.length, 0, "Blank template must contain zero sample rows")

    // Build genuine minimal .xlsx archive using fflate & verify parseSpreadsheetFile
    const { zipSync, strToU8 } = await import("fflate")
    const xlsxBytes = zipSync({
      "[Content_Types].xml": strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/contenttypes"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'
      ),
      "_rels/.rels": strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'
      ),
      "xl/workbook.xml": strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Leads" sheetId="1" r:id="rId1"/></sheets></workbook>'
      ),
      "xl/_rels/workbook.xml.rels": strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
      ),
      "xl/worksheets/sheet1.xml": strToU8(
        '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Parent Name</t></is></c><c r="B1" t="inlineStr"><is><t>Phone</t></is></c><c r="C1" t="inlineStr"><is><t>Student</t></is></c><c r="D1" t="inlineStr"><is><t>Course</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Fixture Parent</t></is></c><c r="B2" t="inlineStr"><is><t>9876511111</t></is></c><c r="C2" t="inlineStr"><is><t>Fixture Child</t></is></c><c r="D2" t="inlineStr"><is><t>Design Track</t></is></c></row></sheetData></worksheet>'
      ),
    })

    const fakeXlsxFile = new File([xlsxBytes], "fixture-leads.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    const parsedXlsx = await parseSpreadsheetFile(fakeXlsxFile)
    assert.equal(parsedXlsx.fileType, "xlsx")
    assert.equal(parsedXlsx.rows.length, 1)
    assert.equal(parsedXlsx.rows[0]["Parent Name"], "Fixture Parent")
    assert.ok(parsedXlsx.idempotencyKey.startsWith("fixture-leads.xlsx:"))

    // Metrics aggregation verification using isolated fixture records
    const fixtureLeads = [
      {
        id: "l1", companyId: "c1", contactId: null, studentId: null, leadName: "Lead 1",
        parentName: "P1", primaryPhone: "9876500001", normalizedPhone: "9876500001",
        whatsappNumber: "", email: "", address: "", place: "", studentName: "S1",
        gradeClass: "8", age: null, gender: "", courseInterested: "Web", sourceId: "s1",
        sourceName: "Instagram", pipelineId: "p1", stageId: "st1", stageName: "New Enquiry",
        assignedTo: "u1", assignedToName: "Emp 1", priority: "Medium", status: "Open",
        enquiryDate: "2026-12-13", nextFollowupDate: "", nextFollowupTime: "",
        notes: "", lossReasonId: null, lossReasonName: "", createdAt: "", updatedAt: "",
      },
      {
        id: "l2", companyId: "c1", contactId: null, studentId: null, leadName: "Lead 2",
        parentName: "P2", primaryPhone: "9876500002", normalizedPhone: "9876500002",
        whatsappNumber: "", email: "", address: "", place: "", studentName: "S2",
        gradeClass: "9", age: null, gender: "", courseInterested: "Web", sourceId: "s1",
        sourceName: "Instagram", pipelineId: "p1", stageId: "st7", stageName: "Admission",
        assignedTo: "u1", assignedToName: "Emp 1", priority: "High", status: "Converted",
        enquiryDate: "2026-12-13", nextFollowupDate: "", nextFollowupTime: "",
        notes: "", lossReasonId: null, lossReasonName: "", createdAt: "", updatedAt: "",
      },
    ]
    const metrics = computeCrmDashboardMetrics(fixtureLeads, [], [])
    assert.equal(metrics.totalLeads, 2)
    assert.equal(metrics.newEnquiries, 1)
    assert.equal(metrics.admissionsConverted, 1)
    assert.equal(metrics.conversionRate, 50)
  })

  await test("Role-Based Login & Auth System enforces 4 Waytone CRM roles, routes, and permissions", async () => {
    const utilsMod = await vite.ssrLoadModule("/frontend/src/utils/index.ts")
    const navMod = await vite.ssrLoadModule("/frontend/src/routes/navigation.ts")
    const componentsMod = await vite.ssrLoadModule("/frontend/src/components/index.ts")

    assert.equal(typeof utilsMod.hasAuthRolePermission, "function")
    assert.equal(typeof utilsMod.resolveWaytoneRoleFromDbName, "function")
    assert.equal(typeof navMod.filterNavigationForRole, "function")
    assert.ok(componentsMod.ProtectedRoute)
    assert.ok(componentsMod.PublicRoute)
    assert.ok(componentsMod.RoleDashboardRedirect)

    assert.deepEqual(utilsMod.WAYTONE_ROLE_HOME_PATH, {
      ceo: "/dashboard/ceo",
      marketing_manager: "/dashboard/marketing",
      academic_counsellor: "/dashboard/counsellor",
      demo_mentor: "/dashboard/mentor",
    })
    assert.equal(utilsMod.WAYTONE_ROLE_LABELS.ceo, "CEO")
    assert.equal(utilsMod.WAYTONE_ROLE_LABELS.marketing_manager, "Marketing Manager")
    assert.equal(utilsMod.WAYTONE_ROLE_LABELS.academic_counsellor, "Academic Counsellor")
    assert.equal(utilsMod.WAYTONE_ROLE_LABELS.demo_mentor, "Demo Mentor")

    // CEO boundaries
    assert.equal(utilsMod.hasAuthRolePermission("ceo", "view_ceo_dashboard"), true)
    assert.equal(utilsMod.hasAuthRolePermission("ceo", "manage_users"), true)
    assert.equal(utilsMod.hasAuthRolePermission("ceo", "view_ceo_reports"), true)

    // Marketing Manager boundaries
    assert.equal(utilsMod.hasAuthRolePermission("marketing_manager", "view_marketing_dashboard"), true)
    assert.equal(utilsMod.hasAuthRolePermission("marketing_manager", "manage_faqs"), true)
    assert.equal(utilsMod.hasAuthRolePermission("marketing_manager", "view_all_leads"), true)
    assert.equal(utilsMod.hasAuthRolePermission("marketing_manager", "manage_users"), false)
    assert.equal(utilsMod.hasAuthRolePermission("marketing_manager", "view_ceo_reports"), false)

    // Academic Counsellor boundaries
    assert.equal(utilsMod.hasAuthRolePermission("academic_counsellor", "view_counsellor_dashboard"), true)
    assert.equal(utilsMod.hasAuthRolePermission("academic_counsellor", "view_assigned_leads"), true)
    assert.equal(utilsMod.hasAuthRolePermission("academic_counsellor", "view_all_leads"), false)
    assert.equal(utilsMod.hasAuthRolePermission("academic_counsellor", "manage_faqs"), false)
    assert.equal(utilsMod.hasAuthRolePermission("academic_counsellor", "manage_users"), false)
    assert.equal(utilsMod.hasAuthRolePermission("academic_counsellor", "view_ceo_reports"), false)

    // Demo Mentor boundaries (cannot see unmasked all-leads directory, FAQs admin, or CEO reports)
    assert.equal(utilsMod.hasAuthRolePermission("demo_mentor", "view_mentor_dashboard"), true)
    assert.equal(utilsMod.hasAuthRolePermission("demo_mentor", "submit_demo_report"), true)
    assert.equal(utilsMod.hasAuthRolePermission("demo_mentor", "view_all_leads"), false)
    assert.equal(utilsMod.hasAuthRolePermission("demo_mentor", "view_assigned_leads"), false)
    assert.equal(utilsMod.hasAuthRolePermission("demo_mentor", "manage_faqs"), false)
    assert.equal(utilsMod.hasAuthRolePermission("demo_mentor", "manage_users"), false)

    // Navigation role filtering
    const ceoNavLabels = navMod.filterNavigationForRole("ceo").map((i) => i.label)
    const mgrNavLabels = navMod.filterNavigationForRole("marketing_manager").map((i) => i.label)
    const counsellorNavLabels = navMod.filterNavigationForRole("academic_counsellor").map((i) => i.label)
    const mentorNavLabels = navMod.filterNavigationForRole("demo_mentor").map((i) => i.label)

    assert.ok(ceoNavLabels.includes("User & Role Management"))
    assert.equal(mgrNavLabels.includes("User & Role Management"), false)
    assert.equal(counsellorNavLabels.includes("User & Role Management"), false)
    assert.deepEqual(mentorNavLabels, [
      "Dashboard",
      "My Demo Students",
      "Grab Demo Students",
      "Demo Students Status",
      "Demo Schedule",
      "Demo Reports",
      "My Performance",
      "My Points",
      "My Profile",
    ])

    // Marketing Head 13-item sidebar & date filter math
    const mhExpectedSidebar = [
      "Dashboard",
      "Team Management",
      "CRM Leads",
      "Students",
      "Lead Assignment",
      "Work Assignment",
      "Call Tracking",
      "Follow-ups",
      "Performance Reports",
      "Staff Comparison",
      "Points & Leaderboard",
      "FAQ Management",
      "My Profile",
    ]
    assert.deepEqual(mgrNavLabels, mhExpectedSidebar)
    assert.equal(utilsMod.hasAuthRolePermission("marketing_manager", "view_ceo_dashboard"), false)
    assert.equal(utilsMod.hasAuthRolePermission("marketing_manager", "assign_lead"), true)

    const hooksMod = await vite.ssrLoadModule("/frontend/src/hooks/use-marketing-head.ts")
    assert.deepEqual(hooksMod.resolveMarketingDateBounds("today", "2026-12-13", "", ""), {
      startIso: "2026-12-13",
      endIso: "2026-12-13",
    })
    assert.deepEqual(hooksMod.resolveMarketingDateBounds("yesterday", "2026-12-13", "", ""), {
      startIso: "2026-12-12",
      endIso: "2026-12-12",
    })
    assert.deepEqual(hooksMod.resolveMarketingDateBounds("this_month", "2026-12-13", "", ""), {
      startIso: "2026-12-01",
      endIso: "2026-12-13",
    })
    assert.deepEqual(
      hooksMod.resolveMarketingDateBounds("custom", "2026-12-13", "2026-12-05", "2026-12-10"),
      { startIso: "2026-12-05", endIso: "2026-12-10" },
    )

    assert.equal(
      utilsMod.buildXlsxWorkbook("Test", [["Metric", "Val"], ["Calls", "5"]]).byteLength > 100,
      true,
    )

    assert.deepEqual(counsellorNavLabels, [
      "Dashboard",
      "My Leads",
      "Grab Next 10 Leads",
      "Available Leads",
      "Add Lead",
      "To Call",
      "Follow-ups",
      "Vacation Data",
      "Demo Bookings",
      "Admission Won",
      "My Reports",
      "My Points",
      "Revenue Details",
      "Scoreboard",
      "FAQ Search",
      "Ask a Question",
      "My Profile",
    ])
  })

  await test("Flexible lead source normalization, Marketing Head source permission, and Source Performance cost attribution rules", () => {
    assert.equal(normalizeLeadSourceName("  Personal   Data   Collection "), "Personal Data Collection")
    assert.equal(mapDatabaseRoleNameToCrmRole("Marketing Manager"), "crm_manager")
    assert.equal(mapDatabaseRoleNameToCrmRole("Marketing Head"), "crm_manager")
    assert.equal(resolveCrmPermissions("crm_manager").manage_sources, true)

    const sources = [
      { id: "src-fb", name: "Facebook Ads", isActive: true },
      { id: "src-walkin", name: "Walk-in", isActive: true },
    ]
    const leads = [
      {
        id: "l1",
        companyId: "c1",
        contactId: null,
        studentId: null,
        leadName: "A",
        parentName: "PA",
        primaryPhone: "+919876543210",
        whatsappNumber: "",
        email: "",
        address: "",
        place: "",
        studentName: "A",
        gradeClass: "",
        age: null,
        gender: "",
        courseInterested: "Spoken English",
        sourceId: "src-fb",
        sourceName: "Facebook Ads",
        pipelineId: null,
        stageId: "st-adm",
        stageName: "Admission",
        assignedTo: null,
        assignedToName: "Unassigned",
        priority: "Medium",
        status: "Converted",
        enquiryDate: "2026-12-01",
        nextFollowupDate: "",
        nextFollowupTime: "",
        lastContactedAt: null,
        notes: "",
        lossReasonId: null,
        lossReasonName: "",
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
      {
        id: "l2",
        companyId: "c1",
        contactId: null,
        studentId: null,
        leadName: "B",
        parentName: "PB",
        primaryPhone: "+919876543211",
        whatsappNumber: "",
        email: "",
        address: "",
        place: "",
        studentName: "B",
        gradeClass: "",
        age: null,
        gender: "",
        courseInterested: "Spoken English",
        sourceId: "src-fb",
        sourceName: "Facebook Ads",
        pipelineId: null,
        stageId: "st-lost",
        stageName: "Lost",
        assignedTo: null,
        assignedToName: "Unassigned",
        priority: "Medium",
        status: "Lost",
        enquiryDate: "2026-12-01",
        nextFollowupDate: "",
        nextFollowupTime: "",
        lastContactedAt: null,
        notes: "",
        lossReasonId: null,
        lossReasonName: "",
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
      {
        id: "l3",
        companyId: "c1",
        contactId: null,
        studentId: null,
        leadName: "C",
        parentName: "PC",
        primaryPhone: "+919876543212",
        whatsappNumber: "",
        email: "",
        address: "",
        place: "",
        studentName: "C",
        gradeClass: "",
        age: null,
        gender: "",
        courseInterested: "Spoken English",
        sourceId: "src-walkin",
        sourceName: "Walk-in",
        pipelineId: null,
        stageId: "st-adm",
        stageName: "Admission",
        assignedTo: null,
        assignedToName: "Unassigned",
        priority: "Medium",
        status: "Converted",
        enquiryDate: "2026-12-01",
        nextFollowupDate: "",
        nextFollowupTime: "",
        lastContactedAt: null,
        notes: "",
        lossReasonId: null,
        lossReasonName: "",
        createdAt: "2026-12-01T00:00:00Z",
        updatedAt: "2026-12-01T00:00:00Z",
      },
    ]

    const report = computeSourcePerformanceRows({
      leads,
      sources,
      connectedLeadIds: new Set(["l1"]),
      demoCompletedLeadIds: new Set(["l1", "l3"]),
      acquisitionCosts: [{ leadId: "l1", costAmount: 1200 }],
    })

    const fb = report.find((r) => r.sourceName === "Facebook Ads")
    const walkin = report.find((r) => r.sourceName === "Walk-in")
    assert.ok(fb && walkin)
    assert.equal(fb.totalLeads, 2)
    assert.equal(fb.connectedLeads, 1)
    assert.equal(fb.demoCompleted, 1)
    assert.equal(fb.admissionWon, 1)
    assert.equal(fb.lostLeads, 1)
    assert.equal(fb.closingRate, 50)
    assert.equal(fb.totalRecordedCost, 1200)
    assert.equal(fb.avgCostPerAdmission, 1200)

    // Walk-in has NO recorded cost -> must remain null (renders "Not Recorded"), NEVER 0
    assert.equal(walkin.admissionWon, 1)
    assert.equal(walkin.closingRate, 100)
    assert.equal(walkin.totalRecordedCost, null)
    assert.equal(walkin.avgCostPerAdmission, null)
  })

  await test("Authentication guards, invalid/missing Supabase env handling, and zero window.alert usage", async () => {
    assert.equal(typeof uiComponents.ProtectedRoute, "function")
    assert.equal(typeof uiComponents.PublicRoute, "function")
    assert.equal(typeof uiComponents.RoleDashboardRedirect, "function")

    const invalidRestUrl = getSupabaseEnvStatus({
      VITE_SUPABASE_URL: "https://example.supabase.co/rest/v1",
      VITE_SUPABASE_ANON_KEY: "sb_publishable_valid_example",
    })
    assert.equal(invalidRestUrl.isConfigured, false)
    assert.equal(invalidRestUrl.issue, "invalid_url")

    const malformedUrl = getSupabaseEnvStatus({
      VITE_SUPABASE_URL: "not-a-valid-url",
      VITE_SUPABASE_ANON_KEY: "sb_publishable_valid_example",
    })
    assert.equal(malformedUrl.isConfigured, false)
    assert.equal(malformedUrl.issue, "invalid_url")

    const authRolesMod = await vite.ssrLoadModule("/frontend/src/utils/auth-roles.ts")
    assert.equal(authRolesMod.WAYTONE_ROLE_HOME_PATH.ceo, "/dashboard/ceo")
    assert.equal(authRolesMod.WAYTONE_ROLE_HOME_PATH.marketing_manager, "/dashboard/marketing")
    assert.equal(authRolesMod.WAYTONE_ROLE_HOME_PATH.academic_counsellor, "/dashboard/counsellor")
    assert.equal(authRolesMod.WAYTONE_ROLE_HOME_PATH.demo_mentor, "/dashboard/mentor")

    const fs = await import("node:fs")
    const path = await import("node:path")
    function scanDir(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
          scanDir(full)
        } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
          const content = fs.readFileSync(full, "utf8")
          assert.equal(
            /(^|[^.\w])(window\.)?alert\s*\(/.test(content),
            false,
            `Forbidden browser alert() call in ${full}`,
          )
          assert.equal(
            content.includes("Authentication Configuration Pending"),
            false,
            `Legacy popup message found in ${full}`,
          )
          if (full.includes(`${path.sep}services${path.sep}`)) {
            assert.equal(
              /\.from\(\s*["'](companies|platform_admins)["']\s*\)/.test(content),
              false,
              `Obsolete multi-company table query found in ${full}`,
            )
          }
        }
      }
    }
    scanDir(path.resolve("frontend/src"))

    const servicesMod = await vite.ssrLoadModule("/frontend/src/services/index.ts")
    assert.equal(typeof servicesMod.getAuthRememberMePreference, "function")
    assert.equal(typeof servicesMod.setAuthRememberMePreference, "function")
    assert.equal(servicesMod.getAuthRememberMePreference(), true)
    assert.equal(typeof servicesMod.fetchStaffAccountAuditLogs, "function")
    assert.equal(typeof servicesMod.invokeAdminStaffManagement, "function")

    const pagesMod = await vite.ssrLoadModule("/frontend/src/pages/index.ts")
    assert.equal(typeof pagesMod.LoginPage, "function")
    assert.equal(typeof pagesMod.ForgotPasswordPage, "function")
    assert.equal(typeof pagesMod.ResetPasswordPage, "function")
    assert.equal(typeof pagesMod.UnauthorizedPage, "function")
    assert.equal(typeof pagesMod.UserManagementPage, "function")
  })

  await test("Activity trend graph aggregates Calls Connected, Demo, Admission, Follow-up with Employee, Date & Month filters", () => {
    const sampleLeads = [
      { id: "l-1", stageName: "Admission", status: "Converted", assignedTo: "u-1", enquiryDate: "2026-12-10", updatedAt: "2026-12-15T10:00:00Z", createdAt: "2026-12-10T09:00:00Z" },
      { id: "l-2", stageName: "Demo Booked", status: "Open", assignedTo: "u-2", enquiryDate: "2026-11-20", updatedAt: "2026-11-20T09:00:00Z", createdAt: "2026-11-20T09:00:00Z" },
    ]
    const sampleFollowups = [
      { id: "f-1", leadId: "l-1", assignedTo: "u-1", scheduledDate: "2026-12-19", followupDate: "2026-12-19T10:30:00Z", status: "Scheduled" },
      { id: "f-2", leadId: "l-2", assignedTo: "u-2", scheduledDate: "2026-12-19", followupDate: "2026-12-19T11:00:00Z", status: "Completed" },
    ]
    const sampleCalls = [
      { id: "c-1", leadId: "l-1", employeeId: "u-1", interactionDate: "2026-12-19T09:15:00Z", outcome: "Connected" },
      { id: "c-2", leadId: "l-1", employeeId: "u-1", interactionDate: "2026-12-19T09:30:00Z", outcome: "No Answer" },
    ]
    const sampleDemos = [
      { demoId: "d-1", leadId: "l-1", counsellorId: "u-1", mentorId: "m-1", scheduledDate: "2026-12-12", assignedDate: "2026-12-11" },
    ]
    const sampleAdmissions = [
      { id: "a-1", leadId: "l-1", counsellorId: "u-1", paymentDate: "2026-12-15", confirmedAt: "2026-12-15T12:00:00Z" },
    ]

    const months = collectActivityMonths({
      leads: sampleLeads,
      followups: sampleFollowups,
      callLogs: sampleCalls,
      demos: sampleDemos,
      admissions: sampleAdmissions,
    })
    assert.ok(months.includes("2026-12"))
    assert.ok(months.includes("2026-11"))

    const allSeries = buildCrmActivitySeries({
      leads: sampleLeads,
      followups: sampleFollowups,
      callLogs: sampleCalls,
      demos: sampleDemos,
      admissions: sampleAdmissions,
    })
    assert.equal(allSeries.totals.callConnected, 1)
    assert.equal(allSeries.totals.demo, 2)
    assert.equal(allSeries.totals.admission, 1)
    assert.equal(allSeries.totals.followup, 2)
    assert.equal(allSeries.granularity, "month")

    const empSeries = buildCrmActivitySeries({
      leads: sampleLeads,
      followups: sampleFollowups,
      callLogs: sampleCalls,
      demos: sampleDemos,
      admissions: sampleAdmissions,
      employeeId: "u-1",
      monthFilter: "2026-12",
    })
    assert.equal(empSeries.totals.callConnected, 1)
    assert.equal(empSeries.totals.demo, 1)
    assert.equal(empSeries.totals.admission, 1)
    assert.equal(empSeries.totals.followup, 1)
    assert.equal(empSeries.granularity, "day")

    const daySeries = buildCrmActivitySeries({
      leads: sampleLeads,
      followups: sampleFollowups,
      callLogs: sampleCalls,
      demos: sampleDemos,
      admissions: sampleAdmissions,
      dateFilter: "2026-12-19",
    })
    assert.equal(daySeries.totals.callConnected, 1)
    assert.equal(daySeries.totals.followup, 2)
    assert.equal(daySeries.totals.demo, 0)
    assert.equal(daySeries.totals.admission, 0)

    // Multiple re-follow-ups & duplicate connected calls on the same lead must count once per lead
    const refollowupSeries = buildCrmActivitySeries({
      leads: sampleLeads,
      followups: [
        ...sampleFollowups,
        { id: "f-3", leadId: "l-1", assignedTo: "u-1", scheduledDate: "2026-12-20", followupDate: "2026-12-20T10:30:00Z", status: "Scheduled" },
        { id: "f-4", leadId: "l-1", assignedTo: "u-1", scheduledDate: "2026-12-21", followupDate: "2026-12-21T10:30:00Z", status: "Completed" },
      ],
      callLogs: [
        ...sampleCalls,
        { id: "c-3", leadId: "l-1", employeeId: "u-1", interactionDate: "2026-12-20T09:15:00Z", outcome: "Connected" },
      ],
      demos: sampleDemos,
      admissions: sampleAdmissions,
    })
    assert.equal(refollowupSeries.totals.followup, 2)
    assert.equal(refollowupSeries.totals.callConnected, 1)
  })

  await test("IST date helpers, central WhatsApp template, Academic Counsellor role naming, and report bounds work correctly", () => {
    // 20:00 UTC is 01:30 AM next day in Asia/Kolkata (+05:30)
    const utcNight = new Date("2026-12-19T20:00:00.000Z")
    assert.equal(getTodayIstIso(utcNight), "2026-12-20")
    assert.equal(getIstDateOffsetIso(-1, utcNight), "2026-12-19")
    assert.equal(toIstDateIso("2026-12-19T20:00:00.000Z"), "2026-12-20")

    assert.ok(WAYTONE_WHATSAPP_FOLLOWUP_TEMPLATE.includes("[Name]"))
    const msgNamed = buildWhatsAppFollowupMessage("Amina")
    assert.ok(msgNamed.includes("Hi Amina, Waytone-"))
    const msgUnnamed = buildWhatsAppFollowupMessage("")
    assert.ok(!msgUnnamed.includes("[Name]"))
    assert.ok(msgUnnamed.startsWith("Hi, Waytone-"))

    const waUrl = buildWhatsAppFollowupUrl("9876543210", msgNamed)
    assert.ok(waUrl !== null && waUrl.startsWith("https://wa.me/919876543210?text="))

    const metaHome = resolveRouteMeta("/dashboard/counsellor")
    assert.equal(metaHome.title, "Academic Counsellor Dashboard")

    const boundsTotal = resolveCounsellorReportBounds("total", "2026-12-20", "", "")
    assert.equal(boundsTotal.startIso, "1970-01-01")
    const boundsCustom = resolveCounsellorReportBounds("custom", "2026-12-20", "2026-12-01", "2026-12-15")
    assert.equal(boundsCustom.startIso, "2026-12-01")
    assert.equal(boundsCustom.endIso, "2026-12-15")

    assert.equal(resolveDefaultDirectContactSourceValue([]), "name:Direct Contact")
    assert.equal(
      resolveDefaultDirectContactSourceValue([
        { id: "src-1", name: "Facebook Ads", isActive: true },
        { id: "src-dc", name: "Direct Contact", isActive: true },
      ]),
      "src-dc"
    )

    assert.equal(resolveCompactCardAppearance({ stageName: "New Enquiry" }).tone, "new_enquiry")
    assert.ok(resolveCompactCardAppearance({ stageName: "New Enquiry" }).containerClass.includes("bg-white"))
    assert.ok(resolveCompactCardAppearance({ stageName: "Follow-up" }).containerClass.includes("bg-blue-50"))
    assert.ok(resolveCompactCardAppearance({ stageName: "Interest" }).containerClass.includes("bg-emerald-50"))
    assert.ok(resolveCompactCardAppearance({ stageName: "Demo Booked" }).containerClass.includes("bg-yellow-50"))
    assert.ok(resolveCompactCardAppearance({ stageName: "Admission", status: "Converted" }).containerClass.includes("bg-emerald-600"))
    assert.ok(resolveCompactCardAppearance({ stageName: "Lost", status: "Lost" }).containerClass.includes("bg-red-600"))
    assert.ok(resolveCompactCardAppearance({ stageName: "Call Not Attending", latestCallOutcome: "Call Not Attending" }).containerClass.includes("bg-zinc-200"))
    assert.ok(resolveCompactCardAppearance({ stageName: "Busy", latestCallOutcome: "Busy" }).containerClass.includes("bg-zinc-200"))
  })

  await test("CEO Source Pie Chart breakdown and Counsellor-only 10pt admission leaderboard calculate accurately", () => {
    const samplePieLeads = [
      { id: "p1", sourceName: "Facebook Ads", assignedTo: "c1", stageName: "Admission", status: "Converted", latestCallOutcome: "Connected", lossReasonName: "" },
      { id: "p2", sourceName: "Facebook Ads", assignedTo: "c2", stageName: "Follow-up", status: "Open", latestCallOutcome: "Call Back Requested", lossReasonName: "" },
      { id: "p3", sourceName: "Facebook Ads", assignedTo: null, stageName: "Lost", status: "Lost", latestCallOutcome: "Not Interested", lossReasonName: "Not Interested" },
      { id: "p4", sourceName: "Facebook Ads", assignedTo: "", stageName: "Busy", status: "Open", latestCallOutcome: "Busy", lossReasonName: "" },
      { id: "p5", sourceName: "Direct Contact", assignedTo: "c1", stageName: "New Enquiry", status: "Open", latestCallOutcome: "", lossReasonName: "" },
    ]
    const fbPie = computeSourcePieBreakdown(
      samplePieLeads,
      "Facebook Ads",
      [
        { leadId: "p1", outcome: "Connected" },
        { leadId: "p4", outcome: "Busy" },
      ],
      [{ leadId: "p2", status: "Scheduled" }],
    )
    assert.equal(fbPie.totalMatchingLeads, 4)
    assert.equal(fbPie.assignedLeads, 2)
    assert.equal(fbPie.unassignedLeads, 2)
    assert.equal(fbPie.assignedPercentage, 50)
    assert.equal(fbPie.unassignedPercentage, 50)
    assert.equal(fbPie.callsConnected, 3) // p1 (Admission+Connected), p2 (Follow-up), p3 (Lost) — p4 (Busy) excluded
    assert.equal(fbPie.processingStageCount, 1)
    assert.equal(fbPie.demoConverted, 1) // p2 has Scheduled demo
    assert.equal(fbPie.deadStageCount, 1)
    assert.equal(fbPie.admissionWonCount, 1)
    assert.equal(fbPie.categorizedTotal, 4)
    assert.equal(fbPie.slices.find((s) => s.key === "admission")?.count, 1)
    assert.equal(fbPie.slices.find((s) => s.key === "processing")?.count, 1)
    assert.equal(fbPie.slices.find((s) => s.key === "dead")?.count, 1)
    assert.equal(fbPie.slices.find((s) => s.key === "stuck")?.count, 1)
    assert.equal(fbPie.slices.find((s) => s.key === "not_started")?.count, 0)
    assert.equal(fbPie.slices.find((s) => s.key === "admission")?.percentage, 25)

    const allPie = computeSourcePieBreakdown(samplePieLeads, "all")
    assert.equal(allPie.totalMatchingLeads, 5)
    assert.equal(allPie.assignedLeads, 3)
    assert.equal(allPie.unassignedLeads, 2)
    assert.equal(allPie.slices.find((s) => s.key === "not_started")?.count, 1)
    assert.equal(allPie.slices.find((s) => s.key === "admission")?.count, 1)

    const availSources = extractAvailableLeadSources([
      ...samplePieLeads,
      { sourceName: "" },
    ])
    assert.equal(availSources.length, 2)
    assert.equal(availSources[0].name, "Facebook Ads")
    assert.equal(availSources[0].count, 4)
    assert.equal(availSources[1].name, "Direct Contact")
    assert.equal(availSources[1].count, 1)

    const staff = [
      { userId: "c1", fullName: "Counsellor A", role: "academic_counsellor", accountStatus: "active" },
      { userId: "c2", fullName: "Counsellor B", role: "academic_counsellor", accountStatus: "active" },
      { userId: "m1", fullName: "Mentor One", role: "demo_mentor", accountStatus: "active" },
      { userId: "mh1", fullName: "Marketing Head", role: "marketing_manager", accountStatus: "active" },
      { userId: "ceo1", fullName: "Nasim CEO", role: "ceo", accountStatus: "active" },
    ]
    const lbLeads = [
      { id: "l1", assignedTo: "c1", status: "Converted", stageName: "Admission" },
      { id: "l2", assignedTo: "c1", status: "Converted", stageName: "Admission" },
      { id: "l3", assignedTo: "m1", status: "Converted", stageName: "Admission" },
    ]
    const lbAdmissions = [
      { leadId: "l1", counsellorId: "c1" },
      { leadId: "l4", counsellorId: "c2" },
    ]
    const board = computeCounsellorAdmissionLeaderboard(staff, lbLeads, lbAdmissions)
    assert.equal(board.length, 2)
    assert.equal(board[0].userId, "c1")
    assert.equal(board[0].admissionsCount, 2)
    assert.equal(board[0].points, 20)
    assert.equal(board[1].userId, "c2")
    assert.equal(board[1].admissionsCount, 1)
    assert.equal(board[1].points, 10)

    assert.equal(resolveRouteMeta("/ceo/lead-status").title, "Lead Status Breakdown")
    assert.equal(resolveRouteMeta("/ceo/delete-approvals").title, "Lead Deletion Approvals")
    assert.equal(resolveRouteMeta("/ceo/audit-ledger").title, "Audit Point Ledger")
    assert.equal(resolveRouteMeta("/ceo/activity-history").title, "Complete CRM Activity History")
    assert.equal(resolveRouteMeta("/marketing/activity-graph").title, "Marketing Activity Graph")

    const mhToday = buildMarketingPeriodSeries({
      preset: "today",
      startIso: "2026-12-20",
      endIso: "2026-12-20",
      leads: [
        { id: "l1", status: "Converted", stageName: "Admission", enquiryDate: "2026-12-20", createdAt: "2026-12-20T04:00:00Z", updatedAt: "2026-12-20T09:00:00Z" },
      ],
      callLogs: [
        { id: "c1", leadId: "l1", employeeId: "u1", outcome: "Connected", interactionDate: "2026-12-20T05:00:00Z" },
        { id: "c2", leadId: "l2", employeeId: "u1", outcome: "Busy", interactionDate: "2026-12-20T06:00:00Z" },
      ],
      followups: [
        { id: "f1", leadId: "l1", assignedTo: "u1", followupDate: "2026-12-20", scheduledDate: "2026-12-20", createdAt: "2026-12-20T06:15:00Z", status: "Scheduled" },
        { id: "f2", leadId: "l1", assignedTo: "u1", followupDate: "2026-12-20", scheduledDate: "2026-12-20", createdAt: "2026-12-20T06:30:00Z", status: "Scheduled" },
      ],
      demos: [{ demoId: "d1", leadId: "l1", assignedDate: "2026-12-20", scheduledDate: "2026-12-20" }],
      admissions: [{ id: "a1", leadId: "l1", counsellorId: "u1", paymentDate: "2026-12-20", confirmedAt: "2026-12-20T09:00:00Z" }],
    })
    assert.equal(mhToday.granularity, "hour_slot")
    assert.equal(mhToday.buckets.length, 6)
    assert.equal(mhToday.totals.totalCalls, 2)
    assert.equal(mhToday.totals.connectedCalls, 1)
    assert.equal(mhToday.totals.followups, 1)
    assert.equal(mhToday.totals.demos, 1)
    assert.equal(mhToday.totals.admissions, 1)

    const mhWeek = buildMarketingPeriodSeries({
      preset: "week",
      startIso: "2026-12-14",
      endIso: "2026-12-20",
      leads: [],
      callLogs: [],
      followups: [],
      demos: [],
      admissions: [],
    })
    assert.equal(mhWeek.granularity, "day")
    assert.equal(mhWeek.buckets.length, 7)

    const mhCustomMonths = buildMarketingPeriodSeries({
      preset: "custom",
      startIso: "2026-09-01",
      endIso: "2026-12-20",
      leads: [
        { id: "l9", status: "Converted", stageName: "Admission", enquiryDate: "2026-10-12", createdAt: "2026-10-12T08:00:00Z", updatedAt: "2026-10-15T08:00:00Z" },
      ],
      callLogs: [],
      followups: [],
      demos: [],
      admissions: [],
    })
    assert.equal(mhCustomMonths.granularity, "month")
    assert.equal(mhCustomMonths.totals.admissions, 1)

    // Demo Students Status summary (Confirmed vs Pending vs Not Taken Admission)
    assert.equal(resolveRouteMeta("/mentor/grab-demos").title, "Grab Demo Students")
    assert.equal(resolveRouteMeta("/mentor/student-status").title, "Demo Students Status")
    const demoOutcomeSample = [
      { demoId: "d1", status: "Completed", admissionStatus: "Confirmed", notes: "", hasReport: true },
      { demoId: "d2", status: "Completed", admissionStatus: "Lost", notes: "Parent declined fees", hasReport: true },
      { demoId: "d3", status: "Student Absent", admissionStatus: "Pending", notes: "", hasReport: false },
      { demoId: "d4", status: "Scheduled", admissionStatus: "Pending", notes: "", hasReport: false },
    ]
    const demoReportsMap = new Map([
      ["d1", { admissionRecommendation: "Confirmed Admission", parentFeedback: "Very happy", mentorRemarks: "" }],
      ["d2", { admissionRecommendation: "Needs follow-up", parentFeedback: "Fee concern", mentorRemarks: "" }],
    ])
    const outcomeSummary = summarizeDemoStudentOutcomes(demoOutcomeSample, demoReportsMap)
    assert.equal(outcomeSummary.counts.total, 4)
    assert.equal(outcomeSummary.counts.admissionTaken, 1)
    assert.equal(outcomeSummary.counts.notTakenAdmission, 2)
    assert.equal(outcomeSummary.counts.pendingAdmission, 1)
    assert.equal(outcomeSummary.items.find((i) => i.demo.demoId === "d2")?.whatHappened.includes("Fee concern"), true)
    assert.equal(outcomeSummary.items.find((i) => i.demo.demoId === "d3")?.outcomeBucket, "not_taken")

    const csvSampleOut = buildLeadImportTemplateCsv({ includeSampleRow: true })
    assert.ok(csvSampleOut.startsWith("Phone Number,Parent Name,Student Name,Student Class,Interested Course,Lead Source,Notes"))
    assert.ok(csvSampleOut.includes("9876543210"))

    // Multi-status tick filter matching (2 or more statuses at a time)
    const leadNew = { stageName: "New Enquiry", status: "Open", latestCallOutcome: "" }
    const leadNotResp = { stageName: "Call Not Responding", status: "Open", latestCallOutcome: "Call Not Responding" }
    const leadBusy = { stageName: "Busy", status: "Open", latestCallOutcome: "Busy" }
    const leadFollow = { stageName: "Follow-up", status: "Open", latestCallOutcome: "Connected" }
    const leadAdm = { stageName: "Admission", status: "Converted", latestCallOutcome: "Connected" }
    assert.equal(matchesLeadStatusFilter(leadNew, []), true)
    assert.equal(matchesLeadStatusFilter(leadNew, ["New Enquiry", "Call Not Responding"]), true)
    assert.equal(matchesLeadStatusFilter(leadNotResp, ["New Enquiry", "Call Not Responding"]), true)
    assert.equal(matchesLeadStatusFilter(leadFollow, ["New Enquiry", "Call Not Responding"]), false)
    assert.equal(matchesLeadStatusFilter(leadBusy, ["Busy", "Follow-up"]), true)
    assert.equal(matchesLeadStatusFilter(leadFollow, ["Busy", "Follow-up"]), true)
    assert.equal(matchesLeadStatusFilter(leadAdm, ["Admission"]), true)

    // 14-stage, 6-group canonical pipeline (including Vacation Data) & extended Stuck/Dead End call outcomes
    assert.equal(WAYTONE_PIPELINE_STAGE_GROUPS.length, 6)
    assert.deepEqual([...WAYTONE_CALL_OUTCOME_STATUSES], [
      "Switch Off",
      "Busy",
      "Call Not Responding",
      "Call Not Attending",
      "Wrong Lead",
      "Not Interested",
      "Already Admission Done",
    ])
    const leadAlreadyAdm = { stageName: "Busy", status: "Open", latestCallOutcome: "Already Admission Done" }
    assert.equal(resolveLeadCanonicalStage(leadAlreadyAdm), "Already Admission Done")
    assert.equal(isLeadClosedForCalling(leadAlreadyAdm), true)
    assert.equal(matchesLeadStatusFilter(leadAlreadyAdm, ["Already Admission Done"]), true)
    assert.ok(resolveCompactCardAppearance(leadAlreadyAdm).containerClass.includes("bg-teal-600"))
    assert.ok(WAYTONE_LOST_REASON_PRESETS.length >= 6)
    const leadSwitchOff = { stageName: "Switch Off", status: "Open", latestCallOutcome: "Switch Off" }
    const leadWrongLead = { stageName: "Wrong Lead", status: "Open", latestCallOutcome: "Wrong Lead" }
    const leadCallNotAttending = { stageName: "Call Not Attending", status: "Open", latestCallOutcome: "Call Not Attending" }
    const leadNotInterested = { stageName: "Not Interested", status: "Open", latestCallOutcome: "Not Interested" }
    assert.equal(matchesLeadStatusFilter(leadSwitchOff, ["Switch Off", "Busy"]), true)
    assert.equal(matchesLeadStatusFilter(leadWrongLead, ["Wrong Lead", "Not Interested"]), true)
    assert.equal(matchesLeadStatusFilter(leadCallNotAttending, ["Call Not Attending"]), true)
    assert.ok(resolveCompactCardAppearance(leadSwitchOff).containerClass.includes("bg-zinc-200"))
    assert.ok(resolveCompactCardAppearance(leadCallNotAttending).containerClass.includes("bg-zinc-200"))
    assert.ok(resolveCompactCardAppearance(leadWrongLead).containerClass.includes("bg-red-600"))
    assert.ok(resolveCompactCardAppearance(leadNotInterested).containerClass.includes("bg-red-600"))

    // Lost stage gating: only allowed after entering a Processing stage
    assert.equal(isLeadEligibleForLostStage(leadNew), false)
    assert.equal(isLeadEligibleForLostStage(leadBusy), false)
    assert.equal(isLeadEligibleForLostStage(leadFollow), true)
    assert.equal(isLeadEligibleForLostStage({ stageName: "Interest" }), true)
    assert.equal(isLeadEligibleForLostStage({ stageName: "Demo Booked" }), true)
    assert.equal(
      isLeadEligibleForLostStage(leadBusy, [{ toStageName: "Follow-up" }]),
      true,
    )

    // Resolve canonical stage cleanly even when DB stageName is still New Enquiry / Follow-up + Stuck/Dead End outcome
    assert.equal(
      resolveLeadCanonicalStage({ stageName: "New Enquiry", status: "Open", latestCallOutcome: "Call Not Responding" }),
      "Call Not Responding",
    )
    assert.equal(
      resolveLeadCanonicalStage({ stageName: "Follow-up", status: "Open", latestCallOutcome: "Call Not Attending" }),
      "Call Not Attending",
    )
    assert.equal(
      resolveLeadCanonicalStage({ stageName: "Follow-up", status: "Open", latestCallOutcome: "Switch Off" }),
      "Switch Off",
    )
    assert.equal(
      resolveLeadCanonicalStage({ stageName: "New Enquiry", status: "Open", latestCallOutcome: "Not Interested" }),
      "Not Interested",
    )
    assert.equal(
      matchesLeadStatusFilter({ stageName: "New Enquiry", status: "Open", latestCallOutcome: "Not Interested" }, ["New Enquiry"]),
      false,
    )
    assert.equal(
      matchesLeadStatusFilter({ stageName: "New Enquiry", status: "Open", latestCallOutcome: "Call Not Responding" }, ["Call Not Responding"]),
      true,
    )

    // Dead End stages (Wrong Lead, Not Interested, Lost) & Admission hidden from To Call Queue
    assert.equal(isLeadLostOrNotInterested(leadNotInterested), true)
    assert.equal(isLeadLostOrNotInterested(leadWrongLead), true)
    assert.equal(isLeadClosedForCalling(leadNotInterested), true)
    assert.equal(isLeadClosedForCalling(leadWrongLead), true)
    assert.equal(isLeadClosedForCalling({ stageName: "Lost", status: "Lost", latestCallOutcome: "" }), true)
    assert.equal(isLeadClosedForCalling(leadAdm), true)
    assert.equal(isLeadClosedForCalling(leadFollow), false)
    assert.equal(isLeadClosedForCalling(leadBusy), false)

    // Call in Vacation / 3 Month Later moves lead out of Processing into Vacation Data store & hides from To Call Queue
    const leadVacation = { stageName: "Call in Vacation", status: "Open", latestCallOutcome: "Call in Vacation" }
    const leadVacationFromProcessing = { stageName: "Follow-up", status: "Open", latestCallOutcome: "Call in Vacation" }
    assert.equal(resolveLeadCanonicalStage(leadVacation), "Call in Vacation")
    assert.equal(resolveLeadCanonicalStage(leadVacationFromProcessing), "Call in Vacation")
    assert.equal(resolveLeadStageGroup(leadVacation), "Vacation Data")
    assert.equal(resolveLeadStageGroup(leadVacationFromProcessing), "Vacation Data")
    assert.equal(isLeadInVacationStage(leadVacation), true)
    assert.equal(isLeadClosedForCalling(leadVacation), true)
    assert.equal(isLeadLostOrNotInterested(leadVacation), false)
    assert.equal(matchesLeadStatusFilter(leadVacation, ["Processing Stage"]), false)
    assert.equal(matchesLeadStatusFilter(leadVacation, ["Vacation Data"]), true)
    assert.ok(resolveCompactCardAppearance(leadVacation).containerClass.includes("bg-violet-50"))

    // Telecaller Get My Today Report clipboard format
    const todayReportTxt = buildCounsellorTodayReportText({
      dateLabel: "21 Dec 2026",
      counsellorName: "Rahmath",
      todayAssignedData: 10,
      attemptedCallsToday: 15,
      connectedLeadsToday: 12,
      pendingCallsTodayAssigned: 4,
      processingStageCount: 3,
      stuckStageCount: 7,
      demoConvertedToday: 2,
      admissionsThisMonth: 5,
    })
    assert.ok(todayReportTxt.includes("Date :- 21 Dec 2026"))
    assert.ok(todayReportTxt.includes("Name :- Rahmath"))
    assert.ok(todayReportTxt.includes("Today assigned data :- 10"))
    assert.ok(todayReportTxt.includes("Attempted calls today :- 15"))
    assert.ok(todayReportTxt.includes("Connected leads today :- 12"))
    assert.ok(todayReportTxt.includes("Pending Calls :- 4"))
    assert.ok(todayReportTxt.includes("Followup data (Processing stage data) :- 3"))
    assert.ok(todayReportTxt.includes("Stuck stage data :- 7"))
    assert.ok(todayReportTxt.includes("Demo Converted :- 2"))
    assert.ok(todayReportTxt.includes("Total admission in this month :- 5"))

    // Telecaller 7 Quick Stats cards (excludes Pending & Stuck from Connected Leads Today; counts monthly admissions)
    const dailyStats = computeCounsellorDailyStats({
      todayIso: "2026-12-21",
      monthStartIso: "2026-12-01",
      leads: [
        { id: "l1", stageName: "New Enquiry", status: "Open", lastContactedAt: null, createdAt: "2026-12-21T08:00:00Z", updatedAt: "2026-12-21T08:00:00Z" },
        { id: "l2", stageName: "Switch Off", status: "Open", lastContactedAt: "2026-12-21T10:00:00Z", createdAt: "2026-12-20T10:00:00Z", updatedAt: "2026-12-21T10:00:00Z" },
        { id: "l3", stageName: "Follow-up", status: "Open", lastContactedAt: "2026-12-21T09:00:00Z", createdAt: "2026-12-20T09:00:00Z", updatedAt: "2026-12-21T09:00:00Z" },
        { id: "l4", stageName: "Demo Booked", status: "Open", lastContactedAt: "2026-12-21T10:00:00Z", createdAt: "2026-12-20T10:00:00Z", updatedAt: "2026-12-21T10:00:00Z" },
        { id: "l5", stageName: "Admission", status: "Converted", lastContactedAt: "2026-12-15T11:00:00Z", createdAt: "2026-12-10T11:00:00Z", updatedAt: "2026-12-15T11:00:00Z" },
        { id: "l6", stageName: "Not Interested", status: "Lost", lastContactedAt: "2026-12-21T12:00:00Z", createdAt: "2026-12-20T12:00:00Z", updatedAt: "2026-12-21T12:00:00Z" },
        { id: "l7", stageName: "Call Not Attending", status: "Open", lastContactedAt: "2026-12-20T10:00:00Z", createdAt: "2026-12-20T10:00:00Z", updatedAt: "2026-12-20T10:00:00Z" },
      ],
      assignments: [
        { leadId: "l1", assignedAt: "2026-12-21T08:00:00Z" },
        { leadId: "l3", assignedAt: "2026-12-21T08:30:00Z" },
      ],
      callLogs: [
        { leadId: "l2", interactionDate: "2026-12-21T10:00:00Z" },
        { leadId: "l3", interactionDate: "2026-12-21T09:00:00Z" },
        { leadId: "l4", interactionDate: "2026-12-21T10:00:00Z" },
      ],
      demos: [{ leadId: "l4", assignedDate: "2026-12-21" }],
      admissions: [{ leadId: "l5", paymentDate: "2026-12-15", confirmedAt: "2026-12-15T11:00:00Z" }],
    })
    assert.equal(dailyStats.todayAssignedData, 2) // l1 + l3 assigned today
    assert.equal(dailyStats.attemptedCallsToday, 4) // l2 + l3 + l4 + l6 called today (connected + stuck + dead)
    assert.equal(dailyStats.connectedLeadsToday, 3) // l3 + l4 + l6 (excludes l2 Stuck & l1 Pending)
    assert.equal(dailyStats.pendingCallsTodayAssigned, 1) // l1 (New Enquiry untouched; excludes l7 Stuck & called leads)
    assert.equal(dailyStats.processingStageCount, 2) // Follow-up (l3) + Demo Booked (l4)
    assert.equal(dailyStats.stuckStageCount, 2) // Switch Off (l2) + Call Not Attending (l7)
    assert.equal(dailyStats.demoConvertedToday, 1)
    assert.equal(dailyStats.admissionsThisMonth, 1) // l5 admitted Dec 15 in current month

    // 3 Stage Groups filter matching
    assert.equal(resolveLeadStageGroup({ stageName: "New Enquiry" }), "Not Started Stage")
    assert.equal(resolveLeadStageGroup({ stageName: "Follow-up" }), "Processing Stage")
    assert.equal(resolveLeadStageGroup({ stageName: "Demo Booked" }), "Processing Stage")
    assert.equal(resolveLeadStageGroup({ stageName: "Interest" }), "Processing Stage")
    assert.equal(resolveLeadStageGroup({ stageName: "Switch Off" }), "Stuck Stage")
    assert.equal(resolveLeadStageGroup({ stageName: "Call Not Attending" }), "Stuck Stage")
    assert.equal(matchesLeadStatusFilter({ stageName: "New Enquiry" }, ["Not Started Stage"]), true)
    assert.equal(matchesLeadStatusFilter({ stageName: "Demo Booked" }, ["Processing Stage"]), true)
    assert.equal(matchesLeadStatusFilter({ stageName: "Call Not Attending" }, ["Stuck Stage"]), true)
    assert.equal(matchesLeadStatusFilter({ stageName: "Call Not Attending" }, ["Processing Stage"]), false)

    // Counsellor Reports graph model (Day bar vs Week weekdays line vs Month line + Processing -> Admission conversion)
    const sampleReportLeads = [
      { id: "r1", stageName: "New Enquiry", status: "Open", lastContactedAt: null, enquiryDate: "2026-12-21", createdAt: "2026-12-21T08:00:00Z", updatedAt: "2026-12-21T08:00:00Z" },
      { id: "r2", stageName: "Switch Off", status: "Open", lastContactedAt: "2026-12-21T10:00:00Z", enquiryDate: "2026-12-20", createdAt: "2026-12-20T10:00:00Z", updatedAt: "2026-12-21T10:00:00Z" },
      { id: "r3", stageName: "Follow-up", status: "Open", lastContactedAt: "2026-12-21T09:00:00Z", enquiryDate: "2026-12-19", createdAt: "2026-12-19T09:00:00Z", updatedAt: "2026-12-21T09:00:00Z" },
      { id: "r4", stageName: "Demo Booked", status: "Open", lastContactedAt: "2026-12-21T11:00:00Z", enquiryDate: "2026-12-18", createdAt: "2026-12-18T11:00:00Z", updatedAt: "2026-12-21T11:00:00Z" },
      { id: "r5", stageName: "Admission", status: "Converted", lastContactedAt: "2026-12-21T12:00:00Z", enquiryDate: "2026-12-17", createdAt: "2026-12-17T12:00:00Z", updatedAt: "2026-12-21T12:00:00Z" },
    ]
    const dayReport = buildCounsellorReportSeries({
      preset: "day",
      startIso: "2026-12-21",
      endIso: "2026-12-21",
      leads: sampleReportLeads,
      assignments: [{ leadId: "r1", assignedAt: "2026-12-21T08:00:00Z" }],
      callLogs: [
        { leadId: "r2", interactionDate: "2026-12-21T10:00:00Z" },
        { leadId: "r3", interactionDate: "2026-12-21T09:00:00Z" },
        { leadId: "r4", interactionDate: "2026-12-21T11:00:00Z" },
      ],
      demos: [{ leadId: "r4", assignedDate: "2026-12-21", scheduledDate: "2026-12-22" }],
      admissions: [{ leadId: "r5", confirmedAt: "2026-12-21T12:00:00Z", paymentDate: "2026-12-21" }],
    })
    assert.equal(dayReport.chartType, "bar")
    assert.equal(dayReport.metrics.assignedLeads, 1)
    assert.equal(dayReport.metrics.attemptedCalls, 4) // r2, r3, r4, r5 called today
    assert.equal(dayReport.metrics.connectedLeads, 3) // r3, r4, r5 (excludes r1 New Enquiry & r2 Switch Off)
    assert.equal(dayReport.metrics.processingLeads, 2) // r3 Follow-up + r4 Demo Booked
    assert.equal(dayReport.metrics.stuckLeads, 1) // r2 Switch Off
    assert.equal(dayReport.metrics.demosBooked, 1)
    assert.equal(dayReport.metrics.admissions, 1)
    assert.equal(dayReport.metrics.processingStageBase, 3) // r3 Follow-up + r4 Demo Booked + r5 Admission (excludes r1 & r2)
    assert.equal(dayReport.metrics.conversionRate, 33) // 1 / 3 = 33%, NOT 1 / 5

    const weekReport = buildCounsellorReportSeries({
      preset: "week",
      startIso: "2026-12-15",
      endIso: "2026-12-21",
      leads: sampleReportLeads,
      assignments: [{ leadId: "r1", assignedAt: "2026-12-21T08:00:00Z" }],
      callLogs: [{ leadId: "r3", interactionDate: "2026-12-21T09:00:00Z" }],
      demos: [{ leadId: "r4", assignedDate: "2026-12-21", scheduledDate: "2026-12-22" }],
      admissions: [{ leadId: "r5", confirmedAt: "2026-12-21T12:00:00Z", paymentDate: "2026-12-21" }],
    })
    assert.equal(weekReport.chartType, "line")
    assert.equal(weekReport.buckets.length, 7)

    const monthSummaryCheck = computeCounsellorPeriodReport({
      startIso: "2026-12-01",
      endIso: "2026-12-21",
      leads: sampleReportLeads,
      assignments: [],
      callLogs: [],
      demos: [],
      admissions: [{ leadId: "r5", confirmedAt: "2026-12-21T12:00:00Z", paymentDate: "2026-12-21" }],
    })
    assert.equal(monthSummaryCheck.assignedLeads, 5)
    assert.equal(monthSummaryCheck.admissions, 1)

    // CEO Overview filters (Today/Week/Month/Year + Staff) and Multi-Staff Comparison Graph
    assert.deepEqual(resolveCeoPeriodBounds("year", "2026-12-21"), {
      startIso: "2026-01-01",
      endIso: "2026-12-31",
    })
    const ceoLeadsSample = [
      { id: "c1", assignedTo: "u1", stageName: "Follow-up", status: "Open", lastContactedAt: "2026-12-21T09:00:00Z", createdAt: "2026-12-21T08:00:00Z", updatedAt: "2026-12-21T09:00:00Z" },
      { id: "c2", assignedTo: null, stageName: "New Enquiry", status: "Open", lastContactedAt: null, createdAt: "2026-12-21T08:30:00Z", updatedAt: "2026-12-21T08:30:00Z" },
      { id: "c3", assignedTo: "u1", stageName: "Not Interested", status: "Lost", lastContactedAt: "2026-12-21T10:00:00Z", createdAt: "2026-12-21T08:00:00Z", updatedAt: "2026-12-21T10:00:00Z" },
      { id: "c4", assignedTo: "u2", stageName: "Demo Booked", status: "Open", lastContactedAt: "2026-12-21T11:00:00Z", createdAt: "2026-12-21T09:00:00Z", updatedAt: "2026-12-21T11:00:00Z" },
      { id: "c5", assignedTo: "u2", stageName: "Admission", status: "Converted", lastContactedAt: "2026-12-21T12:00:00Z", createdAt: "2026-12-21T09:30:00Z", updatedAt: "2026-12-21T12:00:00Z" },
    ]
    const ceoAllToday = computeCeoOverviewMetrics({
      startIso: "2026-12-21",
      endIso: "2026-12-21",
      staffId: "all",
      leads: ceoLeadsSample,
      assignments: [{ leadId: "c1", assignedTo: "u1", assignedAt: "2026-12-21T08:00:00Z" }],
      callLogs: [],
      demos: [{ leadId: "c4", counsellorId: "u2", mentorId: "m1", assignedDate: "2026-12-21", scheduledDate: "2026-12-22" }],
      admissions: [{ leadId: "c5", counsellorId: "u2", confirmedAt: "2026-12-21T12:00:00Z", paymentDate: "2026-12-21" }],
    })
    assert.equal(ceoAllToday.totalAssignedLeads, 4)
    assert.equal(ceoAllToday.totalUnassignedLeads, 1)
    assert.equal(ceoAllToday.demoConverted, 1)
    assert.equal(ceoAllToday.processingStageCount, 2) // c1 Follow-up + c4 Demo Booked
    assert.equal(ceoAllToday.deadStageCount, 1) // c3 Not Interested
    assert.equal(ceoAllToday.admissionConverted, 1) // c5 Admission

    const staffCmp = computeCeoStaffComparisonRows({
      startIso: "2026-12-21",
      endIso: "2026-12-21",
      staffList: [
        { userId: "u1", fullName: "Staff One" },
        { userId: "u2", fullName: "Staff Two" },
      ],
      leads: ceoLeadsSample,
      callLogs: [
        { leadId: "c1", employeeId: "u1", interactionDate: "2026-12-21T09:00:00Z" },
        { leadId: "c3", employeeId: "u1", interactionDate: "2026-12-21T10:00:00Z" },
      ],
      demos: [{ leadId: "c4", counsellorId: "u2", mentorId: "m1", assignedDate: "2026-12-21", scheduledDate: "2026-12-22" }],
      admissions: [{ leadId: "c5", counsellorId: "u2", confirmedAt: "2026-12-21T12:00:00Z", paymentDate: "2026-12-21" }],
    })
    assert.equal(staffCmp[0].callConnected, 2)
    assert.equal(staffCmp[0].deadStageCount, 1)
    assert.equal(staffCmp[1].demoConverted, 1)
    assert.equal(staffCmp[1].admissions, 1)

    // Academic Counsellor Overall Scoreboard (+1 Call Connect, +2 Processing, +5 Demo, +10 Admission, -1 Stuck, -1 Dead)
    const overallScoreboard = computeCounsellorOverallScoreboard({
      startIso: "2026-12-21",
      endIso: "2026-12-21",
      staffDirectory: [
        { userId: "u1", fullName: "Counsellor One", role: "academic_counsellor", accountStatus: "active" },
        { userId: "u2", fullName: "Counsellor Two", role: "academic_counsellor", accountStatus: "active" },
        { userId: "m1", fullName: "Mentor", role: "demo_mentor", accountStatus: "active" },
      ],
      leads: ceoLeadsSample,
      callLogs: [
        { leadId: "c1", employeeId: "u1", interactionDate: "2026-12-21T09:00:00Z" },
        { leadId: "c3", employeeId: "u1", interactionDate: "2026-12-21T10:00:00Z" },
      ],
      demos: [{ leadId: "c4", counsellorId: "u2", mentorId: "m1", assignedDate: "2026-12-21", scheduledDate: "2026-12-22" }],
      admissions: [{ leadId: "c5", counsellorId: "u2", confirmedAt: "2026-12-21T12:00:00Z", paymentDate: "2026-12-21" }],
    })
    assert.equal(overallScoreboard.length, 2) // Excludes Mentor
    assert.equal(overallScoreboard[0].userId, "u2") // u2 has Connected(2)+Proc(1)+Demo(1)+Adm(1) = 2+2+5+10 = 19 pts
    assert.equal(overallScoreboard[0].score, 19)
    assert.equal(overallScoreboard[1].userId, "u1") // u1 has Connected(2)+Proc(1)-Dead(1) = 2+2-1 = 3 pts
    assert.equal(overallScoreboard[1].score, 3)

    // Criteria-specific ranking (e.g. Low Dead Stage & Select Month bounds)
    const lowDeadRank = computeCounsellorOverallScoreboard({
      startIso: "2026-12-21",
      endIso: "2026-12-21",
      criterion: "low_dead",
      staffDirectory: [
        { userId: "u1", fullName: "Counsellor One", role: "academic_counsellor", accountStatus: "active" },
        { userId: "u2", fullName: "Counsellor Two", role: "academic_counsellor", accountStatus: "active" },
      ],
      leads: ceoLeadsSample,
      callLogs: [{ leadId: "c3", employeeId: "u1", interactionDate: "2026-12-21T10:00:00Z" }],
      demos: [{ leadId: "c4", counsellorId: "u2", mentorId: "m1", assignedDate: "2026-12-21", scheduledDate: "2026-12-22" }],
      admissions: [{ leadId: "c5", counsellorId: "u2", confirmedAt: "2026-12-21T12:00:00Z", paymentDate: "2026-12-21" }],
    })
    assert.equal(lowDeadRank[0].userId, "u2") // 0 dead beats 1 dead
    assert.equal(lowDeadRank[0].criterionValue, 0)
    assert.equal(lowDeadRank[0].rank, 1)
    assert.deepEqual(resolveCeoPeriodBounds("month", "2026-12-21", "2026-11"), {
      startIso: "2026-11-01",
      endIso: "2026-11-30",
    })
    assert.deepEqual(resolveCeoPeriodBounds("year", "2026-12-21", undefined, "2025"), {
      startIso: "2025-01-01",
      endIso: "2025-12-31",
    })
    const totalBounds = resolveCeoPeriodBounds("total", "2026-12-21")
    assert.ok(totalBounds.startIso <= "2020-01-01" && totalBounds.endIso >= "2026-12-21")

    // Marketing Campaign Tracking (Data Collected, Lead Cost, ROAS, Graph points)
    const sampleCampaigns = [
      {
        id: "camp-1",
        companyId: "c1",
        campaignName: "Dec Instagram Drive",
        campaignType: "Lead / Admission",
        sourceId: "src-ig",
        sourceName: "Instagram Ads",
        status: "Active",
        startingDate: "2026-12-20",
        endingDate: null,
        budget: 10000,
        spendingLimit: 5000,
        numericalGoal: 50,
        targetRoi: 200,
        objective: "Lead Generation",
        aim: "50",
        aimType: "Lead",
        additionalAims: [{ id: "aim-2", aimType: "Admissions", aim: "10" }],
        responsibleUserId: "u1",
        responsibleName: "Anshida",
        amountSpent: 2000,
        dataCollectedManual: 20,
        revenueGenerated: 10000,
        createdBy: "u1",
        createdAt: "2026-12-20T00:00:00Z",
        updatedAt: "2026-12-21T00:00:00Z",
      },
      {
        id: "camp-2",
        companyId: "c1",
        campaignName: "Followers Growth Push",
        campaignType: "Followers Increase",
        sourceId: null,
        sourceName: "",
        status: "Active",
        startingDate: "2026-12-21",
        endingDate: null,
        budget: 5000,
        spendingLimit: null,
        numericalGoal: 1000,
        targetRoi: 0,
        objective: "Followers Increase",
        aim: "1000",
        aimType: "Count: Followers",
        additionalAims: [],
        responsibleUserId: "u1",
        responsibleName: "Anshida",
        amountSpent: 1500,
        dataCollectedManual: 400,
        revenueGenerated: 0,
        createdBy: "u1",
        createdAt: "2026-12-21T00:00:00Z",
        updatedAt: "2026-12-21T00:00:00Z",
      },
    ]
    const sampleCampaignReports = [
      {
        id: "rep-1",
        companyId: "c1",
        campaignId: "camp-1",
        reportDate: "2026-12-21",
        dataCollected: 25,
        amountSpent: 2500,
        revenueGenerated: 10000,
        roi: 300,
        notes: "Strong reels CPL",
        aimUpdates: [{ aimId: "aim-2", aimType: "Admissions", count: 4 }],
        recordedBy: "u1",
        recordedByName: "Anshida",
        createdAt: "2026-12-21T10:00:00Z",
      },
    ]
    const trackedCampaigns = computeMarketingCampaignTracking({
      campaigns: sampleCampaigns,
      reports: sampleCampaignReports,
      leads: [],
      admissions: [],
    })
    assert.equal(trackedCampaigns[0].totalDataCollected, 25)
    assert.equal(trackedCampaigns[0].goalBalance, 25) // 50 goal - 25 collected
    assert.equal(trackedCampaigns[0].pendingToAim, 25)
    assert.equal(trackedCampaigns[0].totalSpent, 2500)
    assert.equal(trackedCampaigns[0].leadCost, 100)
    assert.equal(trackedCampaigns[0].roas, 4)
    assert.equal(trackedCampaigns[0].goalProgressPct, 50)
    assert.equal(trackedCampaigns[1].pendingToAim, 600) // 1000 followers - 400 gained
    assert.equal(resolveAimTypeDisplay("Count: Followers").cardMetricLabel, "Followers")
    assert.equal(resolveAimTypeDisplay("Lead").cardMetricLabel, "Lead Collected")
    assert.equal(resolveAimTypeDisplay("Data").cardMetricLabel, "Data Collected")
    assert.equal(resolveAimTypeDisplay("Admissions").cardMetricLabel, "Admission Completed")
    assert.equal(trackedCampaigns[0].allAims.length, 2)
    assert.equal(trackedCampaigns[0].allAims[1].achieved, 4)
    assert.equal(trackedCampaigns[0].allAims[1].pending, 6) // 10 - 4

    const todayCampChart = buildMarketingCampaignPeriodChartSeries({
      rows: trackedCampaigns,
      selectedCampaignId: "camp-1",
      selectedAimId: "primary",
      period: "today",
      todayIso: "2026-12-21",
      leads: [],
      admissions: [],
    })
    assert.equal(todayCampChart.chartType, "bar")
    assert.equal(todayCampChart.points[0].dataCollected, 25)

    const weekCampChart = buildMarketingCampaignPeriodChartSeries({
      rows: trackedCampaigns,
      selectedCampaignId: "camp-1",
      selectedAimId: "aim-2",
      period: "week",
      todayIso: "2026-12-21",
      leads: [],
      admissions: [],
    })
    assert.equal(weekCampChart.chartType, "line")
    assert.equal(weekCampChart.points.length, 7)
    assert.equal(weekCampChart.points[6].dataCollected, 4)
    const campGraphPts = buildMarketingCampaignGraphPoints({
      rows: trackedCampaigns,
      selectedCampaignId: "camp-1",
      leads: [],
      admissions: [],
    })
    assert.equal(campGraphPts.length, 1)
    assert.equal(campGraphPts[0].leadCost, 100)
    assert.equal(campGraphPts[0].roas, 4)
  })

  await test("Marketing Head overview KPIs, staff filter, Low Lead alert (<200), Processing Follow-ups, Pending Demo Bookings & Dead Stage", async () => {
    const sampleLeads = [
      { id: "m1", parentName: "P1", studentName: "S1", primaryPhone: "9876500001", stageName: "Follow-up", status: "Active", assignedTo: "u1", enquiryDate: "2026-12-10", updatedAt: "2026-12-22T05:00:00Z", createdAt: "2026-12-10T05:00:00Z" },
      { id: "m2", parentName: "P2", studentName: "S2", primaryPhone: "9876500002", stageName: "Demo Booked", status: "Active", assignedTo: "u1", enquiryDate: "2026-12-11", updatedAt: "2026-12-22T06:00:00Z", createdAt: "2026-12-11T05:00:00Z" },
      { id: "m3", parentName: "P3", studentName: "S3", primaryPhone: "9876500003", stageName: "Demo Completed", status: "Active", assignedTo: "u2", enquiryDate: "2026-12-12", updatedAt: "2026-12-22T07:00:00Z", createdAt: "2026-12-12T05:00:00Z" },
      { id: "m4", parentName: "P4", studentName: "S4", primaryPhone: "9876500004", stageName: "Admission", status: "Converted", assignedTo: "u1", enquiryDate: "2026-12-08", updatedAt: "2026-12-22T08:00:00Z", createdAt: "2026-12-08T05:00:00Z" },
      { id: "m5", parentName: "P5", studentName: "S5", primaryPhone: "9876500005", stageName: "Not Interested", status: "Lost", assignedTo: "u2", enquiryDate: "2026-12-09", updatedAt: "2026-12-22T09:00:00Z", createdAt: "2026-12-09T05:00:00Z" },
    ]
    const calls = [
      { id: "c1", leadId: "m1", employeeId: "u1", interactionDate: "2026-12-22T05:30:00Z", outcome: "Follow-up" },
      { id: "c2", leadId: "m2", employeeId: "u1", interactionDate: "2026-12-22T06:30:00Z", outcome: "Connected" },
      { id: "c3", leadId: "m3", employeeId: "u2", interactionDate: "2026-12-22T07:30:00Z", outcome: "Busy" },
    ]
    const allStaff = computeMarketingOverviewMetrics({
      staffScopedLeads: sampleLeads,
      allLeads: sampleLeads,
      unassignedLeadsCount: 150,
      filteredCalls: calls,
      filteredFollowups: [],
      demos: [
        { id: "d1", leadId: "m2", counsellorId: "u1", status: "Scheduled", scheduledDate: "2026-12-23" },
        { id: "d2", leadId: "m3", counsellorId: "u2", status: "Completed", scheduledDate: "2026-12-21" },
      ],
      admissions: [
        { id: "a1", leadId: "m4", counsellorId: "u1", confirmedAt: "2026-12-22", paymentDate: "2026-12-22", paidAmount: 5000, packageAmount: 5000 },
      ],
      campaigns: [
        { id: "mc1", status: "Active" },
        { id: "mc2", status: "Inactive" },
      ],
      startIso: "2026-12-22",
      endIso: "2026-12-22",
      selectedStaffId: "all",
    })
    assert.equal(allStaff.totalLeads, 5)
    assert.equal(allStaff.isLowUnassignedLeads, true)
    assert.equal(allStaff.connectedCalls, 2) // Follow-up + Connected; Busy excluded
    assert.equal(allStaff.pendingFollowups, 3) // Follow-up + Demo Booked + Demo Completed (Processing Stage)
    assert.equal(allStaff.demoBookings, 1) // Only m2 Pending For Demo class (m3 already Completed)
    assert.equal(allStaff.admissions, 1)
    assert.equal(allStaff.lostLeads, 1) // Not Interested (Dead lead stage)
    assert.equal(allStaff.activeCampaigns, 1)

    const highPool = computeMarketingOverviewMetrics({
      staffScopedLeads: sampleLeads.filter((l) => l.assignedTo === "u2"),
      allLeads: sampleLeads,
      unassignedLeadsCount: 250,
      filteredCalls: calls.filter((c) => c.employeeId === "u2"),
      filteredFollowups: [],
      demos: [],
      admissions: [],
      campaigns: [{ id: "mc1", status: "Active" }],
      startIso: "2026-12-22",
      endIso: "2026-12-22",
      selectedStaffId: "u2",
    })
    assert.equal(highPool.totalLeads, 2)
    assert.equal(highPool.isLowUnassignedLeads, false)
    assert.equal(highPool.connectedCalls, 0)
    assert.equal(highPool.pendingFollowups, 1)
    assert.equal(highPool.demoBookings, 0)
    assert.equal(highPool.admissions, 0)
    assert.equal(highPool.lostLeads, 1)

    const curvePath = buildCurvedSvgPath(
      [
        { x: 0, y: 180 },
        { x: 60, y: 40 },
        { x: 120, y: 180 },
      ],
      20,
      180,
    )
    assert.ok(curvePath.startsWith("M 0 180 C "))

    const trendWithDead = buildMarketingPeriodSeries({
      preset: "today",
      startIso: "2026-12-22",
      endIso: "2026-12-22",
      leads: sampleLeads,
      callLogs: calls,
      followups: [],
      demos: [],
      admissions: [],
    })
    assert.equal(trendWithDead.totals.connectedCalls, 2)
    assert.equal(trendWithDead.totals.lostLeads, 1)

    const ceoCurved = buildCeoOverviewCurvedSeries({
      preset: "today",
      startIso: "2026-12-22",
      endIso: "2026-12-22",
      staffIds: ["u1", "u2"],
      comparisonStaffIds: ["u1", "u2"],
      leads: sampleLeads,
      assignments: [
        { leadId: "m1", assignedTo: "u1", assignedAt: "2026-12-22T05:00:00Z" },
        { leadId: "m3", assignedTo: "u2", assignedAt: "2026-12-22T07:00:00Z" },
      ],
      callLogs: calls,
      demos: [{ id: "d1", leadId: "m2", counsellorId: "u1", status: "Scheduled", scheduledDate: "2026-12-22" }],
      admissions: [{ id: "a1", leadId: "m4", counsellorId: "u1", confirmedAt: "2026-12-22", paymentDate: "2026-12-22" }],
    })
    assert.equal(ceoCurved.granularity, "hour_slot")
    assert.equal(ceoCurved.totals.assignedLeads, 2)
    assert.ok(ceoCurved.totals.attemptedCalls >= ceoCurved.totals.callConnected)
    assert.equal(ceoCurved.totals.callConnected, 2)
    assert.equal(ceoCurved.totals.admissions, 1)
    const u1Calls = ceoCurved.buckets.reduce((s, b) => s + (b.byStaff.u1?.callConnected ?? 0), 0)
    const u1Attempted = ceoCurved.buckets.reduce((s, b) => s + (b.byStaff.u1?.attemptedCalls ?? 0), 0)
    assert.equal(u1Calls, 2)
    assert.ok(u1Attempted >= 2)
    assert.equal(OTHER_LOSS_REASON_VALUE, "__other__")
    const mergedReasons = buildCommonReasonOptions([
      { id: "r1", name: "Hostel Not Required" },
      { id: "r2", name: "Fee Issue" },
      { id: "r3", name: "Other" },
    ])
    assert.ok(mergedReasons.some((r) => r.name === "Hostel Not Required" && r.dbId === "r1"))
    assert.equal(mergedReasons.filter((r) => r.name.toLowerCase() === "fee issue").length, 1)
    assert.equal(mergedReasons.some((r) => r.name === "Other"), false)
    assert.equal(resolveStaffDashboardPath("ceo", "u-ceo"), "/dashboard/ceo")
    assert.equal(resolveStaffDashboardPath("academic_counsellor", "u-123"), "/dashboard/counsellor?staffId=u-123")
    assert.equal(resolveStaffDashboardPath("demo_mentor", "u-456"), "/dashboard/mentor?staffId=u-456")
    assert.equal(resolveStaffDashboardPath("marketing_manager", "u-789"), "/dashboard/marketing?staffId=u-789")
    const ySlides = buildYesterdayTopPerformerSlides([
      { fullName: "Archana", demoConverted: 3, callConnected: 12, processingStageCount: 4 },
      { fullName: "Rahmath", demoConverted: 1, callConnected: 19, processingStageCount: 9 },
    ])
    assert.deepEqual(
      ySlides.map((s) => ({ key: s.key, name: s.performerName, count: s.count })),
      [
        { key: "demo", name: "Archana", count: 3 },
        { key: "call_connected", name: "Rahmath", count: 19 },
        { key: "followup", name: "Rahmath", count: 9 },
      ],
    )

    // Overview clickable metric buckets agree cleanly with Period filters (Today | Week | Month | Year)
    const ovToday = computeCounsellorOverviewMetricBuckets({
      period: "today",
      todayIso: "2026-12-22",
      weekStartIso: "2026-12-16",
      monthStartIso: "2026-12-01",
      leads: [
        { id: "o1", stageName: "New Enquiry", status: "Open", createdAt: "2026-12-22T06:00:00Z", updatedAt: "2026-12-22T06:00:00Z", lastContactedAt: null },
        { id: "o2", stageName: "Follow-up", status: "Open", createdAt: "2026-12-18T06:00:00Z", updatedAt: "2026-12-22T07:00:00Z", lastContactedAt: "2026-12-22T07:00:00Z" },
        { id: "o3", stageName: "Busy", status: "Open", createdAt: "2026-12-18T06:00:00Z", updatedAt: "2026-12-22T08:00:00Z", lastContactedAt: "2026-12-22T08:00:00Z" },
        { id: "o4", stageName: "Admission", status: "Converted", createdAt: "2026-12-05T06:00:00Z", updatedAt: "2026-12-19T08:00:00Z", lastContactedAt: "2026-12-19T08:00:00Z" },
        { id: "o5", stageName: "Not Interested", status: "Lost", createdAt: "2026-12-18T06:00:00Z", updatedAt: "2026-12-22T09:00:00Z", lastContactedAt: "2026-12-22T09:00:00Z" },
      ],
      assignments: [],
      callLogs: [
        { leadId: "o2", interactionDate: "2026-12-22T07:00:00Z" },
        { leadId: "o3", interactionDate: "2026-12-22T08:00:00Z" },
      ],
      demos: [],
      admissions: [{ leadId: "o4", paymentDate: "2026-12-19", confirmedAt: "2026-12-19" }],
    })
    assert.equal(ovToday.find((b) => b.key === "assigned")?.leads.map((l) => l.id).join(","), "o1")
    assert.equal(ovToday.find((b) => b.key === "attempted")?.leads.map((l) => l.id).join(","), "o2,o3,o5")
    assert.equal(ovToday.find((b) => b.key === "pending_calls")?.leads.map((l) => l.id).join(","), "o1")
    assert.equal(ovToday.find((b) => b.key === "connected")?.leads.map((l) => l.id).join(","), "o2,o5")
    assert.equal(ovToday.find((b) => b.key === "processing")?.leads.map((l) => l.id).join(","), "o2")
    assert.equal(ovToday.find((b) => b.key === "stuck")?.leads.map((l) => l.id).join(","), "o3")
    assert.equal(ovToday.find((b) => b.key === "dead"), undefined)
    assert.equal(ovToday.find((b) => b.key === "demo"), undefined)
    assert.equal(ovToday.find((b) => b.key === "admission")?.leads.map((l) => l.id).join(","), "o4")

    // Month-based Revenue Box: 1 Call Connect = 2 points + 10% commission on Admission Paid Fees
    // Strictly excludes Attempted/Stuck/New Enquiry leads even when a call log had an outcome string
    const revDec = computeCounsellorMonthlyRevenue({
      monthKey: "2026-12",
      todayIso: "2026-12-22",
      leads: [
        { id: "v1", stageName: "Follow-up", status: "Open", lastContactedAt: "2026-12-22T09:00:00Z" },
        { id: "v2", stageName: "Interest", status: "Open", lastContactedAt: "2026-12-21T10:00:00Z" },
        { id: "v3", stageName: "Switch Off", status: "Open", lastContactedAt: "2026-12-22T11:00:00Z" }, // Stuck -> excluded
        { id: "v4", stageName: "New Enquiry", status: "Open", lastContactedAt: "2026-12-22T12:00:00Z" }, // Raw attempt -> excluded
      ],
      callLogs: [
        { leadId: "v1", interactionDate: "2026-12-21T09:00:00Z", outcome: "Connected" },
        { leadId: "v1", interactionDate: "2026-12-22T09:00:00Z", outcome: "Connected" }, // 2 different days -> 2 connects
        { leadId: "v1", interactionDate: "2026-12-22T15:00:00Z", outcome: "Connected" }, // Same day -> deduplicated
        { leadId: "v2", interactionDate: "2026-12-21T10:00:00Z", outcome: "Interested" },
        { leadId: "v3", interactionDate: "2026-12-22T11:00:00Z", outcome: "Call" }, // Stuck lead with generic outcome -> excluded
        { leadId: "v4", interactionDate: "2026-12-22T12:00:00Z", outcome: "Connected" }, // New Enquiry lead -> excluded
      ],
      admissions: [
        { id: "a1", leadId: "v1", paidAmount: 25000, paymentDate: "2026-12-22", confirmedAt: "2026-12-22" },
        { id: "a2", leadId: "v2", paidAmount: 10000, paymentDate: "2026-11-28", confirmedAt: "2026-11-28" }, // Previous month
      ],
    })
    assert.equal(revDec.todayConnectedCalls, 1)
    assert.equal(revDec.todayCallConnectPoints, 2)
    assert.equal(revDec.monthConnectedCalls, 3) // v1(Dec21), v1(Dec22), v2(Dec21)
    assert.equal(revDec.monthCallConnectPoints, 6)
    assert.equal(revDec.monthAdmissionCount, 1)
    assert.equal(revDec.monthAdmissionPaidFees, 25000)
    assert.equal(revDec.monthAdmissionCommission, 2500)
    assert.equal(revDec.totalMonthRevenue, 2506)
    assert.equal(revDec.dailyCallConnectBreakdown.length, 2)
    assert.equal(revDec.admissionCommissionBreakdown.length, 1)

    // Already Admission Done leads never count toward Admissions or Admission Commission
    const revWithAlreadyAdm = computeCounsellorMonthlyRevenue({
      monthKey: "2026-12",
      todayIso: "2026-12-22",
      leads: [
        { id: "v_old", stageName: "Busy", status: "Converted", latestCallOutcome: "Already Admission Done" },
      ],
      callLogs: [],
      admissions: [
        { id: "a_old", leadId: "v_old", paidAmount: 25000, paymentDate: "2026-12-22", confirmedAt: "2026-12-22" },
      ],
    })
    assert.equal(revWithAlreadyAdm.monthAdmissionCount, 0)
    assert.equal(revWithAlreadyAdm.monthAdmissionCommission, 0)

    const revNov = computeCounsellorMonthlyRevenue({
      monthKey: "2026-11",
      todayIso: "2026-12-22",
      leads: [],
      callLogs: [],
      admissions: [
        { id: "a1", leadId: "v1", paidAmount: 25000, paymentDate: "2026-12-22", confirmedAt: "2026-12-22" },
        { id: "a2", leadId: "v2", paidAmount: 10000, paymentDate: "2026-11-28", confirmedAt: "2026-11-28" },
      ],
    })
    assert.equal(revNov.monthAdmissionCount, 1)
    assert.equal(revNov.monthAdmissionCommission, 1000)
    assert.equal(revNov.totalMonthRevenue, 1000)

    // Admission Fee Summary with Discount + Invoice Meta + Printable HTML
    const admFeeCalc = calculateAdmissionFeeSummary({
      packageAmount: 25000,
      discountAmount: 3000,
      feesPaid: 15000,
    })
    assert.deepEqual(admFeeCalc, {
      packageAmount: 25000,
      discountAmount: 3000,
      netPayableAmount: 22000,
      feesPaid: 15000,
      balanceAmount: 7000,
    })
    const encodedAdmNotes = buildAdmissionNotesWithInvoiceMeta({
      userNotes: "Evening batch",
      phoneNumber: "+91 98765 43210",
      grossPackageAmount: 25000,
      discountAmount: 3000,
    })
    const parsedAdmMeta = parseAdmissionInvoiceMeta(encodedAdmNotes)
    assert.equal(parsedAdmMeta.cleanNotes, "Evening batch")
    assert.equal(parsedAdmMeta.phoneNumber, "9876543210")
    assert.equal(parsedAdmMeta.grossPackageAmount, 25000)
    assert.equal(parsedAdmMeta.discountAmount, 3000)

    const invHtml = buildAdmissionInvoiceHtml({
      invoiceNumber: formatAdmissionInvoiceNumber("abc12345", "2027-01-01"),
      studentName: "Amina K",
      phoneNumber: "9876543210",
      packageName: "Web Development",
      ...admFeeCalc,
      paymentDate: "2027-01-01",
      paymentMode: "UPI",
    })
    assert.ok(invHtml.includes("WTN-20270101-ABC123"))
    assert.ok(invHtml.includes("Amina K"))
    assert.ok(invHtml.includes("25,000"))
    assert.ok(invHtml.includes("3,000"))
    assert.ok(invHtml.includes("15,000"))
    assert.ok(invHtml.includes("7,000"))

    // Grab Next 10 Leads grouped by Lead Source + optional Course filter + Grab Access protection
    const protectedNote = buildNotesWithGrabAccessMeta("VIP batch", ["u_rahmath"])
    assert.equal(parseGrabAccessMeta(protectedNote).cleanNotes, "VIP batch")
    assert.deepEqual(parseGrabAccessMeta(protectedNote).allowedCounsellorIds, ["u_rahmath"])
    assert.equal(isLeadGrabLockedForUser({ notes: protectedNote }, "u_rahmath"), false)
    assert.equal(isLeadGrabLockedForUser({ notes: protectedNote }, "u_archana"), true)
    assert.equal(isLeadGrabLockedForUser({ notes: "Normal lead" }, "u_archana"), false)

    const availSample = [
      { leadId: "a1", sourceName: "Instagram", courseInterested: "Web Coding", notes: "" },
      { leadId: "a2", sourceName: "Instagram", courseInterested: "Robotics", notes: protectedNote },
      { leadId: "a3", sourceName: "YouTube", courseInterested: "Web Coding", notes: protectedNote },
      { leadId: "a4", sourceName: "", courseInterested: "", notes: "" },
    ]
    const bucketsForArchana = summarizeAvailableLeadsBySource(availSample, "all", "u_archana")
    assert.deepEqual(
      bucketsForArchana.map((b) => ({
        source: b.sourceName,
        avail: b.availableCount,
        locked: b.lockedCount,
      })),
      [
        { source: "Instagram", avail: 1, locked: 1 },
        { source: "Direct", avail: 1, locked: 0 },
        { source: "YouTube", avail: 0, locked: 1 },
      ],
    )
    const bucketsForRahmath = summarizeAvailableLeadsBySource(availSample, "all", "u_rahmath")
    assert.deepEqual(
      bucketsForRahmath.map((b) => ({
        source: b.sourceName,
        avail: b.availableCount,
        locked: b.lockedCount,
      })),
      [
        { source: "Instagram", avail: 2, locked: 0 },
        { source: "Direct", avail: 1, locked: 0 },
        { source: "YouTube", avail: 1, locked: 0 },
      ],
    )
    const webCodingBuckets = summarizeAvailableLeadsBySource(availSample, "Web Coding", "u_rahmath")
    assert.deepEqual(
      webCodingBuckets.map((b) => ({ source: b.sourceName, count: b.availableCount })),
      [
        { source: "Instagram", count: 1 },
        { source: "YouTube", count: 1 },
      ],
    )

    // Today Calls strict calculation: excludes Stuck leads, ignores stale follow-up rows when lead date moved forward, includes New Enquiry & active Overdue/Today follow-ups
    const todaySets = computeCounsellorTodayCallSets({
      todayIso: "2026-12-26",
      leads: [
        { id: "t1", stageName: "Follow-up", status: "Open", nextFollowupDate: "2026-12-24" }, // Overdue active follow-up
        { id: "t2", stageName: "Follow-up", status: "Open", nextFollowupDate: "2026-12-26" }, // Due today
        { id: "t3", stageName: "Follow-up", status: "Open", nextFollowupDate: "2026-12-29" }, // Future date even if stale followup exists
        { id: "t4", stageName: "Call Not Attending", status: "Open", latestCallOutcome: "Call Not Attending", nextFollowupDate: "2026-12-22" }, // Stuck (excluded from Today Calls & Overdue)
        { id: "t5", stageName: "New Enquiry", status: "Open", latestCallOutcome: "Busy", nextFollowupDate: "2026-12-20" }, // Raw New Enquiry but Busy outcome -> Stuck (excluded)
        { id: "t6", stageName: "New Enquiry", status: "Open", latestCallOutcome: "" }, // True untouched New Enquiry (included)
      ],
      followups: [
        { leadId: "t3", status: "Scheduled", scheduledDate: "2026-12-23" }, // Stale scheduled row overridden by lead.nextFollowupDate 2026-12-29
      ],
    })
    assert.equal([...todaySets.overdueLeadIdSet].join(","), "t1")
    assert.equal([...todaySets.dueTodayLeadIdSet].join(","), "t2")
    assert.equal([...todaySets.toCallTodayIds].sort().join(","), "t1,t2,t6")

    // Card display order: New Enquiry -> Demo -> Interest -> Follow-up -> Others
    const cardSample = [
      { id: "c-stuck", stageName: "Busy", status: "Open" },
      { id: "c-fup", stageName: "Follow-up", status: "Open" },
      { id: "c-int", stageName: "Interest", status: "Open" },
      { id: "c-demo", stageName: "Demo Booked", status: "Open" },
      { id: "c-new", stageName: "New Enquiry", status: "Open" },
    ]
    assert.equal(
      [...cardSample]
        .sort((a, b) => getLeadCardStageSortOrder(a) - getLeadCardStageSortOrder(b))
        .map((x) => x.id)
        .join(","),
      "c-new,c-demo,c-int,c-fup,c-stuck",
    )

    // Processing stage -> hide Not Interested / allow Lost; plus post-processing Lost vs Admission tracker
    const preProcLead = { id: "pp0", stageName: "New Enquiry", status: "Open", enteredProcessing: false }
    const activeProcLead = { id: "pp1", stageName: "Follow-up", status: "Open", enteredProcessing: true }
    const lostAfterProcLead = { id: "pp2", stageName: "Lost", status: "Lost", enteredProcessing: true }
    const admissionAfterProcLead = { id: "pp3", stageName: "Admission", status: "Converted", enteredProcessing: true }
    const directNotInterestedLead = { id: "pp4", stageName: "Not Interested", status: "Lost", enteredProcessing: false }
    const movedBackAfterProcLead = { id: "pp5", stageName: "Busy", status: "Open", enteredProcessing: true }

    assert.equal(hasLeadEnteredProcessingStage(preProcLead), false)
    assert.equal(shouldHideNotInterestedOption(preProcLead), false)
    assert.equal(isLeadEligibleForLostStage(preProcLead), false)

    assert.equal(hasLeadEnteredProcessingStage(activeProcLead), true)
    assert.equal(shouldHideNotInterestedOption(activeProcLead), true)
    assert.equal(isLeadEligibleForLostStage(activeProcLead), true)

    assert.equal(shouldHideNotInterestedOption(movedBackAfterProcLead), true)
    assert.equal(isLeadEligibleForLostStage(movedBackAfterProcLead), true)

    assert.equal(shouldHideNotInterestedOption(directNotInterestedLead), false)
    assert.equal(isLeadEligibleForLostStage(directNotInterestedLead), false)

    const postProcSummary = computePostProcessingOutcomes({
      leads: [
        preProcLead,
        activeProcLead,
        lostAfterProcLead,
        admissionAfterProcLead,
        directNotInterestedLead,
        movedBackAfterProcLead,
      ],
    })
    assert.equal(postProcSummary.totalEnteredProcessing, 4)
    assert.equal(postProcSummary.stillInProcessing, 1)
    assert.equal(postProcSummary.convertedToLost, 1)
    assert.equal(postProcSummary.convertedToAdmission, 1)
    assert.equal(postProcSummary.otherPostProcessing, 1)
    assert.equal(postProcSummary.lostRate, 25)
    assert.equal(postProcSummary.admissionRate, 25)
    assert.equal(postProcSummary.lostLeads.map((l) => l.id).join(","), "pp2")
    assert.equal(postProcSummary.admissionLeads.map((l) => l.id).join(","), "pp3")

    // Unified Students Directory + Bulk Admission Validation + New Lead Upload Already-Admission Dedup
    const sampleStudentsLeads = [
      {
        id: "st_won_1",
        studentId: "stu_won_1",
        leadName: "Fathima S",
        parentName: "Siddique",
        primaryPhone: "9876543210",
        normalizedPhone: "9876543210",
        studentName: "Fathima S",
        gradeClass: "12th",
        courseInterested: "Plus Two Tuition",
        assignedToName: "Rahmath",
        stageName: "Admission",
        status: "Converted",
        latestCallOutcome: "",
        notes: "",
        createdAt: "2027-01-01T09:00:00Z",
        updatedAt: "2027-01-01T10:00:00Z",
      },
      {
        id: "st_already_1",
        studentId: null,
        leadName: "Nihal K",
        parentName: "Karim",
        primaryPhone: "9123456789",
        normalizedPhone: "9123456789",
        studentName: "Nihal K",
        gradeClass: "10th",
        courseInterested: "SSLC",
        assignedToName: "Archana",
        stageName: "Already Admission Done",
        status: "Converted",
        latestCallOutcome: "Already Admission Done",
        notes: "Joined last semester",
        createdAt: "2027-01-01T09:00:00Z",
        updatedAt: "2027-01-01T10:00:00Z",
      },
    ]
    const sampleAdmissions = [
      {
        id: "adm_rec_1",
        leadId: "st_won_1",
        counsellorId: "u1",
        counsellorName: "Rahmath",
        studentName: "Fathima S",
        parentName: "Siddique",
        packageName: "Plus Two Tuition",
        packageAmount: 20000,
        paidAmount: 15000,
        balanceAmount: 5000,
        paymentDate: "2027-01-01",
        paymentMode: "UPI",
        transactionReference: "TXN99",
        admissionNotes: "[INV-META phone=9876543210 gross=22000 discount=2000]",
        confirmedAt: "2027-01-01T10:00:00Z",
      },
    ]
    const sampleCurrentStudents = [
      {
        id: "cur_1",
        companyId: "c1",
        contactId: "con_1",
        studentName: "Diya M",
        parentName: "Manoj",
        phone: "9988776655",
        normalizedPhone: "9988776655",
        gradeClass: "8th · Foundation",
        status: "Admitted",
        createdAt: "2027-01-01T08:00:00Z",
        updatedAt: "2027-01-01T08:00:00Z",
      },
    ]
    const unifiedStudents = buildUnifiedStudentDirectory({
      leads: sampleStudentsLeads,
      admissionRecords: sampleAdmissions,
      currentStudents: sampleCurrentStudents,
    })
    assert.deepEqual(
      unifiedStudents.map((s) => `${s.kind}:${s.normalizedPhone}`).sort(),
      [
        "already_admission:9123456789",
        "current_student:9988776655",
        "new_admission:9876543210",
      ],
    )
    assert.equal(unifiedStudents.find((s) => s.normalizedPhone === "9876543210")?.discountAmount, 2000)

    const admRefs = collectAdmissionPhoneReferences({
      leads: sampleStudentsLeads,
      admissionRecords: sampleAdmissions,
      currentStudents: sampleCurrentStudents,
    })
    const newLeadUploadCheck = evaluateImportRows({
      rows: [
        { "Phone Number": "+91 99887 76655", "Student Name": "Diya Repeat" }, // Current Student -> duplicate/skip
        { "Phone Number": "9123456789", "Student Name": "Nihal Repeat" }, // Already Admission Done -> duplicate/skip
        { "Phone Number": "9447001122", "Student Name": "Fresh Lead" }, // Brand new lead
      ],
      mapping: { "Phone Number": "primaryPhone", "Student Name": "studentName" },
      existingLeads: [],
      existingAdmissionPhones: admRefs,
    })
    assert.equal(newLeadUploadCheck[0].bucket, "duplicate")
    assert.equal(newLeadUploadCheck[0].duplicateResolution, "skip")
    assert.equal(newLeadUploadCheck[0].existingDuplicateMatches[0]?.matchSource, "current_student")
    assert.equal(newLeadUploadCheck[1].bucket, "duplicate")
    assert.equal(newLeadUploadCheck[1].duplicateResolution, "skip")
    assert.equal(newLeadUploadCheck[1].existingDuplicateMatches[0]?.matchSource, "already_admission")
    assert.equal(newLeadUploadCheck[2].bucket, "new")

    const bulkAdmEval = evaluateAdmissionImportRows({
      rows: [
        { "Phone Number": "9988776655", "Student Name": "Diya M" }, // Already in Current Students -> duplicate
        { "Phone Number": "9001122334", "Student Name": "Rohan R", "Course / Batch": "10th Batch" }, // Valid new
        { "Phone Number": "9001122334", "Student Name": "Rohan R Dup" }, // In-file duplicate
        { "Phone Number": "12345", "Student Name": "Bad Phone" }, // Invalid
      ],
      existingAdmissionPhones: admRefs,
    })
    assert.equal(bulkAdmEval[0].bucket, "duplicate")
    assert.equal(bulkAdmEval[1].bucket, "new")
    assert.equal(bulkAdmEval[2].bucket, "duplicate")
    assert.equal(bulkAdmEval[3].bucket, "invalid")
    assert.ok(buildAdmissionImportTemplateCsv({ includeSampleRow: true }).includes("Course / Batch"))
    assert.ok(buildAdmissionImportTemplateXlsx({ includeSampleRow: false }).byteLength > 100)

    // CEO Data Sources & Custom Per-Source Telecaller Access Locking
    const srcA = {
      id: "src-a",
      companyId: "c1",
      name: "Source A",
      isActive: true,
      isLocked: true,
      allowedUserIds: ["t1", "t2"],
      createdAt: "2027-01-01T00:00:00Z",
    }
    const srcB = {
      id: "src-b",
      companyId: "c1",
      name: "Source B",
      isActive: true,
      isLocked: true,
      allowedUserIds: ["t2", "t3"],
      createdAt: "2027-01-01T00:00:00Z",
    }
    const srcOpen = {
      id: "src-open",
      companyId: "c1",
      name: "Open Source",
      isActive: true,
      isLocked: false,
      allowedUserIds: [],
      createdAt: "2027-01-01T00:00:00Z",
    }
    assert.equal(isDataSourceAccessibleToUser(srcA, "t1", "academic_counsellor"), true)
    assert.equal(isDataSourceAccessibleToUser(srcA, "t2", "academic_counsellor"), true)
    assert.equal(isDataSourceAccessibleToUser(srcA, "t3", "academic_counsellor"), false)
    assert.equal(isDataSourceAccessibleToUser(srcB, "t1", "academic_counsellor"), false)
    assert.equal(isDataSourceAccessibleToUser(srcB, "t2", "academic_counsellor"), true)
    assert.equal(isDataSourceAccessibleToUser(srcB, "t3", "academic_counsellor"), true)
    assert.equal(isDataSourceAccessibleToUser(srcOpen, "t3", "academic_counsellor"), true)
    assert.equal(isDataSourceAccessibleToUser(srcA, "u_ceo", "ceo"), true)

    const dsSummary = summarizeDataSourcesForCeo({
      sources: [srcA, srcB, srcOpen],
      leads: [
        { sourceId: "src-a", assignedTo: null, notes: "" },
        { sourceId: "src-a", assignedTo: "t1", notes: "[GRAB-ALLOW:t1]" },
        { sourceId: "src-b", assignedTo: null, notes: "" },
      ],
    })
    assert.equal(dsSummary.find((r) => r.source.id === "src-a")?.totalLeads, 2)
    assert.equal(dsSummary.find((r) => r.source.id === "src-a")?.assignedLeads, 1)
    assert.equal(dsSummary.find((r) => r.source.id === "src-a")?.unassignedLeads, 1)
    assert.equal(dsSummary.find((r) => r.source.id === "src-a")?.batchProtectedCount, 1)
    assert.equal(dsSummary.find((r) => r.source.id === "src-open")?.totalLeads, 0)
  })

  console.log(`\nALL ${passed} WAYTONE ERP SMOKE TESTS PASSED.`)
} finally {
  await vite.close()
}
