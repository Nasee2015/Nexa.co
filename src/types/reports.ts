export type DateRangePreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "this_month"
  | "last_month"
  | "this_quarter"
  | "this_year"
  | "custom"

export interface AnalyticsFilterState {
  preset: DateRangePreset
  startDate: string
  endDate: string
  timezone: string
  employeeId: string
  department: string
  clientId: string
  projectId: string
  serviceId: string
  leadSourceId: string
  pipelineId: string
  status: string
}

export type ExportFormat = "PDF" | "Excel" | "CSV"

export interface ExportJobRecord {
  id: string
  companyId: string | null
  scope: "Company" | "Platform"
  reportKey: string
  format: ExportFormat
  filters: Partial<AnalyticsFilterState>
  rowCount: number
  status: "Pending" | "Processing" | "Completed" | "Failed"
  fileName: string
  requestedById: string
  requestedByName: string
  createdAt: string
  completedAt: string | null
}

export interface ReportActivityLogRecord {
  id: string
  companyId: string | null
  userId: string
  userName: string
  action: "VIEW" | "EXPORT" | "DRILLDOWN"
  reportKey: string
  format: ExportFormat | null
  exportJobId: string | null
  createdAt: string
}

export interface SuperAdminCompanyRow {
  companyId: string
  name: string
  code: string
  currency: string
  timezone: string
  status: "active" | "inactive" | "suspended" | "pending"
  activeEmployees: number
  activeProjects: number
  enabledModulesCount: number
  enabledModuleKeys: string[]
  cashIncome: number
  cashExpenses: number
}

export interface SuperAdminPlatformOverview {
  totalCompanies: number
  activeCompanies: number
  totalUsers: number
  activeEmployees: number
  companies: SuperAdminCompanyRow[]
  recentRegistrations: Array<{
    companyId: string
    name: string
    code: string
    status: string
    timezone: string
  }>
}

export interface CeoDashboardMetrics {
  companyId: string
  timezone: string
  startDate: string
  endDate: string
  business: {
    totalRevenue: number
    totalExpenses: number
    netProfit: number
    outstandingPayments: number
    activeClients: number
    activeProjects: number
    totalEmployees: number
  }
  sales: {
    totalLeads: number
    newLeads: number
    convertedLeads: number
    conversionRate: number
    lostLeads: number
    leadSourcePerformance: Array<{
      sourceName: string
      totalLeads: number
      convertedLeads: number
      conversionRate: number
    }>
  }
  operations: {
    activeProjects: number
    completedProjects: number
    delayedProjects: number
    pendingTasks: number
    overdueTasks: number
    projectCompletionRate: number
  }
  employee: {
    activeEmployees: number
    averagePoints: number
    taskCompletionRate: number
    pendingApprovals: number
    topLeaderboard: Array<{
      membershipId: string
      name: string
      role: string
      approvedPoints: number
      completionRate: number
    }>
  }
  finance: {
    monthlyIncome: number
    monthlyExpenses: number
    cashBasisNetProfit: number
    pendingClientPayments: number
    salaryExpenses: number
  }
}

export interface CrmAnalyticsReport {
  leadSourceAnalysis: Array<{
    sourceName: string
    leadsCount: number
    convertedCount: number
    lostCount: number
    conversionRate: number
  }>
  employeeConversion: Array<{
    membershipId: string
    employeeName: string
    assignedLeads: number
    convertedLeads: number
    conversionRate: number
  }>
  pipelinePerformance: Array<{
    pipelineName: string
    totalLeads: number
    wonOrConverted: number
    lost: number
    conversionRate: number
  }>
  stageFunnel: Array<{
    stageId: string
    stageName: string
    pipelineName: string
    count: number
    probability: number
    color: string
  }>
  lostReasons: Array<{ reason: string; count: number }>
  followupEfficiency: {
    totalFollowups: number
    completedFollowups: number
    missedFollowups: number
    scheduledFollowups: number
    efficiencyRate: number
  }
  monthlyConversions: Array<{
    month: string
    leadsCreated: number
    convertedCount: number
  }>
}

export interface ProjectServiceAnalyticsRow {
  projectId: string
  projectCode: string
  projectName: string
  clientName: string
  status: string
  budget: number
  receivedRevenue: number
  cashExpenses: number
  profitability: number
  budgetVariance: number
  totalTasks: number
  completedTasks: number
  completionRate: number
  revisionCount: number
  revisionRate: number
  isDelayed: boolean
}

export interface ProjectServiceAnalyticsReport {
  projects: ProjectServiceAnalyticsRow[]
  clientRevenue: Array<{
    clientId: string
    clientName: string
    receivedRevenue: number
    outstandingAmount: number
    projectCount: number
  }>
  serviceRevenue: Array<{
    serviceId: string
    serviceName: string
    agreedValue: number
    realizedCashShare: number
    activeContracts: number
  }>
  employeeContribution: Array<{
    membershipId: string
    employeeName: string
    assignedTasks: number
    completedTasks: number
    revisionsTriggered: number
  }>
  summary: {
    overallCompletionRate: number
    delayedProjectsCount: number
    overallTaskCompletionRate: number
    overallRevisionRate: number
    totalEstimatedBudget: number
    totalActualProjectExpenses: number
  }
}

export interface EmployeePerformanceAnalyticsRow {
  membershipId: string
  employeeName: string
  role: string
  tasksAssigned: number
  tasksCompleted: number
  completionRate: number
  onTimeTasks: number
  deadlinePerformance: number
  revisionsCount: number
  revisionRate: number
  approvedPoints: number
  pendingPoints: number
  approvedCommission: number
  approvedBonus: number
}

export interface HrAnalyticsReport {
  dailyAttendance: Array<{
    date: string
    present: number
    halfDay: number
    absent: number
    leave: number
    lateArrivals: number
  }>
  monthlyAttendance: Array<{
    month: string
    presentDays: number
    absentDays: number
    leaveDays: number
    lateCount: number
    totalHours: number
  }>
  lateArrivals: Array<{
    membershipId: string
    employeeName: string
    lateDays: number
    earlyDepartures: number
    missingCheckouts: number
  }>
  absenceAndLeaveSummary: Array<{
    membershipId: string
    employeeName: string
    absentDays: number
    approvedLeaveDays: number
    pendingLeaveRequests: number
  }>
  employeeCostAnalysis: Array<{
    membershipId: string
    employeeName: string
    totalWorkingHours: number
    overtimeHours: number
    paidSalaryCost: number
    costPerHour: number
  }>
}

export interface FinancialAnalyticsReport {
  dailyIncome: Array<{ date: string; amount: number }>
  monthlyComparison: Array<{
    month: string
    income: number
    expenses: number
    netProfit: number
    salaryExpenses: number
  }>
  expenseByCategory: Array<{
    categoryName: string
    amount: number
    percentage: number
  }>
  clientRevenue: Array<{ clientName: string; receivedAmount: number }>
  projectRevenue: Array<{ projectName: string; receivedAmount: number }>
  outstandingInvoices: Array<{
    invoiceId: string
    invoiceNumber: string
    clientName: string
    dueDate: string
    status: string
    balanceDue: number
  }>
  pendingExpenses: Array<{
    expenseId: string
    title: string
    vendorName: string
    status: string
    remainingAmount: number
  }>
  kpis: {
    totalCashIncome: number
    totalCashExpenses: number
    netCashProfit: number
    salaryExpenses: number
    outstandingReceivables: number
    approvedUnpaidExpenses: number
    revenueGrowthPct: number | null
    expenseGrowthPct: number | null
  }
}
