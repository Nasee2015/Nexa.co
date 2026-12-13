import * as React from "react";
import {
  Award,
  BookOpen,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Download,
  HelpCircle,
  Layers,
  MessageSquarePlus,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Trophy,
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
  Checkbox,
  DataTable,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  PageHeader,
  PriorityBadge,
  ProgressIndicator,
  SelectField,
  StatusBadge,
  TextareaField,
  TextInputField,
  type DataTableColumn,
} from "@/components";
import { toast, useCounsellorData } from "@/hooks";
import {
  CompleteFollowupModal,
  ConfirmAdmissionModal,
  CounsellorAddLeadModal,
  CounsellorCallReportModal,
  GrabNext10Modal,
  LeaderboardCard,
  ScheduleDemoModal,
  ScheduleFollowupModal,
} from "@/modules/crm";
import {
  changeWaytoneLeadStage,
  selfAssignAvailableLead,
  submitCrmFaqQuestion,
  updateLeadPriorityValue,
} from "@/services";
import type {
  CrmAdmissionRecord,
  CrmAvailableUnassignedLead,
  CrmDemoBookingRecord,
  CrmFaqQuestionRecord,
  CrmFollowupItem,
  CrmLeadPriority,
  CrmLeadRecord,
  CrmPointTransactionRecord,
  MarketingDateFilterPreset,
} from "@/types";
import {
  formatCurrencyINR,
  formatDate,
  formatDateTime,
  formatPhoneNumber,
  normalizeErrorMessage,
  validateRequired,
} from "@/utils";

export type CounsellorSection =
  | "overview"
  | "my-leads"
  | "grab-leads"
  | "available-leads"
  | "add-lead"
  | "to-call"
  | "follow-ups"
  | "demos"
  | "admissions"
  | "reports"
  | "points"
  | "scoreboard"
  | "faq-search"
  | "ask-question"
  | "profile";

export interface CounsellorDashboardPageProps {
  section?: CounsellorSection;
}

const LEAD_STATUS_CHOICES = [
  "New Enquiry",
  "Contacted",
  "Interested",
  "To Demo",
  "Demo Scheduled",
  "Demo Completed",
  "Follow-up",
  "Admission Won",
  "Lost",
];

const PRIORITY_CHOICES: Array<{ value: CrmLeadPriority; label: string }> = [
  { value: "HOT", label: "HOT" },
  { value: "WARM", label: "WARM" },
  { value: "NORMAL", label: "NORMAL" },
  { value: "COLD", label: "COLD" },
];

const REPORT_DATE_PRESETS: Array<{ key: MarketingDateFilterPreset; label: string }> = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this_week", label: "This Week" },
  { key: "this_month", label: "This Month" },
  { key: "custom", label: "Custom Date Range" },
];

const SECTION_META: Record<CounsellorSection, { title: string; subtitle: string }> = {
  overview: {
    title: "Admission Counsellor Dashboard",
    subtitle: "Personalized leads, today's call targets, FIFO lead grabbing, and conversion points.",
  },
  "my-leads": {
    title: "My Leads",
    subtitle: "Assigned leads ordered by latest activity. Lost leads are hidden by default.",
  },
  "grab-leads": {
    title: "Grab Next 10 Unassigned Leads",
    subtitle: "Preview and atomically assign the oldest 10 eligible unassigned leads in FIFO order.",
  },
  "available-leads": {
    title: "Available Unassigned Leads",
    subtitle: "Browse eligible unassigned enquiries and self-assign individual leads.",
  },
  "add-lead": {
    title: "Add New Lead",
    subtitle: "Register a new enquiry directly assigned to your counsellor workspace.",
  },
  "to-call": {
    title: "To Call Queue",
    subtitle: "Prioritized active leads awaiting calls or follow-ups.",
  },
  "follow-ups": {
    title: "My Follow-ups",
    subtitle: "Complete scheduled follow-up actions (+2 pts) or reschedule callbacks.",
  },
  demos: {
    title: "Demo Bookings & Feedback",
    subtitle: "Track scheduled demos and continue follow-up on Demo Completed leads returned to you.",
  },
  admissions: {
    title: "Admission Won Records",
    subtitle: "Confirmed admissions with selected package, paid amount, and calculated balance due.",
  },
  reports: {
    title: "My Performance Reports",
    subtitle: "Date-filtered personal call, follow-up, demo, and conversion reports with CSV/Excel export.",
  },
  points: {
    title: "My Points",
    subtitle: "Connected Call = 1 pt · Completed Follow-up = 2 pts · Demo Conversion = 5 pts.",
  },
  scoreboard: {
    title: "Team Scoreboard",
    subtitle: "Authorized team leaderboard ranking.",
  },
  "faq-search": {
    title: "FAQ Search",
    subtitle: "Search active Waytone course, fee, schedule, and admission FAQs.",
  },
  "ask-question": {
    title: "Ask a Question",
    subtitle: "Submit unanswered questions to Marketing Head and track their response status.",
  },
  profile: {
    title: "My Profile & Scope",
    subtitle: "Verified Supabase identity and Admission Counsellor permissions.",
  },
};

