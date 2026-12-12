import type { Company } from "@/types"
import type {
  CrmStaffMember,
  LeadFollowupRecord,
  LeadRecord,
  LeadSourceRecord,
  PipelineRecord,
  PipelineStageRecord,
} from "@/types/crm"
import type {
  ClientRecord,
  ProjectRecord,
  ProjectServiceRecord,
  ServiceRecord,
} from "@/types/delivery"
import type {
  ExpenseRecord,
  FinanceCategoryRecord,
  FinancialTransactionRecord,
  InvoiceRecord,
  SalaryPaymentRecord,
} from "@/types/finance"
import type { AttendanceRecord, LeaveRequestRecord } from "@/types/hr"
import type { CompanyModuleState } from "@/types/modules"
import type {
  BonusRecord,
  CommissionRecord,
  PointTransactionRecord,
} from "@/types/performance"
import type {
  AnalyticsFilterState,
  CeoDashboardMetrics,
  CrmAnalyticsReport,
  DateRangePreset,
  EmployeePerformanceAnalyticsRow,
  FinancialAnalyticsReport,
  HrAnalyticsReport,
  ProjectServiceAnalyticsReport,
  SuperAdminPlatformOverview,
} from "@/types/reports"
import type {
  TaskApprovalRecord,
  TaskAssignmentRecord,
  TaskRecord,
  TaskRevisionRecord,
} from "@/types/tasks"

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

function pct(part: number, whole: number): number {
  if (whole <= 0) return 0
  return round2((part / whole) * 100)
}

export function formatDateInTimezone(
  dateInput: Date | string,
  timezone: string = "UTC"
): string {
  const dateObj =
    typeof dateInput === "string"
      ? new Date(dateInput.includes("T") ? dateInput : `${dateInput}T12:00:00Z`)
      : dateInput

  if (Number.isNaN(dateObj.getTime())) {
    return new Date().toISOString().slice(0, 10)
  }

  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(dateObj)
  } catch {
    return dateObj.toISOString().slice(0, 10)
  }
}

export function normalizeRecordDate(
  value: string | null | undefined,
  timezone: string
): string {
  if (!value) return ""
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value
  }
  return formatDateInTimezone(value, timezone)
}

function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays))
  return dt.toISOString().slice(0, 10)
}

export function resolveDateRangeBounds(
  preset: DateRangePreset,
  customStart: string,
  customEnd: string,
  timezone: string = "UTC",
  referenceNow: Date = new Date()
): { startDate: string; endDate: string } {
  const today = formatDateInTimezone(referenceNow, timezone)
  const [yearStr, monthStr] = today.split("-")
  const year = Number(yearStr)
  const month = Number(monthStr)

  switch (preset) {
    case "today":
      return { startDate: today, endDate: today }
    case "yesterday": {
      const yest = addDaysToIsoDate(today, -1)
      return { startDate: yest, endDate: yest }
    }
    case "this_week": {
      const [y, m, d] = today.split("-").map(Number)
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
      const diffToMonday = dow === 0 ? -6 : 1 - dow
      return {
        startDate: addDaysToIsoDate(today, diffToMonday),
        endDate: today,
      }
    }
    case "this_month":
      return {
        startDate: `${yearStr}-${monthStr}-01`,
        endDate: today,
      }
    case "last_month": {
      const prevMonthEnd = new Date(Date.UTC(year, month - 1, 0))
      const pmYear = prevMonthEnd.getUTCFullYear()
      const pmMonth = String(prevMonthEnd.getUTCMonth() + 1).padStart(2, "0")
      return {
        startDate: `${pmYear}-${pmMonth}-01`,
        endDate: prevMonthEnd.toISOString().slice(0, 10),
      }
    }
    case "this_quarter": {
      const qStartMonth = Math.floor((month - 1) / 3) * 3 + 1
      return {
        startDate: `${yearStr}-${String(qStartMonth).padStart(2, "0")}-01`,
        endDate: today,
      }
    }
    case "this_year":
      return {
        startDate: `${yearStr}-01-01`,
        endDate: today,
      }
    case "custom":
    default:
      return {
        startDate: customStart || `${yearStr}-${monthStr}-01`,
        endDate: customEnd || today,
      }
  }
}

export function isDateInRange(
  value: string | null | undefined,
  startDate: string,
  endDate: string,
  timezone: string
): boolean {
  const normalized = normalizeRecordDate(value, timezone)
  if (!normalized) return false
  if (startDate && normalized < startDate) return false
  if (endDate && normalized > endDate) return false
  return true
}

export function createDefaultFilterState(
  timezone: string = "UTC",
  preset: DateRangePreset = "this_year"
): AnalyticsFilterState {
  const { startDate, endDate } = resolveDateRangeBounds(
    preset,
    "",
    "",
    timezone
  )
  return {
    preset,
    startDate,
    endDate,
    timezone,
    employeeId: "",
    department: "",
    clientId: "",
    projectId: "",
    serviceId: "",
    leadSourceId: "",
    pipelineId: "",
    status: "",
  }
}

