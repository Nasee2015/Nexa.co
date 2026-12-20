import * as React from "react";
import { CheckCircle2, Layers, PhoneCall, Plus, Trophy, Users } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ProgressIndicator,
  StatusBadge,
  type DataTableColumn,
} from "@/components";
import { useAuth, useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import {
  CrmActivityGraphCard,
  CrmReportsSection,
  LeaderboardCard,
  LeadDeleteApprovalCard,
  LeadFormModal,
} from "@/modules/crm";
import type { CrmPointTransactionRecord } from "@/types";
import { formatDateTime, resolveCompactCardAppearance } from "@/utils";

export const CeoDashboardPage: React.FC = () => {
  const { session } = useAuth();
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);
  const [isAddOpen, setIsAddOpen] = React.useState(false);

  const overallPoints = React.useMemo(
    () => roleOps.leaderboard.reduce((sum, entry) => sum + entry.totalPoints, 0),
    [roleOps.leaderboard],
  );

  const uniqueFollowupLeadCount = React.useMemo(
    () => new Set(workspace.followups.map((f) => f.leadId)).size,
    [workspace.followups],
  );

  const leadStatusBreakdown = React.useMemo(() => {
    const counts = {
      newEnquiry: 0,
      contacted: 0,
      interested: 0,
      demo: 0,
      followup: 0,
      callNotConnectedOrBusy: 0,
      admission: 0,
      lost: 0,
    };
    for (const lead of workspace.leads) {
      const { tone } = resolveCompactCardAppearance(lead);
      if (tone === "followup") counts.followup += 1;
      else if (tone === "lost") counts.lost += 1;
      else if (tone === "admission") counts.admission += 1;
      else if (tone === "demo") counts.demo += 1;
      else if (tone === "call_not_connected" || tone === "busy") counts.callNotConnectedOrBusy += 1;
      else if (tone === "interested") counts.interested += 1;
      else if (tone === "contacted") counts.contacted += 1;
      else counts.newEnquiry += 1;
    }
    return counts;
  }, [workspace.leads]);

  const staffCallMap = React.useMemo(
    () => new Map(roleOps.callStats.staffCallCounts.map((item) => [item.employeeId, item])),
    [roleOps.callStats.staffCallCounts],
  );

  const pointColumns: DataTableColumn<CrmPointTransactionRecord>[] = [
    { key: "staffName", header: "Staff", cell: (r) => r.staffName },
    {
      key: "pointCategory",
      header: "Rule Group",
      cell: (r) => (
        <Badge variant={r.pointCategory === "DemoMentor" ? "info" : "secondary"}>
          {r.pointCategory}
        </Badge>
      ),
    },
    { key: "points", header: "Points", cell: (r) => <span className="font-semibold">{r.points}</span> },
    { key: "reason", header: "Reason", cell: (r) => r.reason },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
    { key: "createdAt", header: "Logged At", cell: (r) => formatDateTime(r.createdAt) },
  ];

  const kpis = [
    { label: "Total Leads", value: workspace.metrics.totalLeads, icon: Users },
    { label: "Total Admissions", value: workspace.metrics.admissionsConverted, icon: CheckCircle2 },
    { label: "Total Calls", value: roleOps.callStats.totalCalls, icon: PhoneCall },
    { label: "Total Follow-ups", value: uniqueFollowupLeadCount, icon: Layers },
    { label: "Total Demo Bookings", value: roleOps.demos.length, icon: Layers },
    { label: "Overall Points", value: overallPoints, icon: Trophy },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="CEO Dashboard"
        description={`Executive CRM Overview — ${session?.fullName ?? "Waytone CEO"}`}
        breadcrumbs={[
          { label: "Waytone ERP", href: "/" },
          { label: "CEO Dashboard" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/admin/users">Manage Staff Users</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/crm/leads">View All Leads</Link>
            </Button>
            <Button type="button" size="sm" onClick={() => setIsAddOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add New Lead
            </Button>
          </div>
        }
      />

      {error ? <ErrorState description={error} onRetry={refresh} /> : null}
      {isLoading ? <LoadingState label="Loading CEO analytics..." rows={5} /> : null}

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
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Exact Lead Status Breakdown ({workspace.metrics.totalLeads} Leads)
              </CardTitle>
              <CardDescription className="text-xs">
                1 lead = 1 current status (re-follow-ups are never counted separately so every status adds up cleanly to Total Leads).
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
              {[
                { label: "New Enquiry", value: leadStatusBreakdown.newEnquiry },
                { label: "Contacted", value: leadStatusBreakdown.contacted },
                { label: "Interested", value: leadStatusBreakdown.interested },
                { label: "Demo", value: leadStatusBreakdown.demo },
                { label: "Follow-up", value: leadStatusBreakdown.followup },
                { label: "Call Not Connected / Busy", value: leadStatusBreakdown.callNotConnectedOrBusy },
                { label: "Admission", value: leadStatusBreakdown.admission },
                { label: "Lost", value: leadStatusBreakdown.lost },
              ].map((b) => (
                <div key={b.label} className="rounded-lg border border-border bg-secondary/40 px-3 py-2">
                  <p className="truncate text-[11px] font-medium text-muted-foreground" title={b.label}>
                    {b.label}
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-foreground tabular-nums">{b.value}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <LeadDeleteApprovalCard
            companyId={workspace.companyId}
            requests={roleOps.leadDeleteRequests}
            onUpdated={() => {
              refresh();
              roleOps.refresh();
            }}
          />

          <CrmActivityGraphCard
            title="CEO Activity Graph — Calls Connected, Demos, Admissions & Follow-ups"
            description="Switch between Demo, Admission, Call Connected, and Follow-up metrics filtered by Employee, Date, or Month."
            leads={workspace.leads}
            followups={workspace.followups}
            callLogs={roleOps.callLogs}
            demos={roleOps.demos}
            admissions={roleOps.admissions}
            employees={workspace.employees}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Staff Performance Comparison</CardTitle>
                <CardDescription>
                  Calls connected, assigned leads, and confirmed admission conversions per staff member.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {workspace.metrics.employeePerformance.length === 0 ? (
                  <EmptyState
                    title="No Staff Performance Data"
                    description="Performance comparison populates once staff handle leads and calls."
                  />
                ) : (
                  <div className="space-y-3">
                    {workspace.metrics.employeePerformance.map((emp) => {
                      const calls = staffCallMap.get(emp.employeeId);
                      return (
                        <div key={emp.employeeId} className="space-y-1.5 rounded-lg border border-border bg-secondary/60 p-3">
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span className="text-foreground">{emp.employeeName}</span>
                            <span className="text-muted-foreground">
                              {emp.convertedLeads}/{emp.totalLeads} converted · {calls?.connectedCalls ?? 0} connected calls
                            </span>
                          </div>
                          <ProgressIndicator value={emp.conversionRate} label="Conversion Rate" />
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <LeaderboardCard
              entries={roleOps.leaderboard}
              currentUserId={session?.userId ?? null}
            />
          </div>

          <CrmReportsSection
            companyId={workspace.companyId}
            leads={workspace.leads}
            followups={workspace.followups}
            metrics={workspace.metrics}
            sources={workspace.sources}
          />

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Audit Point Ledger (Counsellor & Demo Mentor)</CardTitle>
              <CardDescription>
                System-generated point transactions and reversals across all Waytone roles.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DataTable
                data={roleOps.pointTransactions}
                columns={pointColumns}
                getRowKey={(r) => r.id}
                pageSize={6}
                emptyTitle="No Point Transactions Yet"
                emptyDescription="Automatic point awards and reversals appear here."
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Complete CRM Activity History</CardTitle>
              <CardDescription>Latest audit events across lead creation, stage moves, and conversions.</CardDescription>
            </CardHeader>
            <CardContent>
              {workspace.metrics.recentActivities.length === 0 ? (
                <EmptyState title="No Activity History" description="CRM actions will appear here." />
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border bg-secondary/60">
                  {workspace.metrics.recentActivities.map((act) => (
                    <li key={act.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                      <span className="capitalize text-foreground">{act.description}</span>
                      <span className="text-xs text-muted-foreground">{formatDateTime(act.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      <LeadFormModal
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        mode="add"
        companyId={workspace.companyId}
        existingLeads={workspace.leads}
        stages={workspace.stages}
        sources={workspace.sources}
        employees={workspace.employees}
        courses={workspace.courses}
        onSaved={() => {
          refresh();
          roleOps.refresh();
        }}
      />
    </div>
  );
};
