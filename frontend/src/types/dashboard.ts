export interface DashboardOverviewMetrics {
  readonly totalLeads: number;
  readonly newEnquiries: number;
  readonly activeFollowups: number;
  readonly demoBookings: number;
  readonly admissionsConverted: number;
  readonly conversionRate: number;
}

export interface AdmissionOverviewData {
  readonly newEnquiries: number;
  readonly contacted: number;
  readonly interested: number;
  readonly demoBooked: number;
  readonly admissionCompleted: number;
}

export interface DemoOverviewData {
  readonly scheduledDemos: number;
  readonly attendedCompleted: number;
  readonly noShowCancelled: number;
  readonly reportsSubmitted: number;
}

export interface TeamPerformanceOverviewData {
  readonly activeStaff: number;
  readonly callsLogged: number;
  readonly completedFollowups: number;
  readonly approvedPoints: number;
}

export interface RecentActivityItem {
  readonly id: string;
  readonly title: string;
  readonly module: string;
  readonly timestamp: string;
}

export interface DashboardSnapshot {
  readonly hasDatabaseTables: boolean;
  readonly isDatabaseConfigured: boolean;
  readonly statusMessage: string;
  readonly overview: DashboardOverviewMetrics;
  readonly admissions: AdmissionOverviewData;
  readonly demos: DemoOverviewData;
  readonly team: TeamPerformanceOverviewData;
  readonly recentActivities: RecentActivityItem[];
}