export function computeSuperAdminOverview(params: {
  companies: Company[]
  staff: CrmStaffMember[]
  companyModules: CompanyModuleState[]
  projects: ProjectRecord[]
  transactions: FinancialTransactionRecord[]
}): SuperAdminPlatformOverview {
  const { companies, staff, companyModules, projects, transactions } = params

  const companyRows = companies.map((c) => {
    const activeEmployees = staff.filter(
      (s) => s.companyId === c.id && s.isActiveMember
    ).length
    const activeProjects = projects.filter(
      (p) => p.companyId === c.id && p.status === "Active"
    ).length
    const enabledModuleKeys = companyModules
      .filter((m) => m.companyId === c.id && m.isEnabled)
      .map((m) => m.moduleKey)

    let cashIncome = 0
    let cashExpenses = 0
    for (const tx of transactions) {
      if (
        tx.companyId !== c.id ||
        tx.status === "Reversed" ||
        tx.transactionType === "Reversal"
      ) {
        continue
      }
      if (tx.direction === "Credit") cashIncome += tx.amount
      else cashExpenses += tx.amount
    }

    return {
      companyId: c.id,
      name: c.name,
      code: c.code,
      currency: c.currency,
      timezone: c.timezone ?? "UTC",
      status: c.status,
      activeEmployees,
      activeProjects,
      enabledModulesCount: enabledModuleKeys.length,
      enabledModuleKeys,
      cashIncome: round2(cashIncome),
      cashExpenses: round2(cashExpenses),
    }
  })

  const uniqueStaffIds = new Set(staff.map((s) => s.id))

  return {
    totalCompanies: companies.length,
    activeCompanies: companies.filter((c) => c.status === "active").length,
    totalUsers: uniqueStaffIds.size,
    activeEmployees: staff.filter((s) => s.isActiveMember).length,
    companies: companyRows,
    recentRegistrations: companies.map((c) => ({
      companyId: c.id,
      name: c.name,
      code: c.code,
      status: c.status,
      timezone: c.timezone ?? "UTC",
    })),
  }
}

