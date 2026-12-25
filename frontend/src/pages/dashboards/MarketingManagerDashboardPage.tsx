import * as React from "react";
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarCheck,
  ClipboardList,
  Clock,
  Layers,
  Megaphone,
  PhoneCall,
  Plus,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserPlus,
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
  SelectField,
  StatusBadge,
  type DataTableColumn,
} from "@/components";
import {
  toast,
  useMarketingHeadData,
  type StaffComparisonRow,
} from "@/hooks";
import {
  CounsellorDetailModal,
  CounsellorLeadingPointsCard,
  CrmActivityGraphCard,
  LeaderboardCard,
  LeadDeleteRequestModal,
  LeadFormModal,
  MarketingCampaignReportCard,
  MarketingOverviewCurvedGraphCard,
  MarketingPerformanceGraphCard,
  MultiCounsellorAssignModal,
  PostProcessingTrackerCard,
  SourcePerformanceCard,
  SourcePieChartCard,
  WorkAssignmentModal,
} from "@/modules/crm";
import {
  assignLeadToMultipleCounsellors,
  updateCrmWorkAssignmentStatus,
} from "@/services";
import type {
  CrmCallLogRecord,
  CrmFollowupItem,
  CrmLeadRecord,
  CrmWorkAssignmentRecord,
  MarketingDateFilterPreset,
} from "@/types";
import {
  formatDate,
  formatDateTime,
  formatPhoneNumber,
  normalizeErrorMessage,
} from "@/utils";

export type MarketingHeadSection =
  | "overview"
  | "activity-graph"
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
  { key: "custom", label: "Custom" },
];

