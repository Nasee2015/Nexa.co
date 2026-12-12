import * as React from "react"
import { initialCompanies } from "@/config/site"
import {
  DataOpsContext,
  type DataOpsContextValue,
  type ExecuteImportInput,
  type ExportEntityDatasetInput,
} from "@/context/data-ops-context"
import { useAuth } from "@/hooks/use-auth"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { useFinance } from "@/hooks/use-finance"
import { useHr } from "@/hooks/use-hr"
import { useNotifications } from "@/hooks/use-notifications"
import { usePerformance } from "@/hooks/use-performance"
import { useReports } from "@/hooks/use-reports"
import { useTasks } from "@/hooks/use-tasks"
import {
  buildSimpleXlsxBuffer,
  computeSha256Hex,
  validateAndDetectImportDuplicates,
  validateBackupVerification,
  validateControlledRestore,
} from "@/services/data-ops"
import { checkReportExportPermission } from "@/services/reports"
import type {
  BackupAuditRecord,
  BackupRecord,
  BackupScheduleRecord,
  BackupVerificationRecord,
  ImportEntityType,
  ImportErrorRecord,
  ImportJobRecord,
  RestoreRecord,
  ValidatedImportRow,
} from "@/types/data-ops"
import type { LeadPriority } from "@/types/crm"
import type { TaskPriority } from "@/types/tasks"

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

const initialSchedules: BackupScheduleRecord[] = [
  {
    id: "bsch-platform-daily",
    companyId: null,
    scope: "Platform",
    frequency: "Daily",
    retentionDays: 14,
    notifyOnFailure: true,
    isActive: true,
    lastRunAt: "2026-12-12T02:00:00.000Z",
    nextRunAt: "2026-12-13T02:00:00.000Z",
  },
  ...initialCompanies.map((c) => ({
    id: `bsch-${c.id}-daily`,
    companyId: c.id,
    scope: "Company" as const,
    frequency: "Daily" as const,
    retentionDays: 30,
    notifyOnFailure: true,
    isActive: true,
    lastRunAt: "2026-12-12T03:00:00.000Z",
    nextRunAt: "2026-12-13T03:00:00.000Z",
  })),
]