export function computeCompanyCeoMetrics(params: {
  companyId: string
  filters: AnalyticsFilterState
  staff: CrmStaffMember[]
  leads: LeadRecord[]
  sources: LeadSourceRecord[]
  clients: ClientRecord[]
  projects: ProjectRecord[]
  tasks: TaskRecord[]
  taskAssignments: TaskAssignmentRecord[]
  taskApprovals: TaskApprovalRecord[]
  pointTransactions: PointTransactionRecord[]
  transactions: FinancialTransactionRecord[]
  invoices: InvoiceRecord[]
  expenses: ExpenseRecord[]
  leaveRequests: LeaveRequestRecord[]
}): CeoDashboardMetrics {
  const {
    companyId,
    filters,
    staff,
    leads,
    sources,
    clients,
    projects,
    tasks,
    taskAssignments,
    taskApprovals,
    pointTransactions,
    transactions,
    invoices,
    expenses,
    leaveRequests,
  } = params

  const tz = filters.timezone || "UTC"
  const today = formatDateInTimezone(new Date(), tz)

  // Cash ledger transactions filtered by company, range, optional client/project
  const activeTx = transactions.filter((tx) => {
    if (
      tx.companyId !== companyId ||
      tx.status === "Reversed" ||
      tx.transactionType === "Reversal"
    ) {
      return false
    }
    if (
      !isDateInRange(tx.transactionDate, filters.startDate, filters.endDate, tz)
    ) {
      return false
    }
    if (filters.clientId && tx.clientId !== filters.clientId) return false
    if (filters.projectId && tx.projectId !== filters.projectId) return false
    return true
  })

  const totalRevenue = round2(
    activeTx
      .filter((t) => t.direction === "Credit")
      .reduce((s, t) => s + t.amount, 0)
  )
  const totalExpenses = round2(
    activeTx
      .filter((t) => t.direction === "Debit")
      .reduce((s, t) => s + t.amount, 0)
  )
  const salaryExpenses = round2(
    activeTx
      .filter((t) => t.sourceType === "SalaryPayment" && t.direction === "Debit")
      .reduce((s, t) => s + t.amount, 0)
  )

  const outstandingPayments = round2(
    invoices
      .filter(
        (inv) =>
          inv.companyId === companyId &&
          (!filters.clientId || inv.clientId === filters.clientId) &&
          (!filters.projectId || inv.projectId === filters.projectId) &&
          (inv.status === "Unpaid" ||
            inv.status === "Partially Paid" ||
            inv.status === "Overdue")
      )
      .reduce((s, inv) => s + inv.balanceDue, 0)
  )

  const activeClients = clients.filter(
    (c) => c.companyId === companyId && c.status === "Active"
  ).length

  const scopedProjects = projects.filter(
    (p) =>
      p.companyId === companyId &&
      (!filters.clientId || p.clientId === filters.clientId) &&
      (!filters.projectId || p.id === filters.projectId)
  )
  const activeProjects = scopedProjects.filter(
    (p) => p.status === "Active" || p.status === "Planned"
  ).length
  const completedProjects = scopedProjects.filter(
    (p) => p.status === "Completed"
  ).length
  const delayedProjects = scopedProjects.filter(
    (p) =>
      Boolean(p.endDate) &&
      p.endDate < today &&
      p.status !== "Completed" &&
      p.status !== "Cancelled"
  ).length

  const activeStaff = staff.filter(
    (s) => s.companyId === companyId && s.isActiveMember
  )

  // Sales Overview
  const companyLeads = leads.filter(
    (l) =>
      l.companyId === companyId &&
      (!filters.employeeId || l.assignedTo === filters.employeeId) &&
      (!filters.leadSourceId || l.sourceId === filters.leadSourceId)
  )
  const rangeLeads = companyLeads.filter((l) =>
    isDateInRange(l.createdAt, filters.startDate, filters.endDate, tz)
  )
  const convertedLeads = companyLeads.filter(
    (l) => l.status === "Converted" || l.status === "Won"
  ).length
  const lostLeads = companyLeads.filter((l) => l.status === "Lost").length

  const companySources = sources.filter((s) => s.companyId === companyId)
  const leadSourcePerformance = companySources.map((src) => {
    const srcLeads = companyLeads.filter((l) => l.sourceId === src.id)
    const srcConverted = srcLeads.filter(
      (l) => l.status === "Converted" || l.status === "Won"
    ).length
    return {
      sourceName: src.name,
      totalLeads: srcLeads.length,
      convertedLeads: srcConverted,
      conversionRate: pct(srcConverted, srcLeads.length),
    }
  })

  // Operations Overview
  const scopedTasks = tasks.filter(
    (t) =>
      t.companyId === companyId &&
      (!filters.projectId || t.projectId === filters.projectId)
  )
  const pendingTasks = scopedTasks.filter(
    (t) =>
      t.status === "Pending" ||
      t.status === "In Progress" ||
      t.status === "Submitted" ||
      t.status === "Revision Required"
  ).length
  const completedTasksCount = scopedTasks.filter(
    (t) => t.status === "Completed"
  ).length
  const overdueTasks = scopedTasks.filter(
    (t) =>
      Boolean(t.deadline) &&
      t.deadline < today &&
      t.status !== "Completed" &&
      t.status !== "Cancelled"
  ).length

  // Employee Performance Overview (Approved points only; Attendance remains separate)
  const leaderboard = activeStaff
    .map((emp) => {
      const empApprovedPoints = pointTransactions
        .filter(
          (pt) =>
            pt.companyId === companyId &&
            pt.membershipId === emp.id &&
            pt.status === "Approved"
        )
        .reduce(
          (sum, pt) =>
            sum + (pt.transactionType === "Reversal" ? -pt.points : pt.points),
          0
        )

      const empTaskIds = new Set(
        taskAssignments
          .filter(
            (a) =>
              a.companyId === companyId &&
              a.membershipId === emp.id &&
              a.status !== "Removed"
          )
          .map((a) => a.taskId)
      )
      const empTasks = scopedTasks.filter((t) => empTaskIds.has(t.id))
      const empCompleted = empTasks.filter(
        (t) => t.status === "Completed"
      ).length

      return {
        membershipId: emp.id,
        name: emp.name,
        role: emp.role,
        approvedPoints: empApprovedPoints,
        completionRate: pct(empCompleted, empTasks.length),
      }
    })
    .sort((a, b) => b.approvedPoints - a.approvedPoints)

  const averagePoints =
    leaderboard.length > 0
      ? round2(
          leaderboard.reduce((s, r) => s + r.approvedPoints, 0) /
            leaderboard.length
        )
      : 0

  const pendingApprovals =
    expenses.filter(
      (e) => e.companyId === companyId && e.status === "Pending Approval"
    ).length +
    taskApprovals.filter(
      (a) => a.companyId === companyId && a.status === "Pending Review"
    ).length +
    leaveRequests.filter(
      (l) => l.companyId === companyId && l.status === "Pending"
    ).length

  return {
    companyId,
    timezone: tz,
    startDate: filters.startDate,
    endDate: filters.endDate,
    business: {
      totalRevenue,
      totalExpenses,
      netProfit: round2(totalRevenue - totalExpenses),
      outstandingPayments,
      activeClients,
      activeProjects,
      totalEmployees: activeStaff.length,
    },
    sales: {
      totalLeads: companyLeads.length,
      newLeads: rangeLeads.length,
      convertedLeads,
      conversionRate: pct(convertedLeads, companyLeads.length),
      lostLeads,
      leadSourcePerformance,
    },
    operations: {
      activeProjects,
      completedProjects,
      delayedProjects,
      pendingTasks,
      overdueTasks,
      projectCompletionRate: pct(completedProjects, scopedProjects.length),
    },
    employee: {
      activeEmployees: activeStaff.length,
      averagePoints,
      taskCompletionRate: pct(completedTasksCount, scopedTasks.length),
      pendingApprovals,
      topLeaderboard: leaderboard.slice(0, 5),
    },
    finance: {
      monthlyIncome: totalRevenue,
      monthlyExpenses: totalExpenses,
      cashBasisNetProfit: round2(totalRevenue - totalExpenses),
      pendingClientPayments: outstandingPayments,
      salaryExpenses,
    },
  }
}