const SECTION_META: Record<MarketingHeadSection, { title: string; subtitle: string }> = {
  overview: {
    title: "Marketing Head Dashboard",
    subtitle:
      "Compact overview of unassigned leads, source performance, and team shortcuts.",
  },
  "activity-graph": {
    title: "Marketing Activity Graph",
    subtitle:
      "Calls Connected, Demos, Admissions & Follow-ups filtered by Employee, Date, or Month.",
  },
  team: {
    title: "Sales Team Management & Staff Comparison",
    subtitle: "Monitor Academic Counsellors assigned to your team and compare individual KPIs.",
  },
  leads: {
    title: "Team CRM Leads",
    subtitle: "Add new enquiries, track statuses, and inspect lead activity history within your team.",
  },
  "lead-assignment": {
    title: "Lead Assignment & Unassigned Queue",
    subtitle: "Assign unassigned enquiries directly or add supporting counsellors to team leads.",
  },
  "work-assignments": {
    title: "Work Assignment",
    subtitle: "Create tasks for individual or multiple counsellors, set priorities, and review completion.",
  },
  calls: {
    title: "Call Tracking",
    subtitle: "Review real call logs, connected outcomes, and counsellor notes.",
  },
  "follow-ups": {
    title: "Team Follow-ups",
    subtitle: "Track scheduled, overdue, and completed counsellor follow-up actions.",
  },
  reports: {
    title: "Performance Reports",
    subtitle: "Visual performance trend graph (Today, Week, Month, Custom) and Source Performance reports.",
  },
  "staff-comparison": {
    title: "Sales Team Management & Staff Comparison",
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

export const MarketingManagerDashboardPage: React.FC<MarketingManagerDashboardPageProps> = ({
  section = "overview",
}) => {
  const data = useMarketingHeadData();

  const [isAddLeadOpen, setIsAddLeadOpen] = React.useState(false);
  const [isCreateWorkOpen, setIsCreateWorkOpen] = React.useState(false);
  const [assignLeadTarget, setAssignLeadTarget] = React.useState<CrmLeadRecord | null>(null);
  const [deleteLeadTarget, setDeleteLeadTarget] = React.useState<CrmLeadRecord | null>(null);
  const [detailStaff, setDetailStaff] = React.useState<StaffComparisonRow | null>(null);
  const [showOverviewGraph, setShowOverviewGraph] = React.useState(false);
  const [selectedCounsellorByLead, setSelectedCounsellorByLead] = React.useState<
    Record<string, string>
  >({});
  const [assigningLeadId, setAssigningLeadId] = React.useState<string | null>(null);

  const meta = SECTION_META[section];

  const handleQuickAssignUnassigned = async (lead: CrmLeadRecord) => {
    if (!data.workspace.companyId || assigningLeadId) return;
    const counsellorId = selectedCounsellorByLead[lead.id] ?? "";
    if (!counsellorId) {
      toast.error("Select an Academic Counsellor first.");
      return;
    }

    setAssigningLeadId(lead.id);
    try {
      await assignLeadToMultipleCounsellors({
        companyId: data.workspace.companyId,
        leadId: lead.id,
        primaryUserId: counsellorId,
        supportingUserIds: [],
        reason: "Assigned from Marketing Head Unassigned Queue",
      });
      toast.success(`Assigned ${lead.studentName || lead.parentName || lead.primaryPhone} cleanly.`);
      setSelectedCounsellorByLead((prev) => {
        const next = { ...prev };
        delete next[lead.id];
        return next;
      });
      data.refreshAll();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    } finally {
      setAssigningLeadId(null);
    }
  };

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

  const overviewCards: Array<{
    readonly label: string;
    readonly subtitle?: string;
    readonly value: number;
    readonly icon: React.ComponentType<{ className?: string }>;
    readonly isAlert?: boolean;
    readonly alertLabel?: string;
  }> = [
    {
      label: "Total Leads",
      subtitle: "Full Lead Count",
      value: data.overview.totalLeads,
      icon: Users,
    },
    {
      label: "Unassigned Leads",
      subtitle: data.overview.isLowUnassignedLeads ? "Under 200 threshold" : "Ready to assign",
      value: data.overview.unassignedLeadsCount,
      icon: UserPlus,
      isAlert: data.overview.isLowUnassignedLeads,
      alertLabel: data.overview.isLowUnassignedLeads ? "Low Lead" : undefined,
    },
    {
      label: "Total Connected Calls",
      value: data.overview.connectedCalls,
      icon: PhoneCall,
    },
    {
      label: "Pending Follow-ups",
      subtitle: "Processing stage",
      value: data.overview.pendingFollowups,
      icon: Clock,
    },
    {
      label: "Demo Bookings",
      subtitle: "Pending for demo class",
      value: data.overview.demoBookings,
      icon: CalendarCheck,
    },
    {
      label: "Admissions",
      value: data.overview.admissions,
      icon: Award,
    },
    {
      label: "Lost Leads",
      subtitle: "Dead lead stage",
      value: data.overview.lostLeads,
      icon: XCircle,
    },
    {
      label: "Active Marketing Campaigns",
      value: data.overview.activeCampaigns,
      icon: Megaphone,
    },
  ];

  const comparisonColumns: DataTableColumn<StaffComparisonRow>[] = [
    {
      key: "staffName",
      header: "Staff Name",
      cell: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.staffName}</p>
          <p className="text-[11px] text-muted-foreground">{row.email || "Academic Counsellor"}</p>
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

  const renderUnassignedQueueCard = (limitCount?: number) => {
    const visibleLeads =
      typeof limitCount === "number"
        ? data.unassignedLeads.slice(0, limitCount)
        : data.unassignedLeads;

    return (
      <Card className="border-border bg-white shadow-2xs">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserPlus className="h-4 w-4 text-primary" aria-hidden="true" />
                Unassigned Leads — Assign to Academic Counsellor
                <Badge variant={data.unassignedLeads.length > 0 ? "info" : "secondary"}>
                  {data.unassignedLeads.length}
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs">
                Assign new unassigned enquiries directly to an Academic Counsellor.
              </CardDescription>
            </div>
            {typeof limitCount === "number" && data.unassignedLeads.length > limitCount ? (
              <Button asChild variant="outline" size="sm">
                <Link to="/marketing/lead-assignment">
                  View All Unassigned ({data.unassignedLeads.length})
                </Link>
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {visibleLeads.length === 0 ? (
            <EmptyState
              title="All Leads Assigned"
              description="There are zero unassigned open leads right now."
              className="py-5"
            />
          ) : (
            <div className="divide-y divide-border rounded-lg border border-border bg-secondary/20">
              {visibleLeads.map((lead) => {
                const chosenId = selectedCounsellorByLead[lead.id] ?? "";
                const isBusy = assigningLeadId === lead.id;
                return (
                  <div
                    key={lead.id}
                    className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <Link
                        to={`/crm/leads/${lead.id}`}
                        className="truncate text-sm font-semibold text-primary hover:underline"
                      >
                        {lead.studentName || lead.parentName || lead.leadName}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">
                        {lead.parentName ? `${lead.parentName} · ` : ""}
                        {formatPhoneNumber(lead.primaryPhone)} ·{" "}
                        {lead.sourceName || "Direct Contact"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Assign ${lead.leadName} to counsellor`}
                        value={chosenId}
                        onChange={(e) =>
                          setSelectedCounsellorByLead((prev) => ({
                            ...prev,
                            [lead.id]: e.target.value,
                          }))
                        }
                        disabled={isBusy}
                        className="h-8 min-w-[180px] rounded-lg border border-border bg-white px-2.5 text-xs font-medium text-foreground focus:border-primary focus:outline-none"
                      >
                        <option value="">Select Counsellor...</option>
                        {data.assignableCounsellors.map((c) => (
                          <option key={c.userId} value={c.userId}>
                            {c.fullName}
                          </option>
                        ))}
                      </select>

                      <Button
                        type="button"
                        size="sm"
                        disabled={!chosenId || isBusy}
                        onClick={() => void handleQuickAssignUnassigned(lead)}
                        className="h-8 text-xs"
                      >
                        {isBusy ? "Assigning..." : "Assign"}
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setAssignLeadTarget(lead)}
                        className="h-8 text-xs"
                      >
                        Multi-Assign
                      </Button>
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

  const showDateFilter = section === "overview" || section === "team" || section === "leads" || section === "calls" || section === "follow-ups" || section === "staff-comparison";
  const showOverview = section === "overview";
  const showActivityGraphPage = section === "activity-graph";
  const showTeamTable = section === "team" || section === "staff-comparison";
  const showLeadSection = section === "leads" || section === "lead-assignment";
  const showWorkSection = section === "work-assignments";
  const showCallsSection = section === "calls";
  const showFollowupSection = section === "follow-ups";
  const showReportsSection = section === "reports";
  const showLeaderboardSection = section === "leaderboard" || section === "staff-comparison";

  return (
    <div className="space-y-3">
      {data.isInspectingStaff ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-blue-50/80 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="info">CEO Dashboard View</Badge>
            <span className="font-medium text-foreground">
              Viewing <strong>{data.inspectedStaff?.fullName ?? "Marketing Head"}</strong>&apos;s
              Marketing Head Dashboard
            </span>
          </div>
          <Button asChild type="button" size="sm" variant="outline" className="h-7 px-2.5 text-xs">
            <Link to="/admin/users">← Back to Staff Accounts</Link>
          </Button>
        </div>
      ) : null}

      <PageHeader
        title={meta.title}
        description={meta.subtitle}
        breadcrumbs={
          section === "overview"
            ? [
                { label: "Waytone ERP", href: "/" },
                { label: "Marketing Head Dashboard" },
              ]
            : [
                { label: "Marketing Head", href: "/dashboard/marketing" },
                { label: meta.title },
              ]
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {section !== "overview" ? (
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link to="/dashboard/marketing">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Back to Marketing Dashboard
                </Link>
              </Button>
            ) : null}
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
                FAQ ({data.roleOps.faqs.length})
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
        <Card className="border-border bg-white shadow-2xs">
          <CardContent className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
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
                  className="h-7 px-2.5 text-xs"
                >
                  {preset.label}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-foreground">Select Staff:</span>
                <div className="w-44">
                  <SelectField
                    value={data.selectedStaffId}
                    onChange={data.setSelectedStaffId}
                    options={data.staffFilterOptions}
                  />
                </div>
              </div>

              {showOverview ? (
                <Button
                  type="button"
                  size="sm"
                  variant={showOverviewGraph ? "default" : "outline"}
                  aria-pressed={showOverviewGraph}
                  onClick={() => setShowOverviewGraph((prev) => !prev)}
                  className="h-8 gap-1.5 px-3 text-xs"
                >
                  <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                  {showOverviewGraph ? "Graph: On" : "Graph"}
                </Button>
              ) : null}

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
                  {formatDate(data.dateBounds.startIso)} – {formatDate(data.dateBounds.endIso)}
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}

      {data.error ? <ErrorState description={data.error} onRetry={data.refreshAll} /> : null}
      {data.isLoading ? <LoadingState label="Loading marketing team records..." rows={4} /> : null}

      {!data.isLoading && !data.error ? (
        <>
          {showOverview ? (
            <>
              <section
                aria-label="Marketing Head Overview Cards"
                className="grid grid-cols-2 gap-2.5 lg:grid-cols-4"
              >
                {overviewCards.map((item) => {
                  const Icon = item.icon;
                  const isAlert = Boolean(item.isAlert);
                  return (
                    <Card
                      key={item.label}
                      className={
                        isAlert
                          ? "border-red-300 bg-red-50/90 shadow-2xs"
                          : "border-border bg-white shadow-2xs"
                      }
                    >
                      <CardContent className="px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p
                                className={
                                  isAlert
                                    ? "truncate text-[11px] font-semibold text-red-700"
                                    : "truncate text-[11px] font-medium text-muted-foreground"
                                }
                              >
                                {item.label}
                              </p>
                              {item.alertLabel ? (
                                <Badge
                                  variant="destructive"
                                  className="px-1.5 py-0 text-[10px] leading-4"
                                >
                                  {item.alertLabel}
                                </Badge>
                              ) : null}
                            </div>
                            <p
                              className={
                                isAlert
                                  ? "text-xl font-bold leading-tight text-red-700 tabular-nums"
                                  : "text-xl font-bold leading-tight text-foreground tabular-nums"
                              }
                            >
                              {item.value}
                            </p>
                            {item.subtitle ? (
                              <p
                                className={
                                  isAlert
                                    ? "truncate text-[10px] font-medium text-red-600"
                                    : "truncate text-[10px] text-muted-foreground"
                                }
                              >
                                {item.subtitle}
                              </p>
                            ) : null}
                          </div>
                          <span
                            className={
                              isAlert
                                ? "flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-red-200 bg-red-100 text-red-700"
                                : "flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-primary"
                            }
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </section>

              {showOverviewGraph ? (
                <MarketingOverviewCurvedGraphCard
                  startIso={data.dateBounds.startIso}
                  endIso={data.dateBounds.endIso}
                  preset={data.datePreset}
                  staffLabel={
                    data.staffFilterOptions.find((o) => o.value === data.selectedStaffId)?.label ??
                    "All Staff"
                  }
                  selectedStaffId={data.selectedStaffId}
                  leads={data.staffScopedLeads}
                  callLogs={data.filteredCalls}
                  followups={data.filteredFollowups}
                  demos={data.filteredDemos}
                  admissions={data.roleOps.admissions}
                />
              ) : null}

              <section
                aria-label="Marketing Quick Pages"
                className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5"
              >
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/marketing/activity-graph">
                    <TrendingUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Marketing Activity Graph
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/marketing/staff-comparison">
                    <BarChart3 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Sales Team & Staff Comparison
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/marketing/reports">
                    <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Performance Reports Graph
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/marketing/lead-assignment">
                    <UserCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Lead Assignment
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/marketing/work-assignments">
                    <ClipboardList className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Work Assignments
                  </Link>
                </Button>
              </section>

              <MarketingCampaignReportCard
                companyId={data.workspace.companyId}
                campaigns={data.campaigns}
                campaignReports={data.campaignReports}
                leads={data.teamLeads}
                admissions={data.roleOps.admissions}
                sources={data.workspace.sources}
                staffDirectory={data.roleOps.staffDirectory}
                currentUserId={data.session?.userId ?? null}
                currentUserName={data.session?.fullName ?? ""}
                onRefresh={data.refreshAll}
              />

              <div className="grid gap-4 lg:grid-cols-2">
                <SourcePieChartCard
                  leads={data.teamLeads}
                  sources={data.workspace.sources}
                  callLogs={data.roleOps.callLogs}
                  demos={data.roleOps.demos}
                />

                {renderUnassignedQueueCard(6)}
              </div>

              <CounsellorLeadingPointsCard
                staffDirectory={data.roleOps.staffDirectory}
                leads={data.teamLeads}
                callLogs={data.roleOps.callLogs}
                demos={data.roleOps.demos}
                admissions={data.roleOps.admissions}
              />

              <PostProcessingTrackerCard
                title="Post-Processing Lost vs Admission Tracker"
                subtitle="Tracks team leads that entered Processing Stage -> Lost vs Admission"
                leads={data.staffScopedLeads}
                demos={data.roleOps.demos}
                admissions={data.roleOps.admissions}
              />
            </>
          ) : null}

          {showActivityGraphPage ? (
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
            <Card className="border-border bg-white shadow-2xs">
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
            <div className="space-y-4">
              {section === "lead-assignment" ? renderUnassignedQueueCard() : null}

              <Card className="border-border bg-white shadow-2xs">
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
            </div>
          ) : null}

          {showWorkSection ? (
            <Card className="border-border bg-white shadow-2xs">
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
            <Card className="border-border bg-white shadow-2xs">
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
            <Card className="border-border bg-white shadow-2xs">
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
              <MarketingPerformanceGraphCard
                leads={data.teamLeads}
                callLogs={data.roleOps.callLogs}
                followups={data.workspace.followups}
                demos={data.roleOps.demos}
                admissions={data.roleOps.admissions}
                conversionRate={data.overview.conversionRate}
                demoConversionRate={data.overview.demoConversionRate}
                followupCompletionRate={data.overview.followupCompletionRate}
              />

              <SourcePieChartCard
                leads={data.teamLeads}
                sources={data.workspace.sources}
                callLogs={data.roleOps.callLogs}
                demos={data.roleOps.demos}
              />

              <SourcePerformanceCard
                companyId={data.workspace.companyId}
                leads={data.workspace.leads}
                sources={data.workspace.sources}
              />
            </section>
          ) : null}

          {showLeaderboardSection ? (
            <div className="space-y-4">
              <CounsellorLeadingPointsCard
                staffDirectory={data.roleOps.staffDirectory}
                leads={data.teamLeads}
                callLogs={data.roleOps.callLogs}
                demos={data.roleOps.demos}
                admissions={data.roleOps.admissions}
              />

              <div className="grid gap-4 lg:grid-cols-2">
                <LeaderboardCard
                  entries={data.roleOps.leaderboard}
                  currentUserId={data.session?.userId ?? null}
                  title="Team Points & Leaderboard"
                />

              <Card className="border-border bg-white shadow-2xs">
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
            </div>
          ) : null}

          {section === "profile" ? (
            <Card className="border-border bg-white shadow-2xs">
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
        availableStaff={data.assignableCounsellors}
        onSuccess={data.refreshAll}
      />

      <WorkAssignmentModal
        open={isCreateWorkOpen}
        onOpenChange={setIsCreateWorkOpen}
        companyId={data.workspace.companyId}
        leads={data.teamLeads}
        availableStaff={data.assignableCounsellors}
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
