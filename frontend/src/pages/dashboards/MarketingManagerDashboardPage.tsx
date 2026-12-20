import * as React from "react";
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Clock,
  Layers,
  PhoneCall,
  Plus,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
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
  Input,
  LoadingState,
  PageHeader,
  PriorityBadge,
  ProgressIndicator,
  StatusBadge,
  type DataTableColumn,
} from "@/components";
import {
  toast,
  useMarketingHeadData,
  type CallTrendBucket,
  type StaffComparisonRow,
} from "@/hooks";
import {
  CounsellorDetailModal,
  CrmActivityGraphCard,
  LeaderboardCard,
  LeadDeleteRequestModal,
  LeadFormModal,
  MultiCounsellorAssignModal,
  SourcePerformanceCard,
  WorkAssignmentModal,
} from "@/modules/crm";
import { updateCrmWorkAssignmentStatus } from "@/services";
import type {
  CrmCallLogRecord,
  CrmFollowupItem,
  CrmLeadRecord,
  CrmWorkAssignmentRecord,
  MarketingDateFilterPreset,
} from "@/types";
import { formatDate, formatDateTime, formatPhoneNumber, normalizeErrorMessage } from "@/utils";

export type MarketingHeadSection =
  | "overview"
  | "team"
  | "leads"
  | "lead-assignment"
  | "work-assignments"
  | "calls"
  | "follow-ups"
  | "reports"
  | "staff-comparison"
  | "leaderboard"
  | "profile";

export interface MarketingManagerDashboardPageProps {
  section?: MarketingHeadSection;
}

const DATE_PRESETS: Array<{ key: MarketingDateFilterPreset; label: string }> = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this_week", label: "This Week" },
  { key: "this_month", label: "This Month" },
  { key: "custom", label: "Custom Date Range" },
];

const SECTION_META: Record<MarketingHeadSection, { title: string; subtitle: string }> = {
  overview: {
    title: "Marketing Head Dashboard",
    subtitle:
      "Real-time sales team overview, lead pipeline, call tracking, work assignments, and conversion performance.",
  },
  team: {
    title: "Sales Team Management",
    subtitle: "Monitor Academic Counsellors assigned to your team and compare individual KPIs.",
  },
  leads: {
    title: "Team CRM Leads",
    subtitle: "Add new enquiries, track statuses, and inspect lead activity history within your team.",
  },
  "lead-assignment": {
    title: "Multi-Counsellor Lead Assignment",
    subtitle: "Assign a primary counsellor and multiple supporting counsellors to team enquiries.",
  },
  "work-assignments": {
    title: "Work Assignment",
    subtitle: "Create tasks for individual or multiple counsellors, set priorities, and review completion.",
  },
  calls: {
    title: "Call Tracking",
    subtitle: "Review real call logs, connected outcomes, and daily/weekly/monthly call trends.",
  },
  "follow-ups": {
    title: "Team Follow-ups",
    subtitle: "Track scheduled, overdue, and completed counsellor follow-up actions.",
  },
  reports: {
    title: "Performance Reports",
    subtitle: "Analyze daily/weekly/monthly call volume, conversion rate, demo booking, and completion metrics.",
  },
  "staff-comparison": {
    title: "Staff Comparison",
    subtitle: "Side-by-side comparison across leads, calls, follow-ups, demos, admissions, and points.",
  },
  leaderboard: {
    title: "Points & Leaderboard",
    subtitle: "Read-only point rankings and team recognition earned from verified CRM actions.",
  },
  profile: {
    title: "My Profile & Role Scope",
    subtitle: "Verified Supabase identity, assigned team boundaries, and access permissions.",
  },
};