export function computeCrmAnalytics(params: {
  companyId: string
  filters: AnalyticsFilterState
  staff: CrmStaffMember[]
  leads: LeadRecord[]
  sources: LeadSourceRecord[]
  pipelines: PipelineRecord[]
  stages: PipelineStageRecord[]
  followups: LeadFollowupRecord[]
}): CrmAnalyticsReport {
  const {
    companyId,
    filters,
    staff,
    leads,
    sources,
    pipelines,
    stages,
    followups,
  } = params
  const tz = filters.timezone || "UTC"

  const filteredLeads = leads.filter((l) => {
    if (l.companyId !== companyId) return false
    if (filters.employeeId && l.assignedTo !== filters.employeeId) return false
    if (filters.pipelineId && l.pipelineId !== filters.pipelineId) return false
    if (filters.leadSourceId && l.sourceId !== filters.leadSourceId) return false
    if (filters.status && l.status !== filters.status) return false
    return isDateInRange(l.createdAt, filters.startDate, filters.endDate, tz)
  })

  const companySources = sources.filter((s) => s.companyId === companyId)
  const leadSourceAnalysis = companySources.map((src) => {
    const matches = filteredLeads.filter((l) => l.sourceId === src.id)
    const converted = matches.filter(
      (l) => l.status === "Converted" || l.status === "Won"
    ).length
    const lost = matches.filter((l) => l.status === "Lost").length
    return {
      sourceName: src.name,
      leadsCount: matches.length,
      convertedCount: converted,
      lostCount: lost,
      conversionRate: pct(converted, matches.length),
    }
  })

  const companyStaff = staff.filter((s) => s.companyId === companyId)
  const employeeConversion = companyStaff.map((emp) => {
    const assigned = filteredLeads.filter((l) => l.assignedTo === emp.id)
    const converted = assigned.filter(
      (l) => l.status === "Converted" || l.status === "Won"
    ).length
    return {
      membershipId: emp.id,
      employeeName: emp.name,
      assignedLeads: assigned.length,
      convertedLeads: converted,
      conversionRate: pct(converted, assigned.length),
    }
  })

  const companyPipelines = pipelines.filter(
    (p) =>
      p.companyId === companyId &&
      (!filters.pipelineId || p.id === filters.pipelineId)
  )
  const pipelinePerformance = companyPipelines.map((pipe) => {
    const pLeads = filteredLeads.filter((l) => l.pipelineId === pipe.id)
    const won = pLeads.filter(
      (l) => l.status === "Won" || l.status === "Converted"
    ).length
    const lost = pLeads.filter((l) => l.status === "Lost").length
    return {
      pipelineName: pipe.name,
      totalLeads: pLeads.length,
      wonOrConverted: won,
      lost,
      conversionRate: pct(won, pLeads.length),
    }
  })

  const stageFunnel = stages
    .filter(
      (st) =>
        st.companyId === companyId &&
        (!filters.pipelineId || st.pipelineId === filters.pipelineId)
    )
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((st) => {
      const pipe = pipelines.find((p) => p.id === st.pipelineId)
      return {
        stageId: st.id,
        stageName: st.name,
        pipelineName: pipe?.name ?? "Pipeline",
        count: filteredLeads.filter((l) => l.stageId === st.id).length,
        probability: st.probability,
        color: st.color,
      }
    })

  const lostMap = new Map<string, number>()
  for (const l of filteredLeads) {
    if (l.status !== "Lost") continue
    const reason =
      l.notes?.trim() ? l.notes.slice(0, 48) : "Price / Timing / Unspecified"
    lostMap.set(reason, (lostMap.get(reason) ?? 0) + 1)
  }
  const lostReasons = Array.from(lostMap.entries()).map(([reason, count]) => ({
    reason,
    count,
  }))

  const scopedFollowups = followups.filter(
    (f) =>
      f.companyId === companyId &&
      (!filters.employeeId || f.assignedTo === filters.employeeId) &&
      isDateInRange(f.followupDate, filters.startDate, filters.endDate, tz)
  )
  const completedFollowups = scopedFollowups.filter(
    (f) => f.status === "Completed"
  ).length
  const missedFollowups = scopedFollowups.filter(
    (f) => f.status === "Missed"
  ).length
  const scheduledFollowups = scopedFollowups.filter(
    (f) => f.status === "Scheduled" || f.status === "Rescheduled"
  ).length

  const monthMap = new Map<string, { created: number; converted: number }>()
  for (const l of filteredLeads) {
    const month = normalizeRecordDate(l.createdAt, tz).slice(0, 7)
    const entry = monthMap.get(month) ?? { created: 0, converted: 0 }
    entry.created += 1
    if (l.status === "Converted" || l.status === "Won") entry.converted += 1
    monthMap.set(month, entry)
  }

  return {
    leadSourceAnalysis,
    employeeConversion,
    pipelinePerformance,
    stageFunnel,
    lostReasons,
    followupEfficiency: {
      totalFollowups: scopedFollowups.length,
      completedFollowups,
      missedFollowups,
      scheduledFollowups,
      efficiencyRate: pct(
        completedFollowups,
        completedFollowups + missedFollowups
      ),
    },
    monthlyConversions: Array.from(monthMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, v]) => ({
        month,
        leadsCreated: v.created,
        convertedCount: v.converted,
      })),
  }
}

