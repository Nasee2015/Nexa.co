import * as React from "react";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardList,
  History,
  Layers,
  Plus,
  ShieldAlert,
  UserCheck,
  UserX,
  XCircle,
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
  SelectField,
  StatusBadge,
  type DataTableColumn,
} from "@/components";
import { useAuth, useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import {
  CeoStaffComparisonCard,
  CrmActivityGraphCard,
  LeadDeleteApprovalCard,
  LeadFormModal,
  SourcePieChartCard,
} from "@/modules/crm";
import { fetchCrmLeadAssignments } from "@/services";
import type { CrmLeadRecord, CrmPointTransactionRecord } from "@/types";
import {
  computeCeoOverviewMetrics,
  computeCounsellorAdmissionLeaderboard,
  formatDateTime,
  getTodayIstIso,
  matchesLeadStatusFilter,
  resolveCeoPeriodBounds,
  WAYTONE_PIPELINE_STAGE_GROUPS,
  type CeoPeriodPreset,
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
  const [overviewPeriod, setOverviewPeriod] = React.useState<CeoPeriodPreset>("today");
  const [overviewStaffId, setOverviewStaffId] = React.useState<string>("all");
  const [leadAssignments, setLeadAssignments] = React.useState<
    Array<{ leadId: string; assignedTo: string; assignedAt: string }>
  >([]);

  const [todayIst] = React.useState(() => getTodayIstIso());

  React.useEffect(() => {
    if (!workspace.companyId) return;
    let cancelled = false;
    void fetchCrmLeadAssignments(workspace.companyId).then((rows) => {
      if (!cancelled) {
        setLeadAssignments(rows);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [workspace.companyId, workspace.leads.length]);

  const overviewBounds = React.useMemo(
    () => resolveCeoPeriodBounds(overviewPeriod, todayIst),
    [overviewPeriod, todayIst],
  );

  const overviewMetrics = React.useMemo(
    () =>
      computeCeoOverviewMetrics({
        startIso: overviewBounds.startIso,
        endIso: overviewBounds.endIso,
        staffId: overviewStaffId,
        leads: workspace.leads,
        assignments: leadAssignments,
        callLogs: roleOps.callLogs,
        demos: roleOps.demos,
        admissions: roleOps.admissions,
      }),
    [
      leadAssignments,
      overviewBounds.endIso,
      overviewBounds.startIso,
      overviewStaffId,
      roleOps.admissions,
      roleOps.callLogs,
      roleOps.demos,
      workspace.leads,
    ],
  );

  const staffSelectOptions = React.useMemo(() => {
    const active = roleOps.staffDirectory
      .filter((s) => s.accountStatus === "active" && s.role !== "ceo")
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    return [
      { value: "all", label: "All Staff" },
      ...active.map((s) => ({ value: s.userId, label: s.fullName })),
    ];
  }, [roleOps.staffDirectory]);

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
    const counts = new Map<string, number>();
    for (const group of WAYTONE_PIPELINE_STAGE_GROUPS) {
      for (const stage of group.stages) {
        counts.set(stage, 0);
      }
    }
    for (const lead of workspace.leads) {
      let matchedStage = "New Enquiry";
      for (const group of WAYTONE_PIPELINE_STAGE_GROUPS) {
        for (const stage of group.stages) {
          if (matchesLeadStatusFilter(lead, [stage])) {
            matchedStage = stage;
            break;
          }
        }
      }
      counts.set(matchedStage, (counts.get(matchedStage) ?? 0) + 1);
    }
    return counts;
  }, [workspace.leads]);

  const filteredBreakdownLeads = React.useMemo(() => {
    if (selectedStatusTone === "all") return workspace.leads;
    return workspace.leads.filter((lead) => matchesLeadStatusFilter(lead, [selectedStatusTone]));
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
    {
      label:
        overviewPeriod === "today" ? "Total Assigned Leads Today" : "Total Assigned Leads",
      value: overviewMetrics.totalAssignedLeads,
      icon: UserCheck,
    },
    {
      label:
        overviewPeriod === "today" ? "Total Unassigned Leads Today" : "Total Unassigned Leads",
      value: overviewMetrics.totalUnassignedLeads,
      icon: UserX,
    },
    { label: "Demo Converted", value: overviewMetrics.demoConverted, icon: ClipboardList },
    { label: "Processing Stage Data", value: overviewMetrics.processingStageCount, icon: Layers },
    { label: "Dead Stage Data", value: overviewMetrics.deadStageCount, icon: XCircle },
    { label: "Admission Converted", value: overviewMetrics.admissionConverted, icon: CheckCircle2 },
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
            aria-label="CEO Overview Filters and KPIs"
            className="space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-white px-3 py-2">
              <div
                role="group"
                aria-label="CEO KPI period"
                className="flex flex-wrap items-center gap-1.5"
              >
                {(
                  [
                    { key: "today", label: "Today" },
                    { key: "week", label: "Week" },
                    { key: "month", label: "Month" },
                    { key: "year", label: "Year" },
                  ] as const
                ).map((tab) => (
                  <Button
                    key={tab.key}
                    type="button"
                    size="sm"
                    variant={overviewPeriod === tab.key ? "default" : "outline"}
                    onClick={() => setOverviewPeriod(tab.key)}
                    className="h-8 px-3 text-xs"
                  >
                    {tab.label}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground">Select Staff:</span>
                <div className="w-52">
                  <SelectField
                    value={overviewStaffId}
                    onChange={setOverviewStaffId}
                    options={staffSelectOptions}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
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
            </div>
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

          <CeoStaffComparisonCard
            staffDirectory={roleOps.staffDirectory}
            leads={workspace.leads}
            callLogs={roleOps.callLogs}
            demos={roleOps.demos}
            admissions={roleOps.admissions}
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
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedStatusTone("all")}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    selectedStatusTone === "all"
                      ? "border-primary bg-blue-50 text-primary"
                      : "border-border bg-secondary/40 text-foreground hover:bg-secondary/70"
                  }`}
                >
                  All Leads ({workspace.leads.length})
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
                {WAYTONE_PIPELINE_STAGE_GROUPS.map((group) => (
                  <div
                    key={group.key}
                    className="space-y-1.5 rounded-lg border border-border bg-secondary/30 p-2.5"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                      {group.label} Stage
                    </p>
                    <div className="space-y-1.5">
                      {group.stages.map((stageName) => {
                        const isSelected = selectedStatusTone === stageName;
                        const count = leadStatusBreakdown.get(stageName) ?? 0;
                        return (
                          <button
                            key={stageName}
                            type="button"
                            onClick={() => setSelectedStatusTone(stageName)}
                            className={`flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors ${
                              isSelected
                                ? "border-primary bg-blue-50 font-semibold text-primary"
                                : "border-border bg-white text-foreground hover:bg-secondary/50"
                            }`}
                          >
                            <span className="truncate">{stageName}</span>
                            <span className="ml-2 font-bold tabular-nums">{count}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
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
