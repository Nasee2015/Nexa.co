import * as React from "react";
import { Calendar, CheckCircle2, ClipboardCheck, GraduationCap, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  ErrorState,
  LoadingState,
  PageHeader,
  StatusBadge,
  type DataTableColumn,
} from "@/components";
import { useAuth, useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import { DemoReportModal, LeaderboardCard } from "@/modules/crm";
import type { CrmDemoBookingRecord } from "@/types";
import { formatDate, formatPhoneNumber } from "@/utils";

export const DemoMentorDashboardPage: React.FC = () => {
  const { session } = useAuth();
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);

  const [todayIso] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [selectedDemo, setSelectedDemo] = React.useState<CrmDemoBookingRecord | null>(null);

  const todaysDemos = React.useMemo(
    () => roleOps.demos.filter((d) => d.scheduledDate === todayIso),
    [roleOps.demos, todayIso],
  );
  const upcomingDemos = React.useMemo(
    () => roleOps.demos.filter((d) => d.scheduledDate > todayIso && d.status === "Scheduled"),
    [roleOps.demos, todayIso],
  );
  const completedDemos = React.useMemo(
    () => roleOps.demos.filter((d) => d.status === "Attended" || d.status === "Completed"),
    [roleOps.demos],
  );

  const myPointsEntry = React.useMemo(
    () => roleOps.leaderboard.find((e) => e.userId === session?.userId) ?? null,
    [roleOps.leaderboard, session?.userId],
  );

  const myAdmissionsWonCount = React.useMemo(
    () =>
      roleOps.pointTransactions.filter(
        (tx) =>
          tx.pointCategory === "DemoMentor" &&
          tx.transactionType === "Earned" &&
          tx.status === "Approved" &&
          tx.mentorId === session?.userId,
      ).length,
    [roleOps.pointTransactions, session?.userId],
  );

  const myRank = React.useMemo(() => {
    const idx = roleOps.leaderboard.findIndex((e) => e.userId === session?.userId);
    return idx >= 0 ? `#${idx + 1}` : "Unranked";
  }, [roleOps.leaderboard, session?.userId]);

  const demoColumns: DataTableColumn<CrmDemoBookingRecord>[] = [
    {
      key: "studentName",
      header: "Demo Student",
      cell: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.studentName}</p>
          <p className="text-xs text-muted-foreground">Parent: {row.parentName || "—"}</p>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Parent Contact",
      cell: (row) => formatPhoneNumber(row.primaryPhone),
    },
    {
      key: "course",
      header: "Course",
      cell: (row) => row.courseInterested || "—",
    },
    {
      key: "schedule",
      header: "Demo Schedule",
      cell: (row) => `${formatDate(row.scheduledDate)} ${row.scheduledTime}`.trim(),
    },
    {
      key: "status",
      header: "Demo Status",
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "action",
      header: "Demo Report",
      cell: (row) => (
        <Button type="button" size="sm" variant="outline" onClick={() => setSelectedDemo(row)}>
          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {row.hasReport ? "Update Report" : "Submit Report"}
        </Button>
      ),
    },
  ];

  const kpis = [
    { label: "My Demo Students", value: roleOps.demos.length, icon: GraduationCap },
    { label: "Today's Demos", value: todaysDemos.length, icon: Calendar },
    { label: "Upcoming Demos", value: upcomingDemos.length, icon: Calendar },
    { label: "Completed Demos", value: completedDemos.length, icon: CheckCircle2 },
    { label: "Admissions Won from My Demos", value: myAdmissionsWonCount, icon: CheckCircle2 },
    { label: "My Demo Points", value: myPointsEntry?.demoMentorPoints ?? 0, icon: Trophy },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Demo Mentor Dashboard"
        description={`Assigned Demo Sessions & +10 Demo Conversion Points (${myRank} on Leaderboard)`}
        breadcrumbs={[
          { label: "Waytone ERP", href: "/" },
          { label: "Demo Mentor Dashboard" },
        ]}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link to="/crm/faqs">Course FAQs</Link>
          </Button>
        }
      />

      {error || roleOps.error ? (
        <ErrorState
          description={error ?? roleOps.error ?? undefined}
          onRetry={() => {
            refresh();
            roleOps.refresh();
          }}
        />
      ) : null}

      {isLoading ? <LoadingState label="Loading assigned demo schedule..." rows={4} /> : null}

      {!isLoading && !error ? (
        <>
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            {kpis.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.label}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                        <p className="mt-1 text-2xl font-bold text-foreground">{item.value}</p>
                      </div>
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-secondary text-primary">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </section>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">My Assigned Demo Schedule & Reports</CardTitle>
              <CardDescription>
                Shows strictly students assigned to you for demos. You earn +10 Demo Mentor points automatically once a student who attended your demo confirms Admission.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DataTable
                data={roleOps.demos}
                columns={demoColumns}
                getRowKey={(r) => r.demoId}
                pageSize={8}
                emptyTitle="No Demo Bookings Assigned"
                emptyDescription="Only students scheduled for your demo sessions appear here."
              />
            </CardContent>
          </Card>

          <LeaderboardCard
            entries={roleOps.leaderboard}
            currentUserId={session?.userId ?? null}
            title={`Staff Leaderboard · My Position: ${myRank}`}
          />
        </>
      ) : null}

      <DemoReportModal
        demo={selectedDemo}
        companyId={workspace.companyId}
        onOpenChange={(open) => {
          if (!open) setSelectedDemo(null);
        }}
        onSaved={() => roleOps.refresh()}
      />
    </div>
  );
};