export function computeProjectServiceAnalytics(params: {
  companyId: string
  filters: AnalyticsFilterState
  clients: ClientRecord[]
  projects: ProjectRecord[]
  services: ServiceRecord[]
  projectServices: ProjectServiceRecord[]
  tasks: TaskRecord[]
  taskAssignments: TaskAssignmentRecord[]
  taskRevisions: TaskRevisionRecord[]
  staff: CrmStaffMember[]
  transactions: FinancialTransactionRecord[]
  invoices: InvoiceRecord[]
}): ProjectServiceAnalyticsReport {
  const {
    companyId,
    filters,
    clients,
    projects,
    services,
    projectServices,
    tasks,
    taskAssignments,
    taskRevisions,
    staff,
    transactions,
    invoices,
  } = params
  const tz = filters.timezone || "UTC"
  const today = formatDateInTimezone(new Date(), tz)

  const scopedProjects = projects.filter(
    (p) =>
      p.companyId === companyId &&
      (!filters.clientId || p.clientId === filters.clientId) &&
      (!filters.projectId || p.id === filters.projectId) &&
      (!filters.status || p.status === filters.status)
  )

  const activeTx = transactions.filter(
    (tx) =>
      tx.companyId === companyId &&
      tx.status !== "Reversed" &&
      tx.transactionType !== "Reversal" &&
      isDateInRange(tx.transactionDate, filters.startDate, filters.endDate, tz)
  )

  const projectRows = scopedProjects.map((proj) => {
    const client = clients.find((c) => c.id === proj.clientId)
    const receivedRevenue = round2(
      activeTx
        .filter((tx) => tx.projectId === proj.id && tx.direction === "Credit")
        .reduce((s, tx) => s + tx.amount, 0)
    )
    const cashExpenses = round2(
      activeTx
        .filter((tx) => tx.projectId === proj.id && tx.direction === "Debit")
        .reduce((s, tx) => s + tx.amount, 0)
    )
    const projTasks = tasks.filter(
      (t) => t.companyId === companyId && t.projectId === proj.id
    )
    const completedTasks = projTasks.filter(
      (t) => t.status === "Completed"
    ).length
    const projTaskIds = new Set(projTasks.map((t) => t.id))
    const revisionCount = taskRevisions.filter(
      (r) => r.companyId === companyId && projTaskIds.has(r.taskId)
    ).length
    const isDelayed =
      Boolean(proj.endDate) &&
      proj.endDate < today &&
      proj.status !== "Completed" &&
      proj.status !== "Cancelled"

    return {
      projectId: proj.id,
      projectCode: proj.projectCode,
      projectName: proj.projectName,
      clientName: client?.clientName ?? "Client",
      status: proj.status,
      budget: proj.budget,
      receivedRevenue,
      cashExpenses,
      profitability: round2(receivedRevenue - cashExpenses),
      budgetVariance: round2(proj.budget - cashExpenses),
      totalTasks: projTasks.length,
      completedTasks,
      completionRate: pct(completedTasks, projTasks.length),
      revisionCount,
      revisionRate: pct(revisionCount, projTasks.length),
      isDelayed,
    }
  })

  const companyClients = clients.filter(
    (c) =>
      c.companyId === companyId &&
      (!filters.clientId || c.id === filters.clientId)
  )
  const clientRevenue = companyClients.map((cli) => {
    const received = round2(
      activeTx
        .filter((tx) => tx.clientId === cli.id && tx.direction === "Credit")
        .reduce((s, tx) => s + tx.amount, 0)
    )
    const outstanding = round2(
      invoices
        .filter(
          (i) =>
            i.companyId === companyId &&
            i.clientId === cli.id &&
            (i.status === "Unpaid" ||
              i.status === "Partially Paid" ||
              i.status === "Overdue")
        )
        .reduce((s, i) => s + i.balanceDue, 0)
    )
    return {
      clientId: cli.id,
      clientName: cli.clientName,
      receivedRevenue: received,
      outstandingAmount: outstanding,
      projectCount: projects.filter(
        (p) => p.companyId === companyId && p.clientId === cli.id
      ).length,
    }
  })

  // Attribute project cash receipts proportionally across project_services so cash revenue is never double-counted
  const projectCashById = new Map<string, number>()
  const totalAgreedByProject = new Map<string, number>()
  for (const pr of projectRows) {
    projectCashById.set(pr.projectId, pr.receivedRevenue)
  }
  for (const ps of projectServices) {
    if (ps.companyId !== companyId) continue
    totalAgreedByProject.set(
      ps.projectId,
      (totalAgreedByProject.get(ps.projectId) ?? 0) + ps.agreedPrice
    )
  }

  const companyServices = services.filter(
    (s) =>
      s.companyId === companyId &&
      (!filters.serviceId || s.id === filters.serviceId)
  )
  const serviceRevenue = companyServices.map((svc) => {
    const linked = projectServices.filter(
      (ps) => ps.companyId === companyId && ps.serviceId === svc.id
    )
    const agreedValue = round2(
      linked.reduce((s, ps) => s + ps.agreedPrice, 0)
    )
    const realizedCashShare = round2(
      linked.reduce((s, ps) => {
        const projCash = projectCashById.get(ps.projectId) ?? 0
        const projTotalAgreed = totalAgreedByProject.get(ps.projectId) ?? 0
        if (projCash <= 0 || projTotalAgreed <= 0) return s
        return s + (projCash * ps.agreedPrice) / projTotalAgreed
      }, 0)
    )
    return {
      serviceId: svc.id,
      serviceName: svc.serviceName,
      agreedValue,
      realizedCashShare,
      activeContracts: linked.filter((ps) => ps.status === "Active").length,
    }
  })

  const companyStaff = staff.filter((s) => s.companyId === companyId)
  const employeeContribution = companyStaff.map((emp) => {
    const empTaskIds = new Set(
      taskAssignments
        .filter(
          (a) =>
            a.companyId === companyId &&
            a.membershipId === emp.id &&
            a.status !== "Removed"
        )
        .map((a) => a.taskId)
    )
    const empTasks = tasks.filter(
      (t) =>
        t.companyId === companyId &&
        empTaskIds.has(t.id) &&
        (!filters.projectId || t.projectId === filters.projectId)
    )
    const completed = empTasks.filter((t) => t.status === "Completed").length
    const revCount = taskRevisions.filter(
      (r) => r.companyId === companyId && empTaskIds.has(r.taskId)
    ).length
    return {
      membershipId: emp.id,
      employeeName: emp.name,
      assignedTasks: empTasks.length,
      completedTasks: completed,
      revisionsTriggered: revCount,
    }
  })

  const completedProjectsCount = projectRows.filter(
    (p) => p.status === "Completed"
  ).length
  const totalTasks = projectRows.reduce((s, p) => s + p.totalTasks, 0)
  const totalCompletedTasks = projectRows.reduce(
    (s, p) => s + p.completedTasks,
    0
  )
  const totalRevisions = projectRows.reduce((s, p) => s + p.revisionCount, 0)

  return {
    projects: projectRows,
    clientRevenue,
    serviceRevenue,
    employeeContribution,
    summary: {
      overallCompletionRate: pct(completedProjectsCount, projectRows.length),
      delayedProjectsCount: projectRows.filter((p) => p.isDelayed).length,
      overallTaskCompletionRate: pct(totalCompletedTasks, totalTasks),
      overallRevisionRate: pct(totalRevisions, totalTasks),
      totalEstimatedBudget: round2(
        projectRows.reduce((s, p) => s + p.budget, 0)
      ),
      totalActualProjectExpenses: round2(
        projectRows.reduce((s, p) => s + p.cashExpenses, 0)
      ),
    },
  }
}

