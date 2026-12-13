export interface DashboardOverviewMetrics {
  readonly totalStudents: number;
  readonly newAdmissions: number;
  readonly activeBatches: number;
  readonly totalMentors: number;
  readonly todaysAttendancePercentage: number | null;
  readonly pendingFeesAmount: number | null;
}

export interface AdmissionOverviewData {
  readonly newEnquiries: number;
  readonly contacted: number;
  readonly interested: number;
  readonly demoBooked: number;
  readonly admissionCompleted: number;
}

export interface CourseStudentCount {
  readonly courseName: string;
  readonly count: number;
}

export interface StudentOverviewData {
  readonly totalStudents: number;
  readonly activeStudents: number;
  readonly inactiveStudents: number;
  readonly courseWiseCounts: CourseStudentCount[];
}

export interface BatchOverviewData {
  readonly activeBatches: number;
  readonly upcomingBatches: number;
  readonly completedBatches: number;
  readonly availableSeats: number;
}

export interface AttendanceOverviewData {
  readonly presentToday: number;
  readonly absentToday: number;
  readonly onLeave: number;
  readonly attendancePercentage: number | null;
}

export interface FinanceOverviewData {
  readonly totalFeeCollection: number;
  readonly pendingFees: number;
  readonly monthlyIncome: number;
  readonly monthlyExpenses: number;
}

export interface TaskOverviewData {
  readonly pendingTasks: number;
  readonly inProgress: number;
  readonly completed: number;
  readonly overdue: number;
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
  readonly students: StudentOverviewData;
  readonly batches: BatchOverviewData;
  readonly attendance: AttendanceOverviewData;
  readonly finance: FinanceOverviewData;
  readonly tasks: TaskOverviewData;
  readonly recentActivities: RecentActivityItem[];
}