export const CounsellorDashboardPage: React.FC<CounsellorDashboardPageProps> = ({
  section = "overview",
}) => {
  const data = useCounsellorData();

  const [isGrabOpen, setIsGrabOpen] = React.useState(false);
  const [isAddLeadOpen, setIsAddLeadOpen] = React.useState(false);
  const [callLead, setCallLead] = React.useState<CrmLeadRecord | null>(null);
  const [demoLeadTarget, setDemoLeadTarget] = React.useState<CrmLeadRecord | null>(null);
  const [admissionLeadTarget, setAdmissionLeadTarget] = React.useState<CrmLeadRecord | null>(null);
  const [completeFollowup, setCompleteFollowup] = React.useState<CrmFollowupItem | null>(null);
  const [scheduleFollowupLeadId, setScheduleFollowupLeadId] = React.useState<string | null>(null);
  const [selfAssigningId, setSelfAssigningId] = React.useState<string | null>(null);

  // FAQ search & Ask a question local states
  const [faqSearch, setFaqSearch] = React.useState("");
  const [faqCategoryFilter, setFaqCategoryFilter] = React.useState("all");
  const [askCategory, setAskCategory] = React.useState("Admissions");
  const [askQuestion, setAskQuestion] = React.useState("");
  const [askDetails, setAskDetails] = React.useState("");
  const [askError, setAskError] = React.useState<string | null>(null);
  const [isAsking, setIsAsking] = React.useState(false);

  const meta = SECTION_META[section];

  const handleStageChange = async (lead: CrmLeadRecord, targetLabel: string) => {
    if (!data.workspace.companyId) return;

    if (targetLabel === "To Demo") {
      setDemoLeadTarget(lead);
      return;
    }
    if (targetLabel === "Admission Won") {
      setAdmissionLeadTarget(lead);
      return;
    }

    const stageMatch =
      data.workspace.stages.find((s) => s.name.toLowerCase() === targetLabel.toLowerCase()) ??
      (targetLabel === "Demo Scheduled"
        ? data.workspace.stages.find((s) => s.name.toLowerCase() === "demo booked")
        : undefined);

    if (!stageMatch) {
      toast.error(`Pipeline stage "${targetLabel}" not configured.`);
      return;
    }

    try {
      await changeWaytoneLeadStage(
        data.workspace.companyId,
        lead.id,
        stageMatch.id,
        `Counsellor status updated to ${targetLabel}`,
      );
      toast.success(`Lead status moved to ${stageMatch.name}`);
      data.refreshAll();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    }
  };

  const handlePriorityChange = async (lead: CrmLeadRecord, nextPriority: CrmLeadPriority) => {
    if (!data.workspace.companyId) return;
    try {
      await updateLeadPriorityValue(data.workspace.companyId, lead.id, nextPriority);
      toast.success(`Priority set to ${nextPriority}`);
      data.refreshAll();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    }
  };

  const handleSelfAssign = async (leadId: string) => {
    if (!data.workspace.companyId || selfAssigningId) return;
    setSelfAssigningId(leadId);
    try {
      await selfAssignAvailableLead(data.workspace.companyId, leadId);
      toast.success("Lead assigned to you cleanly.");
      data.refreshAll();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    } finally {
      setSelfAssigningId(null);
    }
  };

  const handleAskQuestion = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isAsking || !data.workspace.companyId) return;
    const err = validateRequired("Category")(askCategory) || validateRequired("Question")(askQuestion);
    if (err) {
      setAskError(err);
      return;
    }

    setIsAsking(true);
    setAskError(null);
    try {
      await submitCrmFaqQuestion({
        companyId: data.workspace.companyId,
        category: askCategory,
        question: askQuestion,
        details: askDetails,
      });
      toast.success("Question sent to Marketing Head.");
      setAskQuestion("");
      setAskDetails("");
      data.refreshAll();
    } catch (e) {
      setAskError(normalizeErrorMessage(e));
    } finally {
      setIsAsking(false);
    }
  };

  const overviewCards = [
    { label: "My Total Leads", value: data.overview.myTotalLeads, icon: Users },
    { label: "New Leads", value: data.overview.newLeads, icon: Layers },
    { label: "Today's Calls", value: data.overview.todaysCalls, icon: PhoneCall },
    { label: "Connected Calls", value: data.overview.connectedCalls, icon: CheckCircle2 },
    { label: "Pending Follow-ups", value: data.overview.pendingFollowups, icon: Clock },
    { label: "Demo Bookings", value: data.overview.demoBookings, icon: Calendar },
    { label: "Demo Completed", value: data.overview.demoCompleted, icon: CalendarCheck },
    { label: "Admission Won", value: data.overview.admissionWon, icon: Award },
    { label: "Lost Leads", value: data.overview.lostLeads, icon: XCircle },
    { label: "My Total Points", value: data.overview.myTotalPoints, icon: Trophy },
  ];

  const myLeadColumns: DataTableColumn<CrmLeadRecord>[] = [
    {
      key: "parentName",
      header: "Parent Name",
      cell: (row) => (
        <Link to={`/crm/leads/${row.id}`} className="font-medium text-primary hover:underline">
          {row.parentName || row.leadName}
        </Link>
      ),
    },
    {
      key: "phone",
      header: "Phone Number",
      cell: (row) => formatPhoneNumber(row.primaryPhone),
    },
    { key: "studentName", header: "Student Name", cell: (row) => row.studentName || "—" },
    { key: "source", header: "Lead Source", cell: (row) => row.sourceName || "Direct" },
    {
      key: "status",
      header: "Lead Status",
      cell: (row) => {
        const displayStage =
          row.stageName === "Demo Booked"
            ? "Demo Scheduled"
            : row.status === "Converted" || row.stageName === "Admission"
              ? "Admission Won"
              : row.stageName;
        return (
          <div className="w-36">
            <SelectField
              value={displayStage}
              onChange={(val) => void handleStageChange(row, val)}
              options={LEAD_STATUS_CHOICES.map((s) => ({ value: s, label: s }))}
            />
          </div>
        );
      },
    },
    {
      key: "priority",
      header: "Priority",
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <PriorityBadge priority={row.priority} />
          <div className="w-24">
            <SelectField
              value={row.priority}
              onChange={(val) => void handlePriorityChange(row, val as CrmLeadPriority)}
              options={PRIORITY_CHOICES}
            />
          </div>
        </div>
      ),
    },
    {
      key: "lastContacted",
      header: "Last Contacted",
      cell: (row) => (row.lastContactedAt ? formatDateTime(row.lastContactedAt) : "Not yet"),
    },
    {
      key: "nextFollowup",
      header: "Next Follow-up",
      cell: (row) => (row.nextFollowupDate ? formatDate(row.nextFollowupDate) : "—"),
    },
    {
      key: "actions",
      header: "Actions",
      cell: (row) => (
        <div className="flex flex-wrap gap-1.5">
          <Button type="button" size="sm" variant="outline" onClick={() => setCallLead(row)}>
            <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
            Call Report
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setDemoLeadTarget(row)}>
            To Demo
          </Button>
        </div>
      ),
    },
  ];

  const availableColumns: DataTableColumn<CrmAvailableUnassignedLead>[] = [
    { key: "parentName", header: "Parent Name", cell: (r) => r.parentName || r.leadName },
    { key: "phone", header: "Phone Number", cell: (r) => formatPhoneNumber(r.phone) },
    { key: "studentName", header: "Student", cell: (r) => r.studentName || "—" },
    { key: "course", header: "Interested Course", cell: (r) => r.courseInterested || "—" },
    { key: "source", header: "Source", cell: (r) => r.sourceName },
    { key: "priority", header: "Priority", cell: (r) => <PriorityBadge priority={r.priority} /> },
    { key: "createdAt", header: "Enquiry Queued At", cell: (r) => formatDateTime(r.createdAt) },
    {
      key: "grab",
      header: "Action",
      cell: (r) => (
        <Button
          type="button"
          size="sm"
          disabled={selfAssigningId === r.leadId}
          onClick={() => void handleSelfAssign(r.leadId)}
        >
          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Self-Assign
        </Button>
      ),
    },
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
    { key: "phone", header: "Phone", cell: (r) => formatPhoneNumber(r.primaryPhone) },
    { key: "type", header: "Type", cell: (r) => r.followupType },
    { key: "date", header: "Scheduled", cell: (r) => formatDateTime(r.followupDate) },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
    {
      key: "act",
      header: "Actions",
      cell: (row) => (
        <div className="flex flex-wrap gap-1.5">
          {row.status === "Scheduled" ? (
            <Button type="button" size="sm" onClick={() => setCompleteFollowup(row)}>
              Complete (+2 pts)
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setScheduleFollowupLeadId(row.leadId)}
          >
            Reschedule
          </Button>
        </div>
      ),
    },
  ];

  const demoColumns: DataTableColumn<CrmDemoBookingRecord>[] = [
    { key: "student", header: "Student", cell: (r) => r.studentName },
    { key: "parent", header: "Parent & Phone", cell: (r) => `${r.parentName} · ${formatPhoneNumber(r.primaryPhone)}` },
    { key: "schedule", header: "Demo Schedule", cell: (r) => `${formatDate(r.scheduledDate)} ${r.scheduledTime}` },
    { key: "mentor", header: "Demo Mentor", cell: (r) => r.mentorName },
    { key: "status", header: "Demo Status", cell: (r) => <StatusBadge status={r.status} /> },
    {
      key: "feedback",
      header: "Mentor Feedback & Next Follow-up",
      cell: (r) => {
        const rep = data.demoReportsByDemoId.get(r.demoId);
        if (!rep) {
          return <span className="text-xs text-muted-foreground">Awaiting Mentor Report</span>;
        }
        return (
          <div className="max-w-xs space-y-0.5 text-xs">
            <p className="font-medium text-foreground">{rep.admissionRecommendation || "Report Submitted"}</p>
            <p className="text-muted-foreground">{rep.mentorRemarks}</p>
            {rep.nextFollowupRequirement ? (
              <p className="text-primary">Next: {rep.nextFollowupRequirement}</p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "follow",
      header: "Action",
      cell: (row) => {
        const leadObj = data.myLeads.find((l) => l.id === row.leadId);
        return (
          <div className="flex flex-wrap gap-1.5">
            {leadObj && leadObj.status !== "Converted" ? (
              <Button type="button" size="sm" onClick={() => setAdmissionLeadTarget(leadObj)}>
                Admission Won
              </Button>
            ) : (
              <Badge variant="success">{row.admissionStatus}</Badge>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setScheduleFollowupLeadId(row.leadId)}
            >
              Follow-up
            </Button>
          </div>
        );
      },
    },
  ];

  const admissionColumns: DataTableColumn<CrmAdmissionRecord>[] = [
    { key: "studentName", header: "Student Name", cell: (r) => r.studentName },
    { key: "parentName", header: "Parent Name", cell: (r) => r.parentName || "—" },
    { key: "packageName", header: "Selected Package", cell: (r) => r.packageName },
    {
      key: "packageAmount",
      header: "Package Amount",
      cell: (r) => formatCurrencyINR(r.packageAmount),
    },
    { key: "paidAmount", header: "Paid Amount", cell: (r) => formatCurrencyINR(r.paidAmount) },
    {
      key: "balanceAmount",
      header: "Balance Amount",
      cell: (r) => (
        <Badge variant={r.balanceAmount > 0 ? "warning" : "success"}>
          {formatCurrencyINR(r.balanceAmount)}
        </Badge>
      ),
    },
    { key: "mode", header: "Payment Mode", cell: (r) => `${r.paymentMode} · ${formatDate(r.paymentDate)}` },
  ];

  const ledgerColumns: DataTableColumn<CrmPointTransactionRecord>[] = [
    {
      key: "type",
      header: "Type",
      cell: (r) => <Badge variant={r.transactionType === "Reversal" ? "destructive" : "success"}>{r.transactionType}</Badge>,
    },
    { key: "points", header: "Points", cell: (r) => <span className="font-semibold">+{r.points}</span> },
    { key: "reason", header: "Rule / Reason", cell: (r) => r.reason },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
    { key: "date", header: "Credited At", cell: (r) => formatDateTime(r.createdAt) },
  ];

  const questionColumns: DataTableColumn<CrmFaqQuestionRecord>[] = [
    { key: "category", header: "Category", cell: (r) => <Badge variant="outline">{r.category}</Badge> },
    {
      key: "question",
      header: "Question",
      cell: (r) => (
        <div>
          <p className="font-medium text-foreground">{r.question}</p>
          {r.details ? <p className="text-xs text-muted-foreground">{r.details}</p> : null}
        </div>
      ),
    },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
    {
      key: "answer",
      header: "Marketing Head Answer",
      cell: (r) => r.answerText || "Pending review by Marketing Head",
    },
    { key: "createdAt", header: "Submitted", cell: (r) => formatDateTime(r.createdAt) },
  ];

  const faqCategories = React.useMemo(
    () => Array.from(new Set(data.roleOps.faqs.map((f) => f.category))).sort(),
    [data.roleOps.faqs],
  );

  const visibleFaqs = React.useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    return data.roleOps.faqs.filter((f) => {
      if (!f.isActive) return false;
      if (faqCategoryFilter !== "all" && f.category !== faqCategoryFilter) return false;
      if (!q) return true;
      return (
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    });
  }, [data.roleOps.faqs, faqCategoryFilter, faqSearch]);

  const activeSources = Array.from(
    new Set(data.workspace.sources.filter((s) => s.isActive).map((s) => s.name)),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={meta.title}
        description={meta.subtitle}
        breadcrumbs={[
          { label: "Counsellor", href: "/dashboard/counsellor" },
          { label: meta.title },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={data.refreshAll} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setIsAddLeadOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Lead
            </Button>
            <Button type="button" size="sm" onClick={() => setIsGrabOpen(true)} className="gap-1.5">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              GRAB NEXT 10 LEADS
            </Button>
          </div>
        }
      />

      {data.error ? <ErrorState description={data.error} onRetry={data.refreshAll} /> : null}
      {data.isLoading ? <LoadingState label="Loading Admission Counsellor workspace..." rows={4} /> : null}

      {!data.isLoading && !data.error ? (
        <>
          {section === "overview" ? (
            <>
              <section
                aria-label="Admission Counsellor KPI Cards"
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

              <div className="grid gap-4 lg:grid-cols-2">
                <Card className="border-border bg-card shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-base">Today&apos;s Performance Summary</CardTitle>
                    <CardDescription>
                      Live daily progress ({data.todayIso}) · Connected Call = 1 pt · Completed Follow-up = 2 pts · Demo Conversion = 5 pts.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-border bg-secondary/50 p-3">
                      <p className="text-[11px] text-muted-foreground">Today&apos;s Calls</p>
                      <p className="text-xl font-bold text-foreground">{data.overview.todaysCalls}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-secondary/50 p-3">
                      <p className="text-[11px] text-muted-foreground">Today&apos;s Points</p>
                      <p className="text-xl font-bold text-primary">{data.pointSummary.todayPoints}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-secondary/50 p-3">
                      <p className="text-[11px] text-muted-foreground">Available Queue</p>
                      <p className="text-xl font-bold text-foreground">{data.availableLeads.length}</p>
                    </div>
                    <div className="rounded-lg border border-border bg-secondary/50 p-3">
                      <p className="text-[11px] text-muted-foreground">Current Rank</p>
                      <p className="text-xl font-bold text-foreground">{data.pointSummary.myRank}</p>
                    </div>
                  </CardContent>
                </Card>

                <Card className="border-border bg-card shadow-xs">
                  <CardHeader>
                    <CardTitle className="text-base">Completed Demos Returned for Admission Follow-up</CardTitle>
                    <CardDescription>
                      Leads with completed demos remain assigned to you with Mentor Feedback ready.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {data.myDemos.filter((d) => d.status === "Completed" || d.status === "Attended").length === 0 ? (
                      <EmptyState
                        title="No Completed Demos Awaiting Follow-up"
                        description="Completed demos conducted by Demo Mentors appear here automatically."
                      />
                    ) : (
                      <div className="space-y-2">
                        {data.myDemos
                          .filter((d) => d.status === "Completed" || d.status === "Attended")
                          .slice(0, 4)
                          .map((d) => {
                            const rep = data.demoReportsByDemoId.get(d.demoId);
                            return (
                              <div key={d.demoId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 p-2.5 text-xs">
                                <div>
                                  <p className="font-semibold text-foreground">{d.studentName}</p>
                                  <p className="text-muted-foreground">
                                    Mentor: {d.mentorName} · {rep?.mentorRemarks || "Demo Completed"}
                                  </p>
                                </div>
                                <Link to="/counsellor/demos" className="font-medium text-primary hover:underline">
                                  Continue Follow-up →
                                </Link>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          ) : null}

          {section === "my-leads" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">My Assigned Leads</CardTitle>
                    <CardDescription>
                      Manage statuses, priorities (HOT/WARM/NORMAL/COLD), calls, demos, and admission confirmations.
                    </CardDescription>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-secondary/40 px-3 py-1.5 text-xs font-medium text-foreground">
                    <Checkbox
                      checked={data.hideLostLeads}
                      onCheckedChange={(c) => data.setHideLostLeads(Boolean(c))}
                    />
                    <span>Hide Lost Leads</span>
                  </label>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  <Input
                    value={data.searchQuery}
                    onChange={(e) => data.setSearchQuery(e.target.value)}
                    placeholder="Search name or phone..."
                  />
                  <SelectField
                    value={data.statusFilter}
                    onChange={data.setStatusFilter}
                    options={[
                      { value: "all", label: "All Statuses" },
                      ...LEAD_STATUS_CHOICES.map((s) => ({ value: s, label: s })),
                    ]}
                  />
                  <SelectField
                    value={data.priorityFilter}
                    onChange={data.setPriorityFilter}
                    options={[
                      { value: "all", label: "All Priorities" },
                      ...PRIORITY_CHOICES,
                    ]}
                  />
                  <SelectField
                    value={data.sourceFilter}
                    onChange={data.setSourceFilter}
                    options={[
                      { value: "all", label: "All Sources" },
                      ...activeSources.map((s) => ({ value: s, label: s })),
                    ]}
                  />
                  <Input
                    type="date"
                    aria-label="Filter by enquiry date"
                    value={data.leadDateFilter}
                    onChange={(e) => data.setLeadDateFilter(e.target.value)}
                  />
                </div>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.filteredMyLeads}
                  columns={myLeadColumns}
                  getRowKey={(r) => r.id}
                  pageSize={10}
                  emptyTitle="No Matching Leads Found"
                  emptyDescription="Try grabbing unassigned leads or adjusting your active filters."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "grab-leads" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Next 10 Unassigned Leads Preview (FIFO)</CardTitle>
                  <CardDescription>
                    Oldest eligible unassigned leads are queued first and assigned atomically on confirmation.
                  </CardDescription>
                </div>
                <Button type="button" onClick={() => setIsGrabOpen(true)} className="gap-1.5">
                  <Sparkles className="h-4 w-4" />
                  GRAB NEXT 10 LEADS
                </Button>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.availableLeads.slice(0, 10)}
                  columns={availableColumns}
                  getRowKey={(r) => r.leadId}
                  emptyTitle="No Unassigned Leads Ready"
                  emptyDescription="When new enquiries arrive in the unassigned pool, the next 10 FIFO records appear here."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "available-leads" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base">Available Unassigned Leads ({data.availableLeads.length})</CardTitle>
                <CardDescription>
                  Self-assign any individual eligible lead. Every self-assignment is logged to assignment history.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.availableLeads}
                  columns={availableColumns}
                  getRowKey={(r) => r.leadId}
                  searchable
                  searchPlaceholder="Search available leads..."
                  getSearchableText={(r) => `${r.parentName} ${r.studentName} ${r.phone} ${r.courseInterested}`}
                  emptyTitle="No Unassigned Leads Available"
                  emptyDescription="All current enquiries have already been assigned."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "add-lead" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base">Create New Enquiry</CardTitle>
                <CardDescription>
                  Creates the CRM record, assigns you immediately as Primary Counsellor, and sets status to New Enquiry.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button type="button" onClick={() => setIsAddLeadOpen(true)} className="gap-1.5">
                  <Plus className="h-4 w-4" />
                  Open Add Lead Form
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {section === "to-call" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">To Call Queue ({data.toCallLeads.length})</CardTitle>
                  <CardDescription>
                    Sorted by priority (HOT → WARM → NORMAL → COLD) and due follow-up date. Click Call Report to log call activity.
                  </CardDescription>
                </div>
                <div className="w-44">
                  <SelectField
                    value={data.priorityFilter}
                    onChange={data.setPriorityFilter}
                    options={[{ value: "all", label: "All Priorities" }, ...PRIORITY_CHOICES]}
                  />
                </div>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.toCallLeads}
                  columns={myLeadColumns}
                  getRowKey={(r) => r.id}
                  searchable
                  searchPlaceholder="Search To Call leads..."
                  getSearchableText={(r) => `${r.parentName} ${r.studentName} ${r.primaryPhone}`}
                  emptyTitle="To Call Queue Empty"
                  emptyDescription="No active assigned leads require outreach."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "follow-ups" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base">My Scheduled & Completed Follow-ups</CardTitle>
                <CardDescription>
                  Complete scheduled follow-up actions to earn +2 Counsellor points.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.myFollowups}
                  columns={followupColumns}
                  getRowKey={(r) => r.id}
                  emptyTitle="No Follow-ups Assigned"
                  emptyDescription="Schedule follow-ups after calling a lead or completing a demo."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "demos" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base">My Demo Bookings & Returned Demo Reports</CardTitle>
                <CardDescription>
                  Completed demos return directly to you with Demo Mentor feedback and admission recommendation.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.myDemos}
                  columns={demoColumns}
                  getRowKey={(r) => r.demoId}
                  emptyTitle="No Demo Bookings Scheduled"
                  emptyDescription="Select To Demo on any lead to schedule a demo with an available Demo Mentor."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "admissions" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base">Confirmed Admissions ({data.admissions.length})</CardTitle>
                <CardDescription>
                  Package amount and paid amount are recorded separately with automatic Balance = Package - Paid calculation.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.admissions}
                  columns={admissionColumns}
                  getRowKey={(r) => r.id}
                  emptyTitle="No Confirmed Admissions Yet"
                  emptyDescription="Selecting Admission Won on a lead opens the Package & Payment Confirmation workflow."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "reports" ? (
            <div className="space-y-4">
              <Card className="border-border bg-card shadow-xs">
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {REPORT_DATE_PRESETS.map((p) => (
                      <Button
                        key={p.key}
                        type="button"
                        size="sm"
                        variant={data.reportPreset === p.key ? "default" : "outline"}
                        onClick={() => data.setReportPreset(p.key)}
                      >
                        {p.label}
                      </Button>
                    ))}
                  </div>
                  {data.reportPreset === "custom" ? (
                    <div className="flex items-center gap-2">
                      <Input
                        type="date"
                        aria-label="Report start date"
                        value={data.reportCustomStart}
                        onChange={(e) => data.setReportCustomStart(e.target.value)}
                        className="h-8 w-36"
                      />
                      <span className="text-xs text-muted-foreground">to</span>
                      <Input
                        type="date"
                        aria-label="Report end date"
                        value={data.reportCustomEnd}
                        onChange={(e) => data.setReportCustomEnd(e.target.value)}
                        className="h-8 w-36"
                      />
                    </div>
                  ) : null}
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => data.exportIndividualReport("csv")}
                      className="gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => data.exportIndividualReport("xlsx")}
                      className="gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export Excel
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {[
                  { label: "Total Calls", value: data.reportMetrics.totalCalls },
                  { label: "Connected Calls", value: data.reportMetrics.connectedCalls },
                  { label: "Not Connected Calls", value: data.reportMetrics.notConnectedCalls },
                  { label: "Follow-ups Completed", value: data.reportMetrics.followupsCompleted },
                  { label: "Pending Follow-ups", value: data.reportMetrics.pendingFollowups },
                  { label: "Demo Bookings", value: data.reportMetrics.demoBookings },
                  { label: "Demo Completed", value: data.reportMetrics.demoCompleted },
                  { label: "Admissions Won", value: data.reportMetrics.admissionsWon },
                  { label: "Lost Leads", value: data.reportMetrics.lostLeads },
                  { label: "Total Points", value: data.reportMetrics.totalPoints },
                ].map((m) => (
                  <Card key={m.label} className="border-border bg-card shadow-xs">
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">{m.label}</p>
                      <p className="mt-1 text-2xl font-bold text-foreground">{m.value}</p>
                    </CardContent>
                  </Card>
                ))}
                <Card className="border-border bg-card shadow-xs sm:col-span-2">
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Conversion Rate</span>
                      <TrendingUp className="h-4 w-4 text-primary" />
                    </div>
                    <p className="text-2xl font-bold text-primary">
                      {data.reportMetrics.conversionRate}%
                    </p>
                    <ProgressIndicator
                      value={data.reportMetrics.conversionRate}
                      label="Admissions / Period Leads"
                    />
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : null}

          {section === "points" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  { label: "Today's Points", value: data.pointSummary.todayPoints },
                  { label: "Weekly Points", value: data.pointSummary.weeklyPoints },
                  { label: "Monthly Points", value: data.pointSummary.monthlyPoints },
                  { label: "Total Points", value: data.pointSummary.totalPoints },
                  { label: "Current Ranking", value: data.pointSummary.myRank },
                ].map((s) => (
                  <Card key={s.label} className="border-border bg-card shadow-xs">
                    <CardContent className="p-4">
                      <p className="text-xs text-muted-foreground">{s.label}</p>
                      <p className="mt-1 text-2xl font-bold text-foreground">{s.value}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <Card className="border-border bg-card shadow-xs">
                <CardHeader>
                  <CardTitle className="text-base">Point Transactions Ledger (Read-Only)</CardTitle>
                  <CardDescription>
                    Connected Call = 1 pt · Completed Follow-up = 2 pts · Demo Conversion = 5 pts. Credits are system-audited and cannot be edited manually.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <DataTable
                    data={data.myCounsellorPointsLedger}
                    columns={ledgerColumns}
                    getRowKey={(r) => r.id}
                    emptyTitle="No Point Credits Recorded Yet"
                    emptyDescription="Submit connected calls, complete follow-ups, or confirm admissions to earn audited points."
                  />
                </CardContent>
              </Card>
            </div>
          ) : null}

          {section === "scoreboard" ? (
            <LeaderboardCard
              entries={data.roleOps.leaderboard}
              currentUserId={data.session?.userId ?? null}
              title={`Authorized Team Scoreboard · Your Position: ${data.pointSummary.myRank}`}
            />
          ) : null}

          {section === "faq-search" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <BookOpen className="h-4 w-4 text-primary" />
                      FAQ Knowledge Base Search
                    </CardTitle>
                    <CardDescription>
                      Find verified course, fee, schedule, and admission answers quickly during parent calls.
                    </CardDescription>
                  </div>
                  <Button asChild size="sm" variant="outline">
                    <Link to="/counsellor/ask-question">Ask Missing Question</Link>
                  </Button>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <div className="relative sm:col-span-2">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={faqSearch}
                      onChange={(e) => setFaqSearch(e.target.value)}
                      placeholder="Search FAQ keywords..."
                      className="pl-9"
                    />
                  </div>
                  <SelectField
                    value={faqCategoryFilter}
                    onChange={setFaqCategoryFilter}
                    options={[
                      { value: "all", label: "All Categories" },
                      ...faqCategories.map((c) => ({ value: c, label: c })),
                    ]}
                  />
                </div>
              </CardHeader>
              <CardContent>
                {visibleFaqs.length === 0 ? (
                  <EmptyState
                    icon={<HelpCircle className="h-5 w-5" />}
                    title="No Matching FAQs"
                    description="Submit your question to Marketing Head via Ask a Question."
                  />
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {visibleFaqs.map((faq) => (
                      <div key={faq.id} className="rounded-lg border border-border bg-secondary/40 p-4 text-sm">
                        <Badge variant="outline" className="mb-1.5 text-[10px]">
                          {faq.category}
                        </Badge>
                        <p className="font-semibold text-foreground">{faq.question}</p>
                        <p className="mt-1.5 whitespace-pre-line text-xs text-muted-foreground">
                          {faq.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}

          {section === "ask-question" ? (
            <div className="grid gap-4 lg:grid-cols-5">
              <Card className="border-border bg-card shadow-xs lg:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <MessageSquarePlus className="h-4 w-4 text-primary" />
                    Ask Marketing Head
                  </CardTitle>
                  <CardDescription>
                    Submit unanswered parent queries so Marketing Head can answer and publish them.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => void handleAskQuestion(e)} noValidate className="space-y-3">
                    {askError ? <ErrorState description={askError} /> : null}
                    <SelectField
                      label="Category"
                      required
                      value={askCategory}
                      onChange={setAskCategory}
                      options={[
                        { value: "Admissions", label: "Admissions" },
                        { value: "Courses & Batches", label: "Courses & Batches" },
                        { value: "Fees & Packages", label: "Fees & Packages" },
                        { value: "Demo Classes", label: "Demo Classes" },
                        { value: "General", label: "General" },
                      ]}
                    />
                    <TextInputField
                      label="Question Title"
                      required
                      value={askQuestion}
                      onChange={setAskQuestion}
                      placeholder="e.g. Is installment allowed for Weekend Bootcamp?"
                    />
                    <TextareaField
                      label="Question Details"
                      rows={3}
                      value={askDetails}
                      onChange={setAskDetails}
                      placeholder="Provide context from the parent call..."
                    />
                    <Button type="submit" disabled={isAsking} className="w-full">
                      {isAsking ? "Submitting..." : "Submit Question"}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card className="border-border bg-card shadow-xs lg:col-span-3">
                <CardHeader>
                  <CardTitle className="text-base">Submitted FAQ Questions & Answers</CardTitle>
                  <CardDescription>Track status: Submitted → Under Review → Answered → Closed.</CardDescription>
                </CardHeader>
                <CardContent>
                  <DataTable
                    data={data.faqQuestions}
                    columns={questionColumns}
                    getRowKey={(r) => r.id}
                    emptyTitle="No Questions Submitted Yet"
                    emptyDescription="Questions submitted to Marketing Head appear here with live answers."
                  />
                </CardContent>
              </Card>
            </div>
          ) : null}

          {section === "profile" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Admission Counsellor Profile & Access Rules
                </CardTitle>
                <CardDescription>
                  Verified Supabase identity and row-level isolation enforced by PostgreSQL RLS.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Counsellor Name</p>
                    <p className="font-semibold text-foreground">{data.session?.fullName ?? "Admission Counsellor"}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Role</p>
                    <p className="font-semibold text-primary">{data.session?.roleLabel ?? "Academic Counsellor"}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Email</p>
                    <p className="font-medium text-foreground">{data.session?.email || "Authenticated Staff"}</p>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-2 text-xs">
                  <div className="rounded-lg border border-border bg-secondary/30 p-3">
                    <p className="mb-1.5 font-semibold text-foreground">Authorized Access</p>
                    <ul className="space-y-1 text-muted-foreground">
                      <li>• View assigned leads + eligible unassigned lead pool</li>
                      <li>• FIFO Grab Next 10 Leads & self-assign leads transactionally</li>
                      <li>• Log personal call reports, schedule demos & confirm admissions</li>
                      <li>• Search FAQs, ask questions, and export own performance reports</li>
                    </ul>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/30 p-3">
                    <p className="mb-1.5 font-semibold text-foreground">Restricted Boundaries (RLS)</p>
                    <ul className="space-y-1 text-muted-foreground">
                      <li>• Cannot view or edit other counsellors&apos; call activities</li>
                      <li>• Cannot edit point transactions manually</li>
                      <li>• Cannot modify confirmed admission financial records</li>
                      <li>• Cannot access CEO settings or staff account management</li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}

      <GrabNext10Modal
        open={isGrabOpen}
        onOpenChange={setIsGrabOpen}
        companyId={data.workspace.companyId}
        availableLeads={data.availableLeads}
        onGrabbed={data.refreshAll}
      />

      <CounsellorAddLeadModal
        open={isAddLeadOpen}
        onOpenChange={setIsAddLeadOpen}
        companyId={data.workspace.companyId}
        counsellorUserId={data.session?.userId ?? null}
        sources={data.workspace.sources}
        stages={data.workspace.stages}
        courses={data.workspace.courses}
        onSaved={data.refreshAll}
      />

      <CounsellorCallReportModal
        lead={callLead}
        companyId={data.workspace.companyId}
        counsellorName={data.session?.fullName ?? "Admission Counsellor"}
        onOpenChange={(o) => !o && setCallLead(null)}
        onSaved={data.refreshAll}
      />

      <ScheduleDemoModal
        lead={demoLeadTarget}
        companyId={data.workspace.companyId}
        mentors={data.availableMentors}
        onOpenChange={(o) => !o && setDemoLeadTarget(null)}
        onScheduled={data.refreshAll}
      />

      <ConfirmAdmissionModal
        lead={admissionLeadTarget}
        companyId={data.workspace.companyId}
        packages={data.packages}
        onOpenChange={(o) => !o && setAdmissionLeadTarget(null)}
        onConfirmed={data.refreshAll}
      />

      <ScheduleFollowupModal
        open={Boolean(scheduleFollowupLeadId)}
        onOpenChange={(o) => !o && setScheduleFollowupLeadId(null)}
        companyId={data.workspace.companyId}
        leadId={scheduleFollowupLeadId ?? ""}
        leadName={
          data.myLeads.find((l) => l.id === scheduleFollowupLeadId)?.leadName ?? "Lead"
        }
        employees={data.workspace.employees}
        defaultAssigneeId={data.session?.userId ?? null}
        onSaved={data.refreshAll}
      />

      <CompleteFollowupModal
        followup={completeFollowup}
        companyId={data.workspace.companyId}
        onOpenChange={(o) => !o && setCompleteFollowup(null)}
        onCompleted={data.refreshAll}
      />
    </div>
  );
};