export function computeEmployeePerformanceAnalytics(params: {
  companyId: string
  filters: AnalyticsFilterState
  staff: CrmStaffMember[]
  tasks: TaskRecord[]
  taskAssignments: TaskAssignmentRecord[]
  taskRevisions: TaskRevisionRecord[]
  pointTransactions: PointTransactionRecord[]
  commissionRecords: CommissionRecord[]
  bonusRecords: BonusRecord[]
}): EmployeePerformanceAnalyticsRow[] {
  const {
    companyId,
    filters,
    staff,
    tasks,
    taskAssignments,
    taskRevisions,
    pointTransactions,
    commissionRecords,
    bonusRecords,
  } = params
  const tz = filters.timezone || "UTC"

  const companyStaff = staff.filter(
    (s) =>
      s.companyId === companyId &&
      s.isActiveMember &&
      (!filters.employeeId || s.id === filters.employeeId)
  )

  return companyStaff
    .map((emp) => {
      const empTaskIds = new Set(
        taskAssignments
          .filter(
            (a) =>
              a.companyId === companyId &&
              a.membershipId === emp.id &&
              a.status !== "Removed"
          )
          .map((a) => a.taskId)
      )
      const empTasks = tasks.filter(
        (t) =>
          t.companyId === companyId &&
          empTaskIds.has(t.id) &&
          (!filters.projectId || t.projectId === filters.projectId)
      )
      const completedTasks = empTasks.filter((t) => t.status === "Completed")
      const onTimeTasks = completedTasks.filter((t) => {
        if (!t.deadline || !t.completedAt) return false
        return normalizeRecordDate(t.completedAt, tz) <= t.deadline
      }).length

      const revisionsCount = taskRevisions.filter(
        (r) => r.companyId === companyId && empTaskIds.has(r.taskId)
      ).length

      const empPoints = pointTransactions.filter(
        (pt) =>
          pt.companyId === companyId &&
          pt.membershipId === emp.id &&
          isDateInRange(pt.createdAt, filters.startDate, filters.endDate, tz)
      )
      const approvedPoints = empPoints
        .filter((pt) => pt.status === "Approved")
        .reduce(
          (s, pt) =>
            s + (pt.transactionType === "Reversal" ? -pt.points : pt.points),
          0
        )
      const pendingPoints = empPoints
        .filter((pt) => pt.status === "Pending")
        .reduce((s, pt) => s + pt.points, 0)

      const approvedCommission = round2(
        commissionRecords
          .filter(
            (c) =>
              c.companyId === companyId &&
              c.membershipId === emp.id &&
              (c.status === "Approved" ||
                c.status === "Linked to Payroll" ||
                c.status === "Paid") &&
              isDateInRange(c.createdAt, filters.startDate, filters.endDate, tz)
          )
          .reduce((s, c) => s + c.amount, 0)
      )

      const approvedBonus = round2(
        bonusRecords
          .filter(
            (b) =>
              b.companyId === companyId &&
              b.membershipId === emp.id &&
              (b.status === "Approved" ||
                b.status === "Linked to Payroll" ||
                b.status === "Paid") &&
              isDateInRange(b.createdAt, filters.startDate, filters.endDate, tz)
          )
          .reduce((s, b) => s + b.amount, 0)
      )

      return {
        membershipId: emp.id,
        employeeName: emp.name,
        role: emp.role,
        tasksAssigned: empTasks.length,
        tasksCompleted: completedTasks.length,
        completionRate: pct(completedTasks.length, empTasks.length),
        onTimeTasks,
        deadlinePerformance: pct(onTimeTasks, completedTasks.length),
        revisionsCount,
        revisionRate: pct(revisionsCount, empTasks.length),
        approvedPoints,
        pendingPoints,
        approvedCommission,
        approvedBonus,
      }
    })
    .sort((a, b) => b.approvedPoints - a.approvedPoints)
}

