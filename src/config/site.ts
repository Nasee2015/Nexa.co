import type {
  ActivityItem,
  Company,
  UpcomingTaskItem,
  UserProfile,
} from "@/types"

export const siteConfig = {
  name: "Business ERP",
  description: "Next-Generation Multi-Company Business Management Platform",
  version: "0.2.0-alpha",
}

export const initialCompanies: Company[] = [
  {
    id: "cmp-01",
    name: "Apex Global Holdings Ltd",
    code: "APEX-HQ",
    currency: "USD",
    timezone: "America/New_York",
    status: "active",
    role: "Owner",
  },
  {
    id: "cmp-02",
    name: "Apex Logistics Europe B.V.",
    code: "APEX-EU",
    currency: "EUR",
    timezone: "Europe/Amsterdam",
    status: "active",
    role: "Administrator",
  },
  {
    id: "cmp-03",
    name: "Apex Digital Solutions Inc",
    code: "APEX-TECH",
    currency: "USD",
    timezone: "Asia/Kolkata",
    status: "active",
    role: "Finance Manager",
  },
]

export const currentUser: UserProfile = {
  id: "usr-001",
  name: "Alexander Vance",
  email: "alexander.vance@apexholdings.io",
  role: "Group Super Administrator",
}

export const demoCompanyMetrics: Record<
  string,
  {
    totalLeads: { value: string; change: string; isPositive: boolean }
    activeProjects: { value: string; change: string; isPositive: boolean }
    pendingTasks: { value: string; change: string; isPositive: boolean }
    monthlyRevenue: { value: string; change: string; isPositive: boolean }
  }
> = {
  "cmp-01": {
    totalLeads: { value: "1,284", change: "+14.2% vs last month", isPositive: true },
    activeProjects: { value: "38", change: "8 due this week", isPositive: true },
    pendingTasks: { value: "127", change: "14 high priority", isPositive: false },
    monthlyRevenue: { value: "$248,500", change: "+18.6% vs target", isPositive: true },
  },
  "cmp-02": {
    totalLeads: { value: "642", change: "+8.5% vs last month", isPositive: true },
    activeProjects: { value: "19", change: "4 due this week", isPositive: true },
    pendingTasks: { value: "54", change: "6 high priority", isPositive: false },
    monthlyRevenue: { value: "€184,200", change: "+12.1% vs target", isPositive: true },
  },
  "cmp-03": {
    totalLeads: { value: "915", change: "+22.4% vs last month", isPositive: true },
    activeProjects: { value: "27", change: "5 due this week", isPositive: true },
    pendingTasks: { value: "78", change: "9 high priority", isPositive: false },
    monthlyRevenue: { value: "$195,400", change: "+25.3% vs target", isPositive: true },
  },
}

export const demoRecentActivities: ActivityItem[] = [
  {
    id: "act-1",
    user: "Sarah Jenkins",
    userInitials: "SJ",
    action: "approved enterprise contract for",
    target: "BioHealth Global",
    module: "Clients",
    timeAgo: "15m ago",
    badgeVariant: "success",
  },
  {
    id: "act-2",
    user: "David Martinez",
    userInitials: "DM",
    action: "deployed milestone Release v2.4 in",
    target: "Supply Chain Streamlining",
    module: "Projects",
    timeAgo: "42m ago",
    badgeVariant: "info",
  },
  {
    id: "act-3",
    user: "Elena Rostova",
    userInitials: "ER",
    action: "reconciled multi-currency ledger batch for",
    target: "Q4 Tax Audit",
    module: "Finance",
    timeAgo: "2h ago",
    badgeVariant: "default",
  },
  {
    id: "act-4",
    user: "Michael Chang",
    userInitials: "MC",
    action: "onboarded 4 engineering leads in",
    target: "Berlin Tech Hub",
    module: "HR & Attendance",
    timeAgo: "3h ago",
    badgeVariant: "secondary",
  },
  {
    id: "act-5",
    user: "Alexander Vance",
    userInitials: "AV",
    action: "generated consolidated payroll export for",
    target: "Executive Group",
    module: "Payroll",
    timeAgo: "5h ago",
    badgeVariant: "warning",
  },
]

export const demoUpcomingTasks: UpcomingTaskItem[] = [
  {
    id: "tsk-1",
    title: "Review Subsidiary Consolidation Audit",
    project: "Year-End Governance",
    dueDate: "Today, 5:00 PM",
    priority: "High",
    completed: false,
    assignedTo: "Finance Team",
  },
  {
    id: "tsk-2",
    title: "Client Kickoff: Nordic Logistics Automation",
    project: "APEX-EU Expansion",
    dueDate: "Tomorrow, 10:00 AM",
    priority: "High",
    completed: false,
    assignedTo: "Sarah Jenkins",
  },
  {
    id: "tsk-3",
    title: "Finalize Q1 Headcount & Salary Matrix",
    project: "HR Operations",
    dueDate: "In 2 days",
    priority: "Medium",
    completed: false,
    assignedTo: "Elena Rostova",
  },
  {
    id: "tsk-4",
    title: "Approve Cloud Infrastructure Vendor Renewals",
    project: "IT Systems",
    dueDate: "In 3 days",
    priority: "Low",
    completed: false,
    assignedTo: "David Martinez",
  },
  {
    id: "tsk-5",
    title: "Submit Monthly VAT/GST Declaration",
    project: "Statutory Compliance",
    dueDate: "In 5 days",
    priority: "Critical",
    completed: false,
    assignedTo: "Tax Advisory",
  },
]
