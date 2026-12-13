import type {
  ActivityItem,
  Company,
  UpcomingTaskItem,
  UserProfile,
} from "@/types"

export const siteConfig = {
  name: "Business ERP",
  description: "Multi-Company Business Management Platform",
  version: "0.2.0",
}

// Live companies are fetched from Supabase public.companies; never seeded with demo rows.
export const initialCompanies: Company[] = []

export const currentUser: UserProfile = {
  id: "",
  name: "",
  email: "",
  role: "",
}

export const demoCompanyMetrics: Record<
  string,
  {
    totalLeads: { value: string; change: string; isPositive: boolean }
    activeProjects: { value: string; change: string; isPositive: boolean }
    pendingTasks: { value: string; change: string; isPositive: boolean }
    monthlyRevenue: { value: string; change: string; isPositive: boolean }
  }
> = {}

export const demoRecentActivities: ActivityItem[] = []

export const demoUpcomingTasks: UpcomingTaskItem[] = []