export function computeHrAnalytics(params: {
  companyId: string
  filters: AnalyticsFilterState
  staff: CrmStaffMember[]
  attendanceRecords: AttendanceRecord[]
  leaveRequests: LeaveRequestRecord[]
  salaryPayments: SalaryPaymentRecord[]
}): HrAnalyticsReport {
  const {
    companyId,
    filters,
    staff,
    attendanceRecords,
    leaveRequests,
    salaryPayments,
  } = params
  const tz = filters.timezone || "UTC"

  const scopedAtt = attendanceRecords.filter(
    (a) =>
      a.companyId === companyId &&
      (!filters.employeeId || a.membershipId === filters.employeeId) &&
      isDateInRange(a.attendanceDate, filters.startDate, filters.endDate, tz)
  )

  const dailyMap = new Map<
    string,
    {
      present: number
      halfDay: number
      absent: number
      leave: number
      lateArrivals: number
    }
  >()
  const monthlyMap = new Map<
    string,
    {
      presentDays: number
      absentDays: number
      leaveDays: number
      lateCount: number
      totalMinutes: number
    }
  >()

  for (const rec of scopedAtt) {
    const day = dailyMap.get(rec.attendanceDate) ?? {
      present: 0,
      halfDay: 0,
      absent: 0,
      leave: 0,
      lateArrivals: 0,
    }
    if (rec.status === "Present") day.present += 1
    else if (rec.status === "Half Day") day.halfDay += 1
    else if (rec.status === "Absent") day.absent += 1
    else if (rec.status === "Leave") day.leave += 1
    if (rec.isLateArrival) day.lateArrivals += 1
    dailyMap.set(rec.attendanceDate, day)

    const monthKey = rec.attendanceDate.slice(0, 7)
    const mo = monthlyMap.get(monthKey) ?? {
      presentDays: 0,
      absentDays: 0,
      leaveDays: 0,
      lateCount: 0,
      totalMinutes: 0,
    }
    if (rec.status === "Present" || rec.status === "Half Day")
      mo.presentDays += 1
    if (rec.status === "Absent") mo.absentDays += 1
    if (rec.status === "Leave") mo.leaveDays += 1
    if (rec.isLateArrival) mo.lateCount += 1
    mo.totalMinutes += rec.totalWorkingMinutes
    monthlyMap.set(monthKey, mo)
  }

  const companyStaff = staff.filter(
    (s) =>
      s.companyId === companyId &&
      s.isActiveMember &&
      (!filters.employeeId || s.id === filters.employeeId)
  )

  const lateArrivals = companyStaff.map((emp) => {
    const empAtt = scopedAtt.filter((a) => a.membershipId === emp.id)
    return {
      membershipId: emp.id,
      employeeName: emp.name,
      lateDays: empAtt.filter((a) => a.isLateArrival).length,
      earlyDepartures: empAtt.filter((a) => a.isEarlyDeparture).length,
      missingCheckouts: empAtt.filter((a) => a.hasMissingCheckout).length,
    }
  })

  const absenceAndLeaveSummary = companyStaff.map((emp) => {
    const empAtt = scopedAtt.filter((a) => a.membershipId === emp.id)
    const empLeaves = leaveRequests.filter(
      (lr) => lr.companyId === companyId && lr.membershipId === emp.id
    )
    return {
      membershipId: emp.id,
      employeeName: emp.name,
      absentDays: empAtt.filter((a) => a.status === "Absent").length,
      approvedLeaveDays: round2(
        empLeaves
          .filter((l) => l.status === "Approved")
          .reduce((s, l) => s + l.totalDays, 0)
      ),
      pendingLeaveRequests: empLeaves.filter((l) => l.status === "Pending")
        .length,
    }
  })

  const employeeCostAnalysis = companyStaff.map((emp) => {
    const empAtt = scopedAtt.filter((a) => a.membershipId === emp.id)
    const totalHours = round2(
      empAtt.reduce((s, a) => s + a.totalWorkingMinutes, 0) / 60
    )
    const overtimeHours = round2(
      empAtt.reduce((s, a) => s + a.overtimeMinutes, 0) / 60
    )
    const paidSalaryCost = round2(
      salaryPayments
        .filter(
          (sp) =>
            sp.companyId === companyId &&
            sp.membershipId === emp.id &&
            isDateInRange(sp.paymentDate, filters.startDate, filters.endDate, tz)
        )
        .reduce((s, sp) => s + sp.amount, 0)
    )
    return {
      membershipId: emp.id,
      employeeName: emp.name,
      totalWorkingHours: totalHours,
      overtimeHours,
      paidSalaryCost,
      costPerHour: totalHours > 0 ? round2(paidSalaryCost / totalHours) : 0,
    }
  })

  return {
    dailyAttendance: Array.from(dailyMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, v]) => ({ date, ...v })),
    monthlyAttendance: Array.from(monthlyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, v]) => ({
        month,
        presentDays: v.presentDays,
        absentDays: v.absentDays,
        leaveDays: v.leaveDays,
        lateCount: v.lateCount,
        totalHours: round2(v.totalMinutes / 60),
      })),
    lateArrivals,
    absenceAndLeaveSummary,
    employeeCostAnalysis,
  }
}

