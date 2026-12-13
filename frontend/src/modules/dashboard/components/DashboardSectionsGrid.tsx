import * as React from "react";
import {
  CheckSquare,
  Clock,
  GraduationCap,
  Layers,
  UserPlus,
  Wallet,
} from "lucide-react";
import { EmptyState } from "@/components";
import type { DashboardSnapshot } from "@/types";
import { MetricBreakdownCard } from "./MetricBreakdownCard";

export interface DashboardSectionsGridProps {
  snapshot: DashboardSnapshot;
}

export const DashboardSectionsGrid: React.FC<DashboardSectionsGridProps> = ({
  snapshot,
}) => {
  const {
    hasDatabaseTables,
    admissions,
    students,
    batches,
    attendance,
    finance,
    tasks,
  } = snapshot;

  return (
    <section
      aria-label="Operational Overview Sections"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
    >
      {/* A. Admission Overview */}
      <MetricBreakdownCard
        title="Admission Overview"
        description="Enquiry funnel progression across admission stages"
        icon={UserPlus}
        hasDatabaseTables={hasDatabaseTables}
        actionPath="/admissions"
        metrics={[
          { label: "New Enquiries", value: admissions.newEnquiries },
          { label: "Contacted", value: admissions.contacted },
          { label: "Interested", value: admissions.interested },
          { label: "Demo Booked", value: admissions.demoBooked },
          { label: "Admission Completed", value: admissions.admissionCompleted },
        ]}
      />

      {/* B. Student Overview */}
      <MetricBreakdownCard
        title="Student Overview"
        description="Enrollment distribution and course breakdown"
        icon={GraduationCap}
        hasDatabaseTables={hasDatabaseTables}
        actionPath="/students"
        metrics={[
          { label: "Total Students", value: students.totalStudents },
          { label: "Active Students", value: students.activeStudents },
          { label: "Inactive Students", value: students.inactiveStudents },
        ]}
        footerSlot={
          <div className="space-y-2 rounded-lg border border-border/80 bg-background/60 p-3">
            <div className="text-xs font-semibold text-foreground">
              Course-wise Student Count
            </div>
            {students.courseWiseCounts.length > 0 ? (
              <div className="space-y-1.5">
                {students.courseWiseCounts.map((item) => (
                  <div
                    key={item.courseName}
                    className="flex items-center justify-between text-xs text-muted-foreground"
                  >
                    <span>{item.courseName}</span>
                    <span className="font-semibold text-foreground">{item.count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No Data"
                description="Course-wise student breakdown will appear once courses and enrollments exist."
                className="py-4"
              />
            )}
          </div>
        }
      />

      {/* C. Batch Overview */}
      <MetricBreakdownCard
        title="Batch Overview"
        description="Cohort capacity and batch lifecycle indicators"
        icon={Layers}
        hasDatabaseTables={hasDatabaseTables}
        actionPath="/batches"
        metrics={[
          { label: "Active Batches", value: batches.activeBatches },
          { label: "Upcoming Batches", value: batches.upcomingBatches },
          { label: "Completed Batches", value: batches.completedBatches },
          { label: "Available Seats", value: batches.availableSeats },
        ]}
      />

      {/* D. Attendance Overview */}
      <MetricBreakdownCard
        title="Attendance Overview"
        description="Daily attendance status across sessions"
        icon={Clock}
        hasDatabaseTables={hasDatabaseTables}
        actionPath="/hr-attendance"
        metrics={[
          { label: "Present Today", value: attendance.presentToday },
          { label: "Absent Today", value: attendance.absentToday },
          { label: "On Leave", value: attendance.onLeave },
          {
            label: "Attendance Percentage",
            value:
              attendance.attendancePercentage === null
                ? "0%"
                : `${attendance.attendancePercentage}%`,
            statusText:
              attendance.attendancePercentage === null ? "No Data" : undefined,
          },
        ]}
      />

      {/* E. Finance Overview */}
      <MetricBreakdownCard
        title="Finance Overview"
        description="Fee collections, receivables, income and expenses"
        icon={Wallet}
        hasDatabaseTables={hasDatabaseTables}
        actionPath="/finance"
        metrics={[
          {
            label: "Total Fee Collection",
            value: finance.totalFeeCollection.toLocaleString("en-IN"),
          },
          {
            label: "Pending Fees",
            value: finance.pendingFees.toLocaleString("en-IN"),
          },
          {
            label: "Monthly Income",
            value: finance.monthlyIncome.toLocaleString("en-IN"),
          },
          {
            label: "Monthly Expenses",
            value: finance.monthlyExpenses.toLocaleString("en-IN"),
          },
        ]}
      />

      {/* F. Task Overview */}
      <MetricBreakdownCard
        title="Task Overview"
        description="Operational execution and deadline status"
        icon={CheckSquare}
        hasDatabaseTables={hasDatabaseTables}
        actionPath="/tasks"
        metrics={[
          { label: "Pending Tasks", value: tasks.pendingTasks },
          { label: "In Progress", value: tasks.inProgress },
          { label: "Completed", value: tasks.completed },
          { label: "Overdue", value: tasks.overdue },
        ]}
      />
    </section>
  );
};