const CallTrendChart: React.FC<{ title: string; subtitle: string; buckets: CallTrendBucket[] }> = ({
  title,
  subtitle,
  buckets,
}) => {
  const maxCalls = Math.max(1, ...buckets.map((b) => b.totalCalls));

  return (
    <Card className="border-border bg-card shadow-xs">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription className="text-xs">{subtitle}</CardDescription>
      </CardHeader>
      <CardContent>
        {buckets.length === 0 ? (
          <EmptyState
            title="No Call Records"
            description="Call logs appear automatically as counsellors log outreach calls."
          />
        ) : (
          <div className="space-y-3">
            {buckets.map((bucket) => {
              const totalPct = Math.round((bucket.totalCalls / maxCalls) * 100);
              const connPct =
                bucket.totalCalls > 0
                  ? Math.round((bucket.connectedCalls / bucket.totalCalls) * 100)
                  : 0;
              return (
                <div key={bucket.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">{bucket.label}</span>
                    <span className="text-muted-foreground">
                      {bucket.totalCalls} calls · {bucket.connectedCalls} connected ({connPct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${Math.max(totalPct, 4)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export const MarketingManagerDashboardPage: React.FC<MarketingManagerDashboardPageProps> = ({
  section = "overview",
}) => {
  const data = useMarketingHeadData();

  const [isAddLeadOpen, setIsAddLeadOpen] = React.useState(false);
  const [isCreateWorkOpen, setIsCreateWorkOpen] = React.useState(false);
  const [assignLeadTarget, setAssignLeadTarget] = React.useState<CrmLeadRecord | null>(null);
  const [deleteLeadTarget, setDeleteLeadTarget] = React.useState<CrmLeadRecord | null>(null);
  const [detailStaff, setDetailStaff] = React.useState<StaffComparisonRow | null>(null);

  const meta = SECTION_META[section];

  const handleUpdateWorkStatus = async (
    assignment: CrmWorkAssignmentRecord,
    nextStatus: CrmWorkAssignmentRecord["status"],
  ) => {
    if (!data.workspace.companyId) return;
    try {
      await updateCrmWorkAssignmentStatus({
        companyId: data.workspace.companyId,
        assignmentId: assignment.id,
        status: nextStatus,
      });
      toast.success(`Assignment updated to ${nextStatus}`);
      data.refreshAll();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    }
  };

  const overviewCards = [
    { label: "Total Leads", value: data.overview.totalLeads, icon: Users },
    { label: "New Leads", value: data.overview.newLeads, icon: Layers },
    { label: "Assigned Leads", value: data.overview.assignedLeads, icon: UserCheck },
    { label: "Total Calls", value: data.overview.totalCalls, icon: PhoneCall },
    { label: "Connected Calls", value: data.overview.connectedCalls, icon: CheckCircle2 },
    { label: "Pending Follow-ups", value: data.overview.pendingFollowups, icon: Clock },
    { label: "Demo Bookings", value: data.overview.demoBookings, icon: CalendarCheck },
    { label: "Admissions", value: data.overview.admissions, icon: Award },
    { label: "Lost Leads", value: data.overview.lostLeads, icon: XCircle },
  ];

  const comparisonColumns: DataTableColumn<StaffComparisonRow>[] = [
    {
      key: "staffName",
      header: "Staff Name",
      cell: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.staffName}</p>
          <p className="text-[11px] text-muted-foreground">{row.email || "Sales Counsellor"}</p>
        </div>
      ),
    },
    { key: "assignedLeads", header: "Assigned Leads", cell: (r) => r.assignedLeads },
    { key: "totalCalls", header: "Total Calls", cell: (r) => r.totalCalls },
    { key: "connectedCalls", header: "Connected Calls", cell: (r) => r.connectedCalls },
    {
      key: "followupsCount",
      header: "Follow-ups",
      cell: (r) => `${r.followupsCount} (${r.pendingFollowups} pending)`,
    },
    { key: "demoBookings", header: "Demo Bookings", cell: (r) => r.demoBookings },
    { key: "admissions", header: "Admissions", cell: (r) => r.admissions },
    {
      key: "totalPoints",
      header: "Total Points",
      cell: (r) => <Badge variant="info">{r.totalPoints} pts</Badge>,
    },
    {
      key: "inspect",
      header: "Performance",
      cell: (r) => (
        <Button type="button" variant="outline" size="sm" onClick={() => setDetailStaff(r)}>
          View Details
        </Button>
      ),
    },
  ];

  const leadColumns: DataTableColumn<CrmLeadRecord>[] = [
    {
      key: "leadName",
      header: "Lead / Student",
      cell: (row) => (
        <div>
          <Link
            to={`/crm/leads/${row.id}`}
            className="font-medium text-primary hover:underline"
          >
            {row.leadName}
          </Link>
          <p className="text-xs text-muted-foreground">
            Parent: {row.parentName || "—"} · {formatPhoneNumber(row.primaryPhone)}
          </p>
        </div>
      ),
    },
    {
      key: "stage",
      header: "Stage",
      cell: (row) => <Badge variant="outline">{row.stageName}</Badge>,
    },
    {
      key: "counsellors",
      header: "Assigned Counsellors",
      cell: (row) => {
        const assigned = data.leadCounsellorsMap.get(row.id) ?? [];
        if (assigned.length === 0) {
          return (
            <span className="text-xs text-muted-foreground">
              {row.assignedToName || "Unassigned"}
            </span>
          );
        }
        return (
          <div className="flex flex-wrap gap-1">
            {assigned.map((c) => (
              <Badge
                key={c.id}
                variant={c.assignmentRole === "Primary" ? "default" : "secondary"}
              >
                {c.counsellorName} ({c.assignmentRole})
              </Badge>
            ))}
          </div>
        );
      },
    },
    {
      key: "nextFollowup",
      header: "Next Follow-up",
      cell: (row) => (row.nextFollowupDate ? formatDate(row.nextFollowupDate) : "—"),
    },
    {
      key: "actions",
      header: "Assign",
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setAssignLeadTarget(row)}
          >
            Assign Team
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link to={`/crm/leads/${row.id}`}>History</Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setDeleteLeadTarget(row)}
            className="border-destructive/40 text-destructive hover:bg-destructive/10"
          >
            {data.session?.role === "ceo" ? "Delete" : "Request Delete"}
          </Button>
        </div>
      ),
    },
  ];

  const workColumns: DataTableColumn<CrmWorkAssignmentRecord>[] = [
    {
      key: "title",
      header: "Work Assignment",
      cell: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.title}</p>
          {row.instructions ? (
            <p className="line-clamp-1 text-xs text-muted-foreground">{row.instructions}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "assignees",
      header: "Assigned Counsellors",
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          {row.assignees.map((a) => (
            <Badge key={a.id} variant="secondary">
              {a.assigneeName} · {a.progressStatus}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: "priority",
      header: "Priority",
      cell: (row) => <PriorityBadge priority={row.priority} />,
    },
    {
      key: "dueDate",
      header: "Due Date",
      cell: (row) => (row.dueDate ? formatDate(row.dueDate) : "No deadline"),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "review",
      header: "Monitor / Review",
      cell: (row) => (
        <div className="flex flex-wrap gap-1.5">
          {row.status === "Pending" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleUpdateWorkStatus(row, "In Progress")}
            >
              Start
            </Button>
          ) : null}
          {row.status !== "Completed" && row.status !== "Reviewed" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleUpdateWorkStatus(row, "Completed")}
            >
              Complete
            </Button>
          ) : null}
          {row.status === "Completed" ? (
            <Button
              type="button"
              size="sm"
              onClick={() => void handleUpdateWorkStatus(row, "Reviewed")}
            >
              Mark Reviewed
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const callColumns: DataTableColumn<CrmCallLogRecord>[] = [
    { key: "employeeName", header: "Counsellor", cell: (r) => r.employeeName },
    {
      key: "outcome",
      header: "Call Outcome",
      cell: (r) => (
        <Badge variant={r.outcome.toLowerCase() === "connected" ? "success" : "secondary"}>
          {r.outcome || "Logged"}
        </Badge>
      ),
    },
    {
      key: "lead",
      header: "Lead Record",
      cell: (r) => (
        <Link to={`/crm/leads/${r.leadId}`} className="text-xs font-medium text-primary hover:underline">
          View Lead
        </Link>
      ),
    },
    { key: "interactionDate", header: "Call Time", cell: (r) => formatDateTime(r.interactionDate) },
    { key: "notes", header: "Notes", cell: (r) => r.notes || "—" },
  ];

  const followupColumns: DataTableColumn<CrmFollowupItem>[] = [
    {
      key: "leadName",
      header: "Lead",
      cell: (r) => (
        <Link to={`/crm/leads/${r.leadId}`} className="font-medium text-primary hover:underline">
          {r.leadName}
        </Link>
      ),
    },
    { key: "assignedToName", header: "Counsellor", cell: (r) => r.assignedToName || "Unassigned" },
    { key: "followupType", header: "Type", cell: (r) => r.followupType },
    { key: "followupDate", header: "Scheduled", cell: (r) => formatDateTime(r.followupDate) },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
  ];

  const showDateFilter = section !== "profile";
  const showOverviewKpis = section === "overview";
  const showTeamTable =
    section === "overview" || section === "team" || section === "staff-comparison";
  const showLeadSection =
    section === "overview" || section === "leads" || section === "lead-assignment";
  const showWorkSection = section === "overview" || section === "work-assignments";
  const showCallsSection = section === "calls";
  const showFollowupSection = section === "follow-ups";
  const showReportsSection = section === "overview" || section === "reports";
  const showLeaderboardSection =
    section === "overview" || section === "leaderboard" || section === "staff-comparison";

  return (
    <div className="space-y-6">
      <PageHeader
        title={meta.title}
        description={meta.subtitle}
        breadcrumbs={[
          { label: "Marketing Head", href: "/dashboard/marketing" },
          { label: meta.title },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={data.refreshAll}
              className="gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateWorkOpen(true)}
              className="gap-1.5"
            >
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              Assign Work
            </Button>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link to="/crm/faqs">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                FAQ Management ({data.roleOps.faqs.length})
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsAddLeadOpen(true)}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add New Lead
            </Button>
          </div>
        }
      />

      {showDateFilter ? (
        <Card className="border-border bg-card shadow-xs">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Period:
              </span>
              {DATE_PRESETS.map((preset) => (
                <Button
                  key={preset.key}
                  type="button"
                  size="sm"
                  variant={data.datePreset === preset.key ? "default" : "outline"}
                  onClick={() => data.setDatePreset(preset.key)}
                >
                  {preset.label}
                </Button>
              ))}
            </div>

            {data.datePreset === "custom" ? (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Input
                  type="date"
                  aria-label="Custom start date"
                  value={data.customStartDate}
                  onChange={(e) => data.setCustomStartDate(e.target.value)}
                  className="h-8 w-36"
                />
                <span className="text-muted-foreground">to</span>
                <Input
                  type="date"
                  aria-label="Custom end date"
                  value={data.customEndDate}
                  onChange={(e) => data.setCustomEndDate(e.target.value)}
                  className="h-8 w-36"
                />
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">
                Showing {formatDate(data.dateBounds.startIso)} – {formatDate(data.dateBounds.endIso)}
              </span>
            )}
          </CardContent>
        </Card>
      ) : null}

      {data.error ? <ErrorState description={data.error} onRetry={data.refreshAll} /> : null}
      {data.isLoading ? <LoadingState label="Loading marketing team records..." rows={4} /> : null}

      {!data.isLoading && !data.error ? (
        <>
          {showOverviewKpis ? (
            <section
              aria-label="Marketing Head Overview Cards"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5"
            >
              {overviewCards.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.label} className="border-border bg-card shadow-xs">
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
          ) : null}

          {(showOverviewKpis || showReportsSection) ? (
            <CrmActivityGraphCard
              title="Marketing Activity Graph — Calls Connected, Demos, Admissions & Follow-ups"
              description="Switch between Demo, Admission, Call Connected, and Follow-up trends filtered by Employee, Date, or Month."
              leads={data.teamLeads}
              followups={data.workspace.followups}
              callLogs={data.roleOps.callLogs}
              demos={data.roleOps.demos}
              admissions={data.roleOps.admissions}
              employees={
                data.session?.role === "marketing_manager"
                  ? data.authorizedCounsellors.map((c) => ({
                      userId: c.userId,
                      membershipId: c.membershipId,
                      fullName: c.fullName,
                      designation: c.roleName,
                    }))
                  : data.workspace.employees
              }
            />
          ) : null}

          {showTeamTable ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base">Sales Team Management & Staff Comparison</CardTitle>
                <CardDescription>
                  Academic Counsellors in your authorized team with live lead, call, demo, conversion, and point metrics.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.staffComparison}
                  columns={comparisonColumns}
                  getRowKey={(r) => r.userId}
                  searchable={false}
                  emptyTitle="No Sales Counsellors in Authorized Team"
                  emptyDescription="Counsellors assigned to your Marketing Head team will appear here with live comparison stats."
                />
              </CardContent>
            </Card>
          ) : null}

          {showLeadSection ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">
                    Team Lead Management & Multi-Counsellor Assignment
                  </CardTitle>
                  <CardDescription>
                    Assign one lead to a Primary Counsellor and additional Supporting Counsellors within your team.
                  </CardDescription>
                </div>
                <Button type="button" size="sm" onClick={() => setIsAddLeadOpen(true)} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  Add New Lead
                </Button>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.filteredLeads}
                  columns={leadColumns}
                  getRowKey={(r) => r.id}
                  searchable
                  searchPlaceholder="Search team leads by name, phone, or stage..."
                  getSearchableText={(r) => `${r.leadName} ${r.parentName} ${r.primaryPhone} ${r.stageName}`}
                  emptyTitle="No Team Leads in Selected Period"
                  emptyDescription="Add a new lead or switch date filter to view team enquiries."
                />
              </CardContent>
            </Card>
          ) : null}

          {showWorkSection ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Team Work Assignments</CardTitle>
                  <CardDescription>
                    Create, assign to single or multiple counsellors, monitor progress, and review completed tasks.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setIsCreateWorkOpen(true)}
                  className="gap-1.5"
                >
                  <ClipboardList className="h-4 w-4" />
                  Create Work Assignment
                </Button>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.workAssignments}
                  columns={workColumns}
                  getRowKey={(r) => r.id}
                  searchable={false}
                  emptyTitle="No Work Assignments Created"
                  emptyDescription="Assign follow-up or outreach tasks to individual or multiple counsellors."
                />
              </CardContent>
            </Card>
          ) : null}

          {showCallsSection ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base">Team Call Tracking Log</CardTitle>
                <CardDescription>
                  Calls recorded by your team ({data.overview.totalCalls} total ·{" "}
                  {data.overview.connectedCalls} connected).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.filteredCalls}
                  columns={callColumns}
                  getRowKey={(r) => r.id}
                  searchable
                  searchPlaceholder="Search by counsellor, outcome, or call note..."
                  getSearchableText={(r) => `${r.employeeName} ${r.outcome} ${r.notes}`}
                  emptyTitle="No Calls Logged in Selected Period"
                  emptyDescription="Call entries appear here when counsellors log lead outreach calls."
                />
              </CardContent>
            </Card>
          ) : null}

          {showFollowupSection ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base">Team Follow-up Tracker</CardTitle>
                <CardDescription>
                  Pending and completed counsellor follow-ups for the selected period.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.filteredFollowups}
                  columns={followupColumns}
                  getRowKey={(r) => r.id}
                  searchable
                  searchPlaceholder="Search follow-ups by lead or counsellor..."
                  getSearchableText={(r) => `${r.leadName} ${r.assignedToName} ${r.status}`}
                  emptyTitle="No Follow-ups Scheduled"
                  emptyDescription="Scheduled lead follow-ups for your team will appear here."
                />
              </CardContent>
            </Card>
          ) : null}

          {showReportsSection ? (
            <section className="space-y-4">
              <div className="grid gap-4 md:grid-cols-3">
                <Card className="border-border bg-card shadow-xs">
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                      <span>Lead Conversion Rate</span>
                      <TrendingUp className="h-4 w-4 text-primary" />
                    </div>
                    <p className="text-2xl font-bold text-foreground">{data.overview.conversionRate}%</p>
                    <ProgressIndicator value={data.overview.conversionRate} label="Admissions / Leads" />
                  </CardContent>
                </Card>

                <Card className="border-border bg-card shadow-xs">
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                      <span>Demo Booking Conversion</span>
                      <CalendarCheck className="h-4 w-4 text-primary" />
                    </div>
                    <p className="text-2xl font-bold text-foreground">
                      {data.overview.demoConversionRate}%
                    </p>
                    <ProgressIndicator value={data.overview.demoConversionRate} label="Admissions / Demos" />
                  </CardContent>
                </Card>

                <Card className="border-border bg-card shadow-xs">
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                      <span>Follow-up Completion Rate</span>
                      <BarChart3 className="h-4 w-4 text-primary" />
                    </div>
                    <p className="text-2xl font-bold text-foreground">
                      {data.overview.followupCompletionRate}%
                    </p>
                    <ProgressIndicator
                      value={data.overview.followupCompletionRate}
                      label="Completed Follow-ups"
                    />
                  </CardContent>
                </Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                <CallTrendChart
                  title="Daily Call Performance"
                  subtitle="Last 7 active call days across your sales team"
                  buckets={data.callTrends.daily}
                />
                <CallTrendChart
                  title="Weekly Call Performance"
                  subtitle="Weekly call volume & connection ratio"
                  buckets={data.callTrends.weekly}
                />
                <CallTrendChart
                  title="Monthly Call Performance"
                  subtitle="Monthly outreach performance history"
                  buckets={data.callTrends.monthly}
                />
              </div>

              <SourcePerformanceCard
                companyId={data.workspace.companyId}
                leads={data.workspace.leads}
                sources={data.workspace.sources}
              />
            </section>
          ) : null}

          {showLeaderboardSection ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <LeaderboardCard
                entries={data.roleOps.leaderboard}
                currentUserId={data.session?.userId ?? null}
                title="Team Points & Leaderboard"
              />

              <Card className="border-border bg-card shadow-xs">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">FAQ Knowledge Base</CardTitle>
                    <CardDescription>
                      Manage active & archived answers shared with counsellors and demo mentors.
                    </CardDescription>
                  </div>
                  <Button asChild size="sm">
                    <Link to="/crm/faqs">Manage FAQs</Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  {data.roleOps.faqs.length === 0 ? (
                    <EmptyState
                      title="No FAQs Published Yet"
                      description="Create categorized answers in FAQ Management for your sales team."
                    />
                  ) : (
                    <div className="space-y-2">
                      {data.roleOps.faqs.slice(0, 5).map((faq) => (
                        <div
                          key={faq.id}
                          className="flex items-start justify-between gap-2 rounded-lg border border-border bg-secondary/50 p-3 text-sm"
                        >
                          <div>
                            <Badge variant="outline" className="mb-1 text-[10px]">
                              {faq.category}
                            </Badge>
                            <p className="font-medium text-foreground">{faq.question}</p>
                          </div>
                          <StatusBadge status={faq.isActive ? "Active" : "Inactive"} />
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : null}

          {section === "profile" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Marketing Head Profile & Permission Boundaries
                </CardTitle>
                <CardDescription>
                  Account identity and role capabilities enforced by PostgreSQL RLS.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Full Name</p>
                    <p className="font-semibold text-foreground">
                      {data.session?.fullName ?? "Marketing Head"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Assigned Role (Locked by DB)</p>
                    <p className="font-semibold text-primary">
                      {data.session?.roleLabel ?? "Marketing Manager"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Email Address</p>
                    <p className="font-medium text-foreground">
                      {data.session?.email || "Authenticated Staff Session"}
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Authorized Team Size</p>
                    <p className="font-semibold text-foreground">
                      {data.authorizedCounsellors.length} Academic Counsellor(s)
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg border border-border bg-secondary/30 p-3 text-xs">
                    <p className="mb-1.5 font-semibold text-foreground">Authorized Actions</p>
                    <ul className="space-y-1 text-muted-foreground">
                      <li>• View authorized sales team members & performance reports</li>
                      <li>• Add leads & assign leads to multiple counsellors</li>
                      <li>• Create & review team work assignments</li>
                      <li>• Create, edit, search, toggle, and delete FAQs</li>
                    </ul>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/30 p-3 text-xs">
                    <p className="mb-1.5 font-semibold text-foreground">Restricted Boundaries (RLS)</p>
                    <ul className="space-y-1 text-muted-foreground">
                      <li>• Cannot create or modify CEO accounts</li>
                      <li>• Cannot change own role or access unauthorized teams</li>
                      <li>• Cannot insert, edit, or delete point transactions</li>
                      <li>• Cannot access CEO-only system settings</li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}

      <LeadFormModal
        open={isAddLeadOpen}
        onOpenChange={setIsAddLeadOpen}
        mode="add"
        companyId={data.workspace.companyId}
        existingLeads={data.workspace.leads}
        sources={data.workspace.sources}
        stages={data.workspace.stages}
        employees={data.workspace.employees}
        courses={data.workspace.courses}
        onSaved={data.refreshAll}
      />

      <MultiCounsellorAssignModal
        open={Boolean(assignLeadTarget)}
        onOpenChange={(open) => {
          if (!open) setAssignLeadTarget(null);
        }}
        companyId={data.workspace.companyId}
        lead={assignLeadTarget}
        existingCounsellors={
          assignLeadTarget ? data.leadCounsellorsMap.get(assignLeadTarget.id) ?? [] : []
        }
        availableStaff={data.authorizedCounsellors}
        onSuccess={data.refreshAll}
      />

      <WorkAssignmentModal
        open={isCreateWorkOpen}
        onOpenChange={setIsCreateWorkOpen}
        companyId={data.workspace.companyId}
        leads={data.teamLeads}
        availableStaff={data.authorizedCounsellors}
        onSuccess={data.refreshAll}
      />

      <CounsellorDetailModal
        open={Boolean(detailStaff)}
        onOpenChange={(open) => {
          if (!open) setDetailStaff(null);
        }}
        staff={detailStaff}
        leads={data.filteredLeads}
        calls={data.filteredCalls}
        followups={data.filteredFollowups}
      />

      <LeadDeleteRequestModal
        lead={deleteLeadTarget}
        companyId={data.workspace.companyId}
        userRole={data.session?.role}
        onOpenChange={(open) => !open && setDeleteLeadTarget(null)}
        onCompleted={data.refreshAll}
      />
    </div>
  );
};