export function computeFinancialAnalytics(params: {
  companyId: string
  filters: AnalyticsFilterState
  transactions: FinancialTransactionRecord[]
  invoices: InvoiceRecord[]
  expenses: ExpenseRecord[]
  expenseCategories: FinanceCategoryRecord[]
  clients: ClientRecord[]
  projects: ProjectRecord[]
}): FinancialAnalyticsReport {
  const {
    companyId,
    filters,
    transactions,
    invoices,
    expenses,
    expenseCategories,
    clients,
    projects,
  } = params
  const tz = filters.timezone || "UTC"

  const activeTx = transactions.filter((tx) => {
    if (
      tx.companyId !== companyId ||
      tx.status === "Reversed" ||
      tx.transactionType === "Reversal"
    ) {
      return false
    }
    if (filters.clientId && tx.clientId !== filters.clientId) return false
    if (filters.projectId && tx.projectId !== filters.projectId) return false
    return isDateInRange(tx.transactionDate, filters.startDate, filters.endDate, tz)
  })

  const dailyIncomeMap = new Map<string, number>()
  const monthlyMap = new Map<
    string,
    { income: number; expenses: number; salaryExpenses: number }
  >()
  const clientRevMap = new Map<string, number>()
  const projectRevMap = new Map<string, number>()

  let totalCashIncome = 0
  let totalCashExpenses = 0
  let salaryExpenses = 0

  for (const tx of activeTx) {
    const month = tx.transactionDate.slice(0, 7)
    const bucket = monthlyMap.get(month) ?? {
      income: 0,
      expenses: 0,
      salaryExpenses: 0,
    }
    if (tx.direction === "Credit") {
      totalCashIncome += tx.amount
      bucket.income += tx.amount
      dailyIncomeMap.set(
        tx.transactionDate,
        (dailyIncomeMap.get(tx.transactionDate) ?? 0) + tx.amount
      )
      if (tx.clientId) {
        clientRevMap.set(
          tx.clientId,
          (clientRevMap.get(tx.clientId) ?? 0) + tx.amount
        )
      }
      if (tx.projectId) {
        projectRevMap.set(
          tx.projectId,
          (projectRevMap.get(tx.projectId) ?? 0) + tx.amount
        )
      }
    } else {
      totalCashExpenses += tx.amount
      bucket.expenses += tx.amount
      if (tx.sourceType === "SalaryPayment") {
        salaryExpenses += tx.amount
        bucket.salaryExpenses += tx.amount
      }
    }
    monthlyMap.set(month, bucket)
  }

  const monthlyComparison = Array.from(monthlyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, v]) => ({
      month,
      income: round2(v.income),
      expenses: round2(v.expenses),
      netProfit: round2(v.income - v.expenses),
      salaryExpenses: round2(v.salaryExpenses),
    }))

  let revenueGrowthPct: number | null = null
  let expenseGrowthPct: number | null = null
  if (monthlyComparison.length >= 2) {
    const prev = monthlyComparison[monthlyComparison.length - 2]
    const curr = monthlyComparison[monthlyComparison.length - 1]
    if (prev.income > 0) {
      revenueGrowthPct = round2(((curr.income - prev.income) / prev.income) * 100)
    }
    if (prev.expenses > 0) {
      expenseGrowthPct = round2(
        ((curr.expenses - prev.expenses) / prev.expenses) * 100
      )
    }
  }

  const expCatTotals = new Map<string, number>()
  const scopedExpenses = expenses.filter(
    (e) =>
      e.companyId === companyId &&
      (!filters.projectId || e.projectId === filters.projectId) &&
      (!filters.status || e.status === filters.status)
  )
  let totalPaidExpenseByCat = 0
  for (const exp of scopedExpenses) {
    if (exp.status === "Rejected") continue
    expCatTotals.set(
      exp.categoryId,
      (expCatTotals.get(exp.categoryId) ?? 0) + exp.paidAmount
    )
    totalPaidExpenseByCat += exp.paidAmount
  }

  const expenseByCategory = Array.from(expCatTotals.entries()).map(
    ([catId, amount]) => ({
      categoryName:
        expenseCategories.find((c) => c.id === catId)?.name ?? "General",
      amount: round2(amount),
      percentage: pct(amount, totalPaidExpenseByCat),
    })
  )

  const outstandingInvoices = invoices
    .filter(
      (i) =>
        i.companyId === companyId &&
        (!filters.clientId || i.clientId === filters.clientId) &&
        (i.status === "Unpaid" ||
          i.status === "Partially Paid" ||
          i.status === "Overdue")
    )
    .map((inv) => ({
      invoiceId: inv.id,
      invoiceNumber: inv.invoiceNumber,
      clientName:
        clients.find((c) => c.id === inv.clientId)?.clientName ?? "Client",
      dueDate: inv.dueDate,
      status: inv.status,
      balanceDue: inv.balanceDue,
    }))

  const pendingExpenses = scopedExpenses
    .filter(
      (e) =>
        e.status === "Pending Approval" ||
        e.status === "Approved" ||
        e.status === "Partially Paid"
    )
    .map((exp) => ({
      expenseId: exp.id,
      title: exp.title,
      vendorName: exp.vendorName,
      status: exp.status,
      remainingAmount: exp.remainingAmount,
    }))

  const outstandingReceivables = round2(
    outstandingInvoices.reduce((s, i) => s + i.balanceDue, 0)
  )
  const approvedUnpaidExpenses = round2(
    scopedExpenses
      .filter((e) => e.status === "Approved" || e.status === "Partially Paid")
      .reduce((s, e) => s + e.remainingAmount, 0)
  )

  return {
    dailyIncome: Array.from(dailyIncomeMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, amount]) => ({ date, amount: round2(amount) })),
    monthlyComparison,
    expenseByCategory,
    clientRevenue: Array.from(clientRevMap.entries()).map(([cid, amt]) => ({
      clientName: clients.find((c) => c.id === cid)?.clientName ?? "Client",
      receivedAmount: round2(amt),
    })),
    projectRevenue: Array.from(projectRevMap.entries()).map(([pid, amt]) => ({
      projectName: projects.find((p) => p.id === pid)?.projectName ?? "Project",
      receivedAmount: round2(amt),
    })),
    outstandingInvoices,
    pendingExpenses,
    kpis: {
      totalCashIncome: round2(totalCashIncome),
      totalCashExpenses: round2(totalCashExpenses),
      netCashProfit: round2(totalCashIncome - totalCashExpenses),
      salaryExpenses: round2(salaryExpenses),
      outstandingReceivables,
      approvedUnpaidExpenses,
      revenueGrowthPct,
      expenseGrowthPct,
    },
  }
}