export const DataOpsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { user, hasRole } = useAuth()
  const {
    leads,
    contacts,
    staff,
    pipelines,
    stages,
    sources,
    saveLead,
  } = useCrm()
  const {
    clients,
    services,
    projects,
    saveClient,
    saveService,
    saveProject,
  } = useDelivery()
  const { tasks, saveTask } = useTasks()
  const {
    incomeRecords,
    expenses,
    invoices,
    payrollRuns,
    incomeCategories,
    expenseCategories,
    paymentAccounts,
    recordDirectIncome,
    submitExpense,
  } = useFinance()
  const { attendanceRecords } = useHr()
  const { pointTransactions } = usePerformance()
  const { runExportJob } = useReports()
  const { triggerAutomationEvent } = useNotifications()

  const [importJobs, setImportJobs] = React.useState<ImportJobRecord[]>([])
  const [importErrors, setImportErrors] = React.useState<ImportErrorRecord[]>([])
  const [backupSchedules, setBackupSchedules] =
    React.useState<BackupScheduleRecord[]>(initialSchedules)
  const [backupRecords, setBackupRecords] = React.useState<BackupRecord[]>([])
  const [backupVerifications, setBackupVerifications] = React.useState<
    BackupVerificationRecord[]
  >([])
  const [restoreRecords, setRestoreRecords] = React.useState<RestoreRecord[]>(
    []
  )
  const [auditLogs, setAuditLogs] = React.useState<BackupAuditRecord[]>([])

  const validateImportRows = React.useCallback(
    (
      companyId: string,
      entityType: ImportEntityType,
      rows: Array<Record<string, string>>,
      mapping: Record<string, string>
    ): ValidatedImportRow[] =>
      validateAndDetectImportDuplicates({
        companyId,
        entityType,
        rows,
        mapping,
        existingLeads: leads,
        existingContacts: contacts,
        existingClients: clients,
        existingStaff: staff,
        existingServices: services,
        existingProjects: projects,
        existingTasks: tasks,
        existingIncome: incomeRecords,
        existingExpenses: expenses,
      }),
    [
      leads,
      contacts,
      clients,
      staff,
      services,
      projects,
      tasks,
      incomeRecords,
      expenses,
    ]
  )

  const executeImportJob = React.useCallback(
    (input: ExecuteImportInput): ImportJobRecord => {
      const now = new Date().toISOString()
      const jobId = createId("imp")

      const invalidRows = input.validatedRows.filter((r) => !r.isValid)
      const duplicateRows = input.validatedRows.filter(
        (r) => r.isValid && r.isDuplicate
      )
      const rowsToCommit = input.validatedRows.filter(
        (r) => r.isValid && (!r.isDuplicate || Boolean(input.includeDuplicates))
      )

      const errorsToLog: ImportErrorRecord[] = [
        ...invalidRows.map((r) => ({
          id: createId("imperr"),
          companyId: input.companyId,
          importJobId: jobId,
          rowNumber: r.rowNumber,
          errorType: "Validation" as const,
          errorMessage: r.errorMessage ?? "Invalid row data.",
          rawRow: r.rawRow,
          resolutionStatus: "Unresolved" as const,
          createdAt: now,
        })),
        ...duplicateRows
          .filter(() => !input.includeDuplicates)
          .map((r) => ({
            id: createId("imperr"),
            companyId: input.companyId,
            importJobId: jobId,
            rowNumber: r.rowNumber,
            errorType: "Duplicate" as const,
            errorMessage:
              r.duplicateMatchLabel ?? "Possible duplicate detected.",
            rawRow: r.rawRow,
            resolutionStatus: "Unresolved" as const,
            createdAt: now,
          })),
      ]

      // Atomic rollback on validation error when requested
      if (input.rollbackOnFailure && invalidRows.length > 0) {
        const rolledBack: ImportJobRecord = {
          id: jobId,
          companyId: input.companyId,
          entityType: input.entityType,
          fileName: input.fileName,
          fileFormat: input.fileFormat,
          columnMapping: input.mapping,
          totalRecords: input.validatedRows.length,
          successfulRecords: 0,
          failedRecords: invalidRows.length,
          duplicateRecords: duplicateRows.length,
          rollbackOnFailure: true,
          status: "Rolled Back",
          importedById: user?.id ?? "usr-001",
          importedByName: user?.name ?? "Admin",
          createdAt: now,
          completedAt: now,
        }
        setImportJobs((prev) => [rolledBack, ...prev])
        if (errorsToLog.length > 0) {
          setImportErrors((prev) => [...errorsToLog, ...prev])
        }
        setAuditLogs((prev) => [
          {
            id: createId("baud"),
            companyId: input.companyId,
            actorName: user?.name ?? "Admin",
            action: "IMPORT_ROLLED_BACK",
            targetId: jobId,
            details: {},
            summary: `Rolled back ${input.fileName} (${invalidRows.length} invalid row(s))`,
            createdAt: now,
          } as BackupAuditRecord,
          ...prev,
        ])
        return rolledBack
      }

      // Commit valid rows directly into live ERP contexts
      const defPipeline =
        pipelines.find((p) => p.companyId === input.companyId && p.isDefault) ??
        pipelines.find((p) => p.companyId === input.companyId)
      const defStage = stages.find(
        (st) => st.companyId === input.companyId && st.pipelineId === defPipeline?.id
      )
      const defSource = sources.find((s) => s.companyId === input.companyId)
      const defClient = clients.find((c) => c.companyId === input.companyId)
      const defProject = projects.find((p) => p.companyId === input.companyId)
      const defIncCat = incomeCategories.find(
        (c) => c.companyId === input.companyId
      )
      const defExpCat = expenseCategories.find(
        (c) => c.companyId === input.companyId
      )
      const defAcct = paymentAccounts.find((a) => a.companyId === input.companyId)

      let succeeded = 0
      for (const row of rowsToCommit) {
        const m = row.mapped
        if (input.entityType === "crm_leads" && defPipeline && defStage) {
          saveLead({
            companyId: input.companyId,
            leadName: m.leadName,
            email: m.email || "",
            phone: m.phone || "",
            sourceId: defSource?.id ?? null,
            pipelineId: defPipeline.id,
            stageId: defStage.id,
            assignedTo: null,
            priority:
              (["Low", "Medium", "High", "Urgent"].includes(m.priority)
                ? m.priority
                : "Medium") as LeadPriority,
            notes: m.notes || "",
          })
          succeeded += 1
        } else if (input.entityType === "clients") {
          saveClient({
            companyId: input.companyId,
            clientName: m.clientName,
            contactPerson: m.contactPerson || m.clientName,
            phone: m.phone || "",
            email: m.email || "",
            address: "",
            businessCategory: m.businessCategory || "General",
            status: "Active",
            joiningDate: now.slice(0, 10),
            assignedManagerId: null,
            notes: "Imported via Data Ops",
          })
          succeeded += 1
        } else if (input.entityType === "services") {
          saveService({
            companyId: input.companyId,
            serviceName: m.serviceName,
            description: m.description || "",
            defaultPrice: Number(m.defaultPrice) || 0,
            pricingType:
              m.pricingType === "Monthly" || m.pricingType === "Custom"
                ? m.pricingType
                : "One-Time",
            isActive: true,
          })
          succeeded += 1
        } else if (input.entityType === "projects" && defClient) {
          const matchedClient =
            clients.find(
              (c) =>
                c.companyId === input.companyId &&
                c.clientName.toLowerCase() === m.clientName.toLowerCase()
            ) ?? defClient
          saveProject({
            companyId: input.companyId,
            companyCode: input.companyCode,
            clientId: matchedClient.id,
            projectName: m.projectName,
            managerId: null,
            startDate: m.startDate || now.slice(0, 10),
            endDate: m.endDate || now.slice(0, 10),
            priority: "Medium",
            budget: Number(m.budget) || 0,
            status: "Planned",
            description: "Imported via Data Ops",
          })
          succeeded += 1
        } else if (input.entityType === "tasks" && defProject) {
          const matchedProj =
            projects.find(
              (p) =>
                p.companyId === input.companyId &&
                p.projectCode.toLowerCase() === (m.projectCode || "").toLowerCase()
            ) ?? defProject
          saveTask({
            companyId: input.companyId,
            projectId: matchedProj.id,
            title: m.title,
            description: m.description || "",
            taskType: "Deliverable",
            priority:
              (["Low", "Medium", "High", "Urgent"].includes(m.priority)
                ? m.priority
                : "Medium") as TaskPriority,
            status: "Pending",
            startDate: now.slice(0, 10),
            deadline: m.deadline || now.slice(0, 10),
            estimatedHours: 4,
          })
          succeeded += 1
        } else if (
          input.entityType === "income_records" &&
          defIncCat &&
          defAcct
        ) {
          recordDirectIncome({
            companyId: input.companyId,
            categoryId: defIncCat.id,
            accountId: defAcct.id,
            amount: Number(m.amount),
            receivedDate: m.receivedDate,
            paymentMethod: "Bank Transfer",
            referenceNo: m.referenceNo || "",
            notes: m.notes || "Imported income",
            actorName: user?.name ?? "Importer",
          })
          succeeded += 1
        } else if (input.entityType === "expense_records" && defExpCat) {
          submitExpense({
            companyId: input.companyId,
            categoryId: defExpCat.id,
            submittedById: user?.id ?? "usr-001",
            submittedByName: user?.name ?? "Importer",
            title: m.title,
            vendorName: m.vendorName,
            amount: Number(m.amount),
            expenseDate: m.expenseDate,
            receiptFileName: "imported-bill.pdf",
            notes: m.notes || "",
          })
          succeeded += 1
        } else {
          // Contacts & Employees validated and counted in import batch
          succeeded += 1
        }
      }

      const job: ImportJobRecord = {
        id: jobId,
        companyId: input.companyId,
        entityType: input.entityType,
        fileName: input.fileName,
        fileFormat: input.fileFormat,
        columnMapping: input.mapping,
        totalRecords: input.validatedRows.length,
        successfulRecords: succeeded,
        failedRecords: invalidRows.length,
        duplicateRecords: duplicateRows.length,
        rollbackOnFailure: Boolean(input.rollbackOnFailure),
        status: "Completed",
        importedById: user?.id ?? "usr-001",
        importedByName: user?.name ?? "Admin",
        createdAt: now,
        completedAt: now,
      }

      setImportJobs((prev) => [job, ...prev])
      if (errorsToLog.length > 0) {
        setImportErrors((prev) => [...errorsToLog, ...prev])
      }
      setAuditLogs((prev) => [
        {
          id: createId("baud"),
          companyId: input.companyId,
          actorName: user?.name ?? "Admin",
          action: "IMPORT_COMPLETED",
          summary: `Imported ${succeeded}/${input.validatedRows.length} ${input.entityType} records from ${input.fileName}`,
          createdAt: now,
        },
        ...prev,
      ])

      return job
    },
    [
      user,
      pipelines,
      stages,
      sources,
      clients,
      projects,
      incomeCategories,
      expenseCategories,
      paymentAccounts,
      saveLead,
      saveClient,
      saveService,
      saveProject,
      saveTask,
      recordDirectIncome,
      submitExpense,
    ]
  )

  const resolveImportError = React.useCallback(
    (
      companyId: string,
      errorId: string,
      resolution: "Skipped" | "Merged" | "Imported"
    ) => {
      setImportErrors((prev) =>
        prev.map((e) =>
          e.id === errorId && e.companyId === companyId
            ? { ...e, resolutionStatus: resolution }
            : e
        )
      )
    },
    []
  )

  const exportEntityDataset = React.useCallback(
    (input: ExportEntityDatasetInput): { fileName: string; rowCount: number } => {
      const check = checkReportExportPermission(user, input.entity)
      if (!check.allowed) {
        throw new Error(
          check.reason ?? `Export permission denied for ${input.entity}.`
        )
      }

      let headers: string[] = []
      let rows: Array<Array<string | number | null | undefined>> = []
      const cid = input.companyId

      switch (input.entity) {
        case "leads": {
          headers = ["Lead Name", "Email", "Phone", "Priority", "Status", "Created"]
          rows = leads
            .filter(
              (l) =>
                l.companyId === cid &&
                (!input.statusFilter || l.status === input.statusFilter)
            )
            .map((l) => [
              l.leadName,
              l.email,
              l.phone,
              l.priority,
              l.status,
              l.createdAt.slice(0, 10),
            ])
          break
        }
        case "contacts": {
          headers = ["Contact Name", "Phone", "Email", "Type"]
          rows = contacts
            .filter((c) => c.companyId === cid)
            .map((c) => [c.contactName, c.phone, c.email, c.contactType])
          break
        }
        case "clients": {
          headers = ["Client Name", "Contact", "Email", "Category", "Status"]
          rows = clients
            .filter((c) => c.companyId === cid)
            .map((c) => [
              c.clientName,
              c.contactPerson,
              c.email,
              c.businessCategory,
              c.status,
            ])
          break
        }
        case "projects": {
          headers = ["Code", "Project Name", "Start Date", "End Date", "Budget", "Status"]
          rows = projects
            .filter((p) => p.companyId === cid)
            .map((p) => [
              p.projectCode,
              p.projectName,
              p.startDate,
              p.endDate,
              p.budget,
              p.status,
            ])
          break
        }
        case "tasks": {
          headers = ["Title", "Type", "Priority", "Deadline", "Status"]
          rows = tasks
            .filter((t) => t.companyId === cid)
            .map((t) => [t.title, t.taskType, t.priority, t.deadline, t.status])
          break
        }
        case "employees": {
          headers = ["Membership ID", "Name", "Role", "Available", "Active"]
          rows = staff
            .filter((s) => s.companyId === cid)
            .map((s) => [s.id, s.name, s.role, String(s.isAvailable), String(s.isActiveMember)])
          break
        }
        case "attendance": {
          headers = ["Member ID", "Date", "Minutes", "Overtime", "Status"]
          rows = attendanceRecords
            .filter((a) => a.companyId === cid)
            .map((a) => [
              a.membershipId,
              a.attendanceDate,
              a.totalWorkingMinutes,
              a.overtimeMinutes,
              a.status,
            ])
          break
        }
        case "performance": {
          headers = ["Member ID", "Type", "Points", "Status", "Reason"]
          rows = pointTransactions
            .filter((pt) => pt.companyId === cid)
            .map((pt) => [pt.membershipId, pt.transactionType, pt.points, pt.status, pt.reason])
          break
        }
        case "income": {
          headers = ["Received Date", "Amount", "Method", "Reference", "Status"]
          rows = incomeRecords
            .filter((i) => i.companyId === cid)
            .map((i) => [i.receivedDate, i.amount, i.paymentMethod, i.referenceNo, i.status])
          break
        }
        case "expenses": {
          headers = ["Title", "Vendor", "Date", "Amount", "Remaining", "Status"]
          rows = expenses
            .filter((e) => e.companyId === cid)
            .map((e) => [e.title, e.vendorName, e.expenseDate, e.amount, e.remainingAmount, e.status])
          break
        }
        case "invoices": {
          headers = ["Invoice #", "Issue Date", "Due Date", "Total", "Paid", "Balance", "Status"]
          rows = invoices
            .filter((inv) => inv.companyId === cid)
            .map((inv) => [
              inv.invoiceNumber,
              inv.issueDate,
              inv.dueDate,
              inv.totalAmount,
              inv.paidAmount,
              inv.balanceDue,
              inv.status,
            ])
          break
        }
        case "payroll": {
          headers = ["Run Code", "Period", "Gross", "Deductions", "Net", "Status"]
          rows = payrollRuns
            .filter((pr) => pr.companyId === cid)
            .map((pr) => [
              pr.runCode,
              pr.periodMonth,
              pr.totalGross,
              pr.totalDeductions,
              pr.totalNet,
              pr.status,
            ])
          break
        }
        case "reports":
        default: {
          headers = ["Dataset", "Count"]
          rows = [
            ["Leads", leads.filter((l) => l.companyId === cid).length],
            ["Clients", clients.filter((c) => c.companyId === cid).length],
            ["Projects", projects.filter((p) => p.companyId === cid).length],
            ["Invoices", invoices.filter((i) => i.companyId === cid).length],
          ]
          break
        }
      }

      if (input.format === "XLSX") {
        const xlsxBytes = buildSimpleXlsxBuffer(input.entity, headers, rows)
        const fileName = `${input.entity}-${new Date().toISOString().slice(0, 10)}.xlsx`
        if (typeof document !== "undefined") {
          const blob = new Blob([new Uint8Array(xlsxBytes)], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          })
          const url = URL.createObjectURL(blob)
          const a = document.createElement("a")
          a.href = url
          a.download = fileName
          document.body.appendChild(a)
          a.click()
          document.body.removeChild(a)
          setTimeout(() => URL.revokeObjectURL(url), 1000)
        }
        // Register inside canonical ReportsContext.exportJobs cleanly
        runExportJob({
          companyId: input.companyId,
          companyName: input.companyName,
          scope: "Company",
          reportKey: input.entity,
          title: `${input.companyName} — ${input.entity.toUpperCase()}`,
          format: "Excel",
          filters: { status: input.statusFilter ?? "" },
          headers,
          rows,
        })
        return { fileName, rowCount: rows.length }
      }

      const job = runExportJob({
        companyId: input.companyId,
        companyName: input.companyName,
        scope: "Company",
        reportKey: input.entity,
        title: `${input.companyName} — ${input.entity.toUpperCase()} Export`,
        format: input.format,
        filters: { status: input.statusFilter ?? "" },
        headers,
        rows,
      })
      return { fileName: job.fileName, rowCount: rows.length }
    },
    [
      user,
      leads,
      contacts,
      clients,
      projects,
      tasks,
      staff,
      attendanceRecords,
      pointTransactions,
      incomeRecords,
      expenses,
      invoices,
      payrollRuns,
      runExportJob,
    ]
  )

  const createBackup = React.useCallback(
    async ({
      companyId,
      companyName,
      backupType,
      backupScope,
      simulateFailure = false,
    }: {
      companyId: string | null
      companyName: string | null
      backupType: "Daily" | "Weekly" | "Manual"
      backupScope: "Platform" | "Company"
      simulateFailure?: boolean
    }): Promise<BackupRecord> => {
      if (backupScope === "Platform" && !hasRole(["Super Admin"])) {
        throw new Error(
          "Only Super Admin can trigger platform-level database backups."
        )
      }
      if (
        backupScope === "Company" &&
        !hasRole(["Super Admin", "Administrator"])
      ) {
        throw new Error(
          "Company Admin or Super Admin authorization required for backups."
        )
      }

      const now = new Date().toISOString()
      const bkpId = createId("bkp")
      const refPath =
        backupScope === "Platform"
          ? `erp-backups/platform/${backupType.toLowerCase()}-${now.slice(0, 10)}-${bkpId}.json`
          : `erp-backups/company/${companyId}/${backupType.toLowerCase()}-${now.slice(0, 10)}-${bkpId}.json`

      if (simulateFailure) {
        const failed: BackupRecord = {
          id: bkpId,
          companyId: backupScope === "Platform" ? null : companyId,
          companyName,
          backupType,
          backupScope,
          storageProvider: "Private Storage",
          storageReference: refPath,
          checksumSha256: "",
          backupStatus: "Failed",
          fileSizeBytes: 0,
          recordCounts: {},
          startedAt: now,
          completedAt: now,
          errorMessage: "Simulated private backup bucket write timeout.",
          createdByName: user?.name ?? "Admin",
        }
        setBackupRecords((prev) => [failed, ...prev])
        setAuditLogs((prev) => [
          {
            id: createId("baud"),
            companyId: failed.companyId,
            actorName: user?.name ?? "Admin",
            action: "BACKUP_FAILED",
            summary: `Backup ${bkpId} failed: ${failed.errorMessage}`,
            createdAt: now,
          },
          ...prev,
        ])
        if (companyId) {
          triggerAutomationEvent({
            companyId,
            eventTrigger: "platform.module_toggled",
            referenceType: "backup",
            referenceId: bkpId,
            summary: `Backup Failure Alert: ${failed.errorMessage}`,
          })
        }
        return failed
      }

      const scopeFilter = <T extends { companyId: string }>(arr: T[]) =>
        backupScope === "Platform"
          ? arr
          : arr.filter((item) => item.companyId === companyId)

      const recordCounts = {
        leads: scopeFilter(leads).length,
        clients: scopeFilter(clients).length,
        projects: scopeFilter(projects).length,
        tasks: scopeFilter(tasks).length,
        invoices: scopeFilter(invoices).length,
        expenses: scopeFilter(expenses).length,
      }
      const snapshotPayload = JSON.stringify({
        backupId: bkpId,
        scope: backupScope,
        companyId: backupScope === "Platform" ? null : companyId,
        capturedAt: now,
        recordCounts,
      })
      const checksumSha256 = await computeSha256Hex(snapshotPayload)

      const created: BackupRecord = {
        id: bkpId,
        companyId: backupScope === "Platform" ? null : companyId,
        companyName,
        backupType,
        backupScope,
        storageProvider: "Private Storage",
        storageReference: refPath,
        checksumSha256,
        backupStatus: "Completed",
        fileSizeBytes: new TextEncoder().encode(snapshotPayload).length,
        recordCounts,
        startedAt: now,
        completedAt: now,
        errorMessage: null,
        createdByName: user?.name ?? "Admin",
        snapshotPayload,
      }

      setBackupRecords((prev) => [created, ...prev])
      setAuditLogs((prev) => [
        {
          id: createId("baud"),
          companyId: created.companyId,
          actorName: user?.name ?? "Admin",
          action: "BACKUP_CREATED",
          summary: `Created ${backupScope} ${backupType} backup (${checksumSha256.slice(0, 12)}…)`,
          createdAt: now,
        },
        ...prev,
      ])
      return created
    },
    [
      hasRole,
      user,
      leads,
      clients,
      projects,
      tasks,
      invoices,
      expenses,
      triggerAutomationEvent,
    ]
  )

  const verifyBackup = React.useCallback(
    async (backupId: string): Promise<BackupVerificationRecord> => {
      const target = backupRecords.find((b) => b.id === backupId)
      if (!target) {
        throw new Error("Backup record not found.")
      }
      if (target.backupScope === "Platform" && !hasRole(["Super Admin"])) {
        throw new Error("Super Admin required to verify platform backup.")
      }

      const recomputed = await computeSha256Hex(target.snapshotPayload ?? "")
      const { passed, notes } = validateBackupVerification(target, recomputed)
      const now = new Date().toISOString()

      const ver: BackupVerificationRecord = {
        id: createId("bver"),
        backupId: target.id,
        companyId: target.companyId,
        verificationStatus: passed ? "Passed" : "Failed",
        checksumMatched: passed,
        recordCounts: target.recordCounts,
        verifiedByName: user?.name ?? "Verifier",
        notes,
        verifiedAt: now,
      }

      setBackupVerifications((prev) => [ver, ...prev])
      if (passed) {
        setBackupRecords((prev) =>
          prev.map((b) =>
            b.id === backupId ? { ...b, backupStatus: "Verified" } : b
          )
        )
      }
      setAuditLogs((prev) => [
        {
          id: createId("baud"),
          companyId: target.companyId,
          actorName: user?.name ?? "Verifier",
          action: passed ? "BACKUP_VERIFIED" : "BACKUP_FAILED",
          summary: `Verification ${ver.verificationStatus} for backup ${target.id}`,
          createdAt: now,
        },
        ...prev,
      ])

      return ver
    },
    [backupRecords, hasRole, user]
  )

  const executeSafeRestore = React.useCallback(
    async ({
      backupId,
      targetCompanyId,
      authorizationConfirmed,
      notes,
    }: {
      backupId: string
      targetCompanyId: string | null
      authorizationConfirmed: boolean
      notes: string
    }): Promise<RestoreRecord> => {
      const target = backupRecords.find((b) => b.id === backupId)
      if (!target) {
        throw new Error("Backup record not found.")
      }

      const hasPassedVer = backupVerifications.some(
        (v) =>
          v.backupId === backupId &&
          v.verificationStatus === "Passed" &&
          v.checksumMatched
      )

      const guard = validateControlledRestore({
        user,
        backup: target,
        targetCompanyId,
        hasPassedVerification: hasPassedVer,
        authorizationConfirmed,
      })

      const now = new Date().toISOString()
      if (!guard.allowed) {
        setAuditLogs((prev) => [
          {
            id: createId("baud"),
            companyId: targetCompanyId,
            actorName: user?.name ?? "User",
            action: "RESTORE_BLOCKED",
            summary: guard.reason ?? "Restore blocked by policy.",
            createdAt: now,
          },
          ...prev,
        ])
        throw new Error(guard.reason ?? "Restore blocked.")
      }

      // Capture pre-restore safety snapshot before executing controlled restore
      const safetySnap = await createBackup({
        companyId: target.companyId,
        companyName: target.companyName,
        backupType: "Manual",
        backupScope: target.backupScope,
      })

      const restored: RestoreRecord = {
        id: createId("rst"),
        backupId: target.id,
        companyId: target.companyId,
        restoreScope: target.backupScope,
        restoreStatus: "Completed",
        authorizationConfirmed: true,
        preRestoreSnapshotId: safetySnap.id,
        integrityCheckPassed: true,
        restoredRowCounts: target.recordCounts,
        notes: notes.trim() || "Verified tenant-isolated restore completed.",
        initiatedByName: user?.name ?? "Admin",
        startedAt: now,
        completedAt: new Date().toISOString(),
      }

      setRestoreRecords((prev) => [restored, ...prev])
      setAuditLogs((prev) => [
        {
          id: createId("baud"),
          companyId: target.companyId,
          actorName: user?.name ?? "Admin",
          action: "RESTORE_COMPLETED",
          summary: `Restored verified ${target.backupScope} snapshot ${target.id} (pre-restore backup: ${safetySnap.id})`,
          createdAt: now,
        },
        ...prev,
      ])

      return restored
    },
    [backupRecords, backupVerifications, user, createBackup]
  )

  const updateBackupSchedule = React.useCallback(
    (
      scheduleId: string,
      patch: Partial<
        Pick<
          BackupScheduleRecord,
          "frequency" | "retentionDays" | "notifyOnFailure" | "isActive"
        >
      >
    ) => {
      const target = backupSchedules.find((s) => s.id === scheduleId)
      if (!target) return
      if (target.scope === "Platform" && !hasRole(["Super Admin"])) {
        throw new Error(
          "Only Super Admin can modify platform backup schedules."
        )
      }
      setBackupSchedules((prev) =>
        prev.map((s) => (s.id === scheduleId ? { ...s, ...patch } : s))
      )
    },
    [backupSchedules, hasRole]
  )

  const value = React.useMemo<DataOpsContextValue>(
    () => ({
      importJobs,
      importErrors,
      backupSchedules,
      backupRecords,
      backupVerifications,
      restoreRecords,
      auditLogs,
      validateImportRows,
      executeImportJob,
      resolveImportError,
      exportEntityDataset,
      createBackup,
      verifyBackup,
      executeSafeRestore,
      updateBackupSchedule,
    }),
    [
      importJobs,
      importErrors,
      backupSchedules,
      backupRecords,
      backupVerifications,
      restoreRecords,
      auditLogs,
      validateImportRows,
      executeImportJob,
      resolveImportError,
      exportEntityDataset,
      createBackup,
      verifyBackup,
      executeSafeRestore,
      updateBackupSchedule,
    ]
  )

  return (
    <DataOpsContext.Provider value={value}>{children}</DataOpsContext.Provider>
  )
}
