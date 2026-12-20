import * as React from "react";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardList,
  History,
  Layers,
  PhoneCall,
  Plus,
  ShieldAlert,
} from "lucide-react";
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
  StatusBadge,
  type DataTableColumn,
} from "@/components";
import { useAuth, useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import {
  CrmActivityGraphCard,
  LeadDeleteApprovalCard,
  LeadFormModal,
  SourcePieChartCard,
} from "@/modules/crm";
import type { CrmLeadRecord, CrmPointTransactionRecord } from "@/types";
import {
  computeCounsellorAdmissionLeaderboard,
  formatDateTime,
  getTodayIstIso,
  resolveCompactCardAppearance,
  toIstDateIso,
} from "@/utils";

export type CeoDashboardSection =
  | "overview"
  | "lead-status"
  | "delete-approvals"
  | "audit-ledger"
  | "activity-history";

export interface CeoDashboardPageProps {
  readonly section?: CeoDashboardSection;
}

const SECTION_META: Record<
  CeoDashboardSection,
  { readonly title: string; readonly subtitle: string }
> = {
  overview: {
    title: "CEO Dashboard",
    subtitle: "Compact Executive CRM Overview — Today Activity, Sources & Counsellor Points",
  },
  "lead-status": {
    title: "Lead Status Breakdown",
    subtitle: "Exact status classification across all CRM leads (1 lead = 1 active status)",
  },
  "delete-approvals": {
    title: "Lead Deletion Approvals",
    subtitle: "Review deletion requests and permanently remove approved leads",
  },
  "audit-ledger": {
    title: "Audit Point Ledger (Counsellor & Demo Mentor)",
    subtitle: "System-generated point awards and reversals across all roles",
  },
  "activity-history": {
    title: "Complete CRM Activity History",
    subtitle: "Chronological audit trail across lead creation, stage changes, and admissions",
  },
};

export const CeoDashboardPage: React.FC<CeoDashboardPageProps> = ({
  section = "overview",
}) => {
  const { session } = useAuth();
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);
  const [isAddOpen, setIsAddOpen] = React.useState(false);
  const [selectedStatusTone, setSelectedStatusTone] = React.useState<string>("all");

  const [todayIst] = React.useState(() => getTodayIstIso());

  const todayCallCount = React.useMemo(
    () =>
      new Set(
        roleOps.callLogs
          .filter((c) => toIstDateIso(c.interactionDate) === todayIst)
          .map((c) => c.leadId),
      ).size,
    [roleOps.callLogs, todayIst],
  );

  const todayFollowupCount = React.useMemo(() => {
    const ids = new Set<string>();
    for (const f of workspace.followups) {
      if (toIstDateIso(f.createdAt) === todayIst || toIstDateIso(f.scheduledDate) === todayIst) {
        ids.add(f.leadId);
      }
    }
    for (const l of workspace.leads) {
      const stageLower = l.stageName.trim().toLowerCase();
      if (
        (stageLower === "follow-up" || stageLower === "followup") &&
        toIstDateIso(l.updatedAt) === todayIst
      ) {
        ids.add(l.id);
      }
    }
    return ids.size;
  }, [workspace.followups, workspace.leads, todayIst]);

  const todayDemoCount = React.useMemo(() => {
    const ids = new Set<string>();
    for (const d of roleOps.demos) {
      if (toIstDateIso(d.assignedDate || d.scheduledDate) === todayIst) {
        ids.add(d.leadId);
      }
    }
    for (const l of workspace.leads) {
      const stageLower = l.stageName.trim().toLowerCase();
      if (
        (stageLower === "demo booked" ||
          stageLower === "demo scheduled" ||
          stageLower === "demo completed" ||
          stageLower === "to demo") &&
        toIstDateIso(l.updatedAt) === todayIst
      ) {
        ids.add(l.id);
      }
    }
    return ids.size;
  }, [roleOps.demos, workspace.leads, todayIst]);

  const todayAdmissionCount = React.useMemo(() => {
    const ids = new Set<string>();
    for (const a of roleOps.admissions) {
      if (toIstDateIso(a.confirmedAt || a.paymentDate) === todayIst) {
        ids.add(a.leadId);
      }
    }
    for (const l of workspace.leads) {
      const stageLower = l.stageName.trim().toLowerCase();
      const statusLower = l.status.trim().toLowerCase();
      if (
        (statusLower === "converted" || statusLower === "won" || stageLower === "admission") &&
        toIstDateIso(l.updatedAt) === todayIst
      ) {
        ids.add(l.id);
      }
    }
    return ids.size;
  }, [roleOps.admissions, workspace.leads, todayIst]);

  const pendingDeleteCount = React.useMemo(
    () => roleOps.leadDeleteRequests.filter((r) => r.status === "Pending").length,
    [roleOps.leadDeleteRequests],
  );

  const counsellorLeaderboard = React.useMemo(
    () =>
      computeCounsellorAdmissionLeaderboard(
        roleOps.staffDirectory,
        workspace.leads,
        roleOps.admissions,
      ),
    [roleOps.staffDirectory, workspace.leads, roleOps.admissions],
  );

  const leadStatusBreakdown = React.useMemo(() => {
    const counts = {
      new_enquiry: 0,
      contacted: 0,
      interested: 0,
      demo: 0,
      followup: 0,
      call_not_connected_or_busy: 0,
      admission: 0,
      lost: 0,
    };
    for (const lead of workspace.leads) {
      const { tone } = resolveCompactCardAppearance(lead);
      if (tone === "followup") counts.followup += 1;
      else if (tone === "lost") counts.lost += 1;
      else if (tone === "admission") counts.admission += 1;
      else if (tone === "demo") counts.demo += 1;
      else if (tone === "call_not_connected" || tone === "busy") {
        counts.call_not_connected_or_busy += 1;
      } else if (tone === "interested") counts.interested += 1;
      else if (tone === "contacted") counts.contacted += 1;
      else counts.new_enquiry += 1;
    }
    return counts;
  }, [workspace.leads]);

  const filteredBreakdownLeads = React.useMemo(() => {
    if (selectedStatusTone === "all") return workspace.leads;
    return workspace.leads.filter((lead) => {
      const { tone } = resolveCompactCardAppearance(lead);
      if (selectedStatusTone === "call_not_connected_or_busy") {
        return tone === "call_not_connected" || tone === "busy";
      }
      return tone === selectedStatusTone;
    });
  }, [workspace.leads, selectedStatusTone]);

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
    {
      key: "points",
      header: "Points",
      cell: (r) => <span className="font-semibold">{r.points}</span>,
    },
    { key: "reason", header: "Reason", cell: (r) => r.reason },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
    { key: "createdAt", header: "Logged At", cell: (r) => formatDateTime(r.createdAt) },
  ];

  const leadBreakdownColumns: DataTableColumn<CrmLeadRecord>[] = [
    {
      key: "leadName",
      header: "Student / Parent",
      cell: (r) => (
        <Link to={`/crm/leads/${r.id}`} className="font-medium text-primary hover:underline">
          {r.studentName || r.parentName || r.primaryPhone}
        </Link>
      ),
    },
    { key: "primaryPhone", header: "Phone", cell: (r) => r.primaryPhone },
    { key: "stageName", header: "Stage", cell: (r) => <StatusBadge status={r.stageName} /> },
    { key: "sourceName", header: "Source", cell: (r) => r.sourceName || "—" },
    { key: "assignedToName", header: "Counsellor", cell: (r) => r.assignedToName || "Unassigned" },
    { key: "updatedAt", header: "Updated", cell: (r) => formatDateTime(r.updatedAt) },
  ];

  const kpis = [
    { label: "Today Total Call", value: todayCallCount, icon: PhoneCall },
    { label: "Follow-up Converted", value: todayFollowupCount, icon: Layers },
    { label: "Demo Converted", value: todayDemoCount, icon: ClipboardList },
    { label: "Admission Converted", value: todayAdmissionCount, icon: CheckCircle2 },
  ];

  const meta = SECTION_META[section];

  return (
    <div className="space-y-3">
      <PageHeader
        title={meta.title}
        description={
          section === "overview"
            ? `${meta.subtitle} — ${session?.fullName ?? "Waytone CEO"}`
            : meta.subtitle
        }
        breadcrumbs={
          section === "overview"
            ? [{ label: "Waytone ERP", href: "/" }, { label: "CEO Dashboard" }]
            : [
                { label: "Waytone ERP", href: "/" },
                { label: "CEO Dashboard", href: "/dashboard/ceo" },
                { label: meta.title },
              ]
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {section !== "overview" ? (
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link to="/dashboard/ceo">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Back to CEO Dashboard
                </Link>
              </Button>
            ) : null}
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
      {isLoading ? <LoadingState label="Loading CEO analytics..." rows={4} /> : null}

      {!isLoading && !error && section === "overview" ? (
        <>
          <section
            aria-label="CEO Summary KPIs"
            className="grid grid-cols-2 gap-2.5 lg:grid-cols-4"
          >
            {kpis.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.label} className="shadow-2xs">
                  <CardContent className="px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-medium text-muted-foreground">
                          {item.label}
                        </p>
                        <p className="text-xl font-bold leading-tight text-foreground tabular-nums">
                          {item.value}
                        </p>
                      </div>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-primary">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </section>

          <section
            aria-label="CEO Quick Sub-Pages"
            className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5"
          >
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link to="/ceo/lead-status">
                <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Lead Status Breakdown ({workspace.metrics.totalLeads})
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link to="/ceo/delete-approvals">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                Lead Deletion Approvals
                {pendingDeleteCount > 0 ? (
                  <Badge variant="destructive" className="ml-0.5 px-1.5 py-0 text-[10px]">
                    {pendingDeleteCount}
                  </Badge>
                ) : null}
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link to="/ceo/audit-ledger">
                <Award className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Audit Point Ledger
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link to="/ceo/activity-history">
                <History className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Complete CRM Activity History
              </Link>
            </Button>
          </section>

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
            <SourcePieChartCard leads={workspace.leads} sources={workspace.sources} />

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Award className="h-4 w-4 text-primary" aria-hidden="true" />
                  Academic Counsellor Leading Points
                </CardTitle>
                <CardDescription className="text-xs">
                  Admission-based ranking for Academic Counsellors only (1 Admission = 10 Points).
                </CardDescription>
              </CardHeader>
              <CardContent>
                {counsellorLeaderboard.length === 0 ? (
                  <EmptyState
                    title="No Academic Counsellors Found"
                    description="Active Academic Counsellor staff accounts will be ranked here."
                    className="py-6"
                  />
                ) : (
                  <div className="divide-y divide-border rounded-lg border border-border bg-secondary/40">
                    {counsellorLeaderboard.map((row) => (
                      <div
                        key={row.userId}
                        className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-foreground border border-border">
                            {row.rank}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">{row.fullName}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {row.admissionsCount} Admission{row.admissionsCount === 1 ? "" : "s"}
                            </p>
                          </div>
                        </div>
                        <Badge variant="info" className="shrink-0 tabular-nums">
                          {row.points} pts
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}

      {!isLoading && !error && section === "lead-status" ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Exact Lead Status Breakdown ({workspace.metrics.totalLeads} Leads)
              </CardTitle>
              <CardDescription className="text-xs">
                Click any status card below to filter the lead list. 1 lead = 1 active status.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-9">
              {[
                { key: "all", label: "All Leads", value: workspace.leads.length },
                { key: "new_enquiry", label: "New Enquiry", value: leadStatusBreakdown.new_enquiry },
                { key: "contacted", label: "Contacted", value: leadStatusBreakdown.contacted },
                { key: "interested", label: "Interested", value: leadStatusBreakdown.interested },
                { key: "demo", label: "Demo", value: leadStatusBreakdown.demo },
                { key: "followup", label: "Follow-up", value: leadStatusBreakdown.followup },
                {
                  key: "call_not_connected_or_busy",
                  label: "Not Connected / Busy",
                  value: leadStatusBreakdown.call_not_connected_or_busy,
                },
                { key: "admission", label: "Admission", value: leadStatusBreakdown.admission },
                { key: "lost", label: "Lost", value: leadStatusBreakdown.lost },
              ].map((b) => {
                const isSelected = selectedStatusTone === b.key;
                return (
                  <button
                    key={b.key}
                    type="button"
                    onClick={() => setSelectedStatusTone(b.key)}
                    className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                      isSelected
                        ? "border-primary bg-blue-50"
                        : "border-border bg-secondary/40 hover:bg-secondary/70"
                    }`}
                  >
                    <p
                      className="truncate text-[11px] font-medium text-muted-foreground"
                      title={b.label}
                    >
                      {b.label}
                    </p>
                    <p className="mt-0.5 text-lg font-bold text-foreground tabular-nums">
                      {b.value}
                    </p>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">
                Matching Leads ({filteredBreakdownLeads.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <DataTable
                data={filteredBreakdownLeads}
                columns={leadBreakdownColumns}
                getRowKey={(r) => r.id}
                pageSize={10}
                emptyTitle="No Matching Leads"
                emptyDescription="No leads match the selected status filter."
              />
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!isLoading && !error && section === "delete-approvals" ? (
        <LeadDeleteApprovalCard
          companyId={workspace.companyId}
          requests={roleOps.leadDeleteRequests}
          onUpdated={() => {
            refresh();
            roleOps.refresh();
          }}
        />
      ) : null}

      {!isLoading && !error && section === "audit-ledger" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Audit Point Ledger (Counsellor & Demo Mentor)
            </CardTitle>
            <CardDescription>
              System-generated point transactions and reversals across all Waytone roles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DataTable
              data={roleOps.pointTransactions}
              columns={pointColumns}
              getRowKey={(r) => r.id}
              pageSize={12}
              emptyTitle="No Point Transactions Yet"
              emptyDescription="Automatic point awards and reversals appear here."
            />
          </CardContent>
        </Card>
      ) : null}

      {!isLoading && !error && section === "activity-history" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Complete CRM Activity History</CardTitle>
            <CardDescription>
              Latest audit events across lead creation, stage moves, and conversions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {workspace.metrics.recentActivities.length === 0 ? (
              <EmptyState title="No Activity History" description="CRM actions will appear here." />
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border bg-secondary/60">
                {workspace.metrics.recentActivities.map((act) => (
                  <li
                    key={act.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"
                  >
                    <span className="capitalize text-foreground">{act.description}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatDateTime(act.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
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
