import * as React from "react";
import { Award, CalendarCheck, UserPlus } from "lucide-react";
import type { DashboardSnapshot } from "@/types";
import { MetricBreakdownCard } from "./MetricBreakdownCard";

export interface DashboardSectionsGridProps {
  snapshot: DashboardSnapshot;
}

export const DashboardSectionsGrid: React.FC<DashboardSectionsGridProps> = ({
  snapshot,
}) => {
  const { hasDatabaseTables, admissions, demos, team } = snapshot;

  return (
    <section
      aria-label="CRM Operational Overview Sections"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
    >
      {/* A. Enquiry & Pipeline Overview */}
      <MetricBreakdownCard
        title="Enquiry & Pipeline Overview"
        description="Lead progression across Waytone CRM stages"
        icon={UserPlus}
        hasDatabaseTables={hasDatabaseTables}
        actionPath="/crm"
        metrics={[
          { label: "New Enquiries", value: admissions.newEnquiries },
          { label: "Contacted", value: admissions.contacted },
          { label: "Interested", value: admissions.interested },
          { label: "Demo Booked", value: admissions.demoBooked },
          { label: "Converted Leads", value: admissions.admissionCompleted },
        ]}
      />

      {/* B. Demo Tracking Overview */}
      <MetricBreakdownCard
        title="Demo Tracking Overview"
        description="Scheduled demos, sessions conducted, and submitted reports"
        icon={CalendarCheck}
        hasDatabaseTables={hasDatabaseTables}
        actionPath="/crm/demo-bookings"
        metrics={[
          { label: "Scheduled Demos", value: demos.scheduledDemos },
          { label: "Attended / Completed", value: demos.attendedCompleted },
          { label: "No Show / Cancelled", value: demos.noShowCancelled },
          { label: "Reports Submitted", value: demos.reportsSubmitted },
        ]}
      />

      {/* C. Staff Performance & Points Overview */}
      <MetricBreakdownCard
        title="Staff Performance & Activity"
        description="Active CRM staff, calls logged, and points overview"
        icon={Award}
        hasDatabaseTables={hasDatabaseTables}
        actionPath="/dashboard/ceo"
        metrics={[
          { label: "Active Staff", value: team.activeStaff },
          { label: "Calls Logged", value: team.callsLogged },
          { label: "Follow-ups Completed", value: team.completedFollowups },
          { label: "Approved Points", value: team.approvedPoints },
        ]}
      />
    </section>
  );
};
