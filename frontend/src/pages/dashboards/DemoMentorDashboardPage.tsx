import * as React from "react";
import {
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  GraduationCap,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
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
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  PageHeader,
  PriorityBadge,
  ProgressIndicator,
  SelectField,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  type DataTableColumn,
} from "@/components";
import { toast, useDemoMentorData } from "@/hooks";
import { DemoReportModal } from "@/modules/crm";
import {
  grabDemoBookedStudents,
  selfAssignDemoBookedStudent,
  updateDemoBookingStatus,
} from "@/services";
import type {
  CrmAvailableDemoBookedStudent,
  CrmDemoBookingRecord,
  CrmDemoReportRecord,
  CrmPointTransactionRecord,
  DemoSessionStatus,
  MarketingDateFilterPreset,
} from "@/types";
import {
  formatDate,
  formatDateTime,
  formatPhoneNumber,
  normalizeErrorMessage,
  summarizeDemoStudentOutcomes,
  type DemoStudentOutcomeSummaryItem,
} from "@/utils";

export type DemoMentorSection =
  | "overview"
  | "grab-demos"
  | "student-status"
  | "students"
  | "schedule"
  | "reports"
  | "performance"
  | "points"
  | "profile";

export interface DemoMentorDashboardPageProps {
  section?: DemoMentorSection;
}

const DATE_PRESETS: Array<{ key: MarketingDateFilterPreset; label: string }> = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this_week", label: "This Week" },
  { key: "this_month", label: "This Month" },
  { key: "custom", label: "Custom" },
];

const DEMO_STATUS_OPTIONS: Array<{ value: DemoSessionStatus; label: string }> = [
  { value: "Not Started", label: "Not Started" },
  { value: "Scheduled", label: "Scheduled" },
  { value: "In Progress", label: "In Progress" },
  { value: "Completed", label: "Completed" },
  { value: "Rescheduled", label: "Rescheduled" },
  { value: "Cancelled", label: "Cancelled" },
  { value: "Student Absent", label: "Student Absent" },
];

const SECTION_HEADER: Record<DemoMentorSection, { title: string; subtitle: string }> = {
  overview: {
    title: "Demo Mentor Dashboard",
    subtitle: "Compact overview of your assigned demos, today's sessions, and student status.",
  },
  "grab-demos": {
    title: "Grab Demo Students",
    subtitle: "Demo Booked students awaiting a Demo Mentor. Grab students directly into your schedule.",
  },
  "student-status": {
    title: "Demo Students Status",
    subtitle: "See which demo students confirmed admission, did not take admission, or are pending — and what happened.",
  },
  students: {
    title: "My Demo Students",
    subtitle: "Students strictly assigned to you for demo sessions (isolated from complete CRM leads).",
  },
  schedule: {
    title: "Demo Schedule",
    subtitle: "Today's, upcoming, completed, rescheduled, and cancelled demos with live status tracking.",
  },
  reports: {
    title: "Demo Reports",
    subtitle: "Submit and update structured 10-field evaluation reports with preserved revision history.",
  },
  performance: {
    title: "My Performance",
    subtitle: "Completed demo rate, admission conversion efficiency, and session outcome summary.",
  },
  points: {
    title: "My Points",
    subtitle: "Read-only Demo Mentor conversion points (+10 pts per confirmed admission after your demo).",
  },
  profile: {
    title: "My Profile & Access Scope",
    subtitle: "Verified Supabase session identity and strict Demo Mentor permission boundaries.",
  },
};

export const DemoMentorDashboardPage: React.FC<DemoMentorDashboardPageProps> = ({
  section = "overview",
}) => {
  const data = useDemoMentorData();
  const [selectedReportDemo, setSelectedReportDemo] = React.useState<CrmDemoBookingRecord | null>(
    null,
  );
  const [detailDemo, setDetailDemo] = React.useState<CrmDemoBookingRecord | null>(null);
  const [updatingDemoId, setUpdatingDemoId] = React.useState<string | null>(null);
  const [grabbingLeadId, setGrabbingLeadId] = React.useState<string | null>(null);
  const [isGrabbingBatch, setIsGrabbingBatch] = React.useState(false);
  const [outcomeFilter, setOutcomeFilter] = React.useState<
    "all" | "confirmed" | "pending" | "not_taken"
  >("all");

  const meta = SECTION_HEADER[section];

  const handleStatusUpdate = async (demo: CrmDemoBookingRecord, nextStatus: DemoSessionStatus) => {
    if (!data.workspace.companyId || updatingDemoId) return;
    setUpdatingDemoId(demo.demoId);
    try {
      await updateDemoBookingStatus(data.workspace.companyId, demo.demoId, nextStatus);
      setDetailDemo((prev) =>
        prev && prev.demoId === demo.demoId ? { ...prev, status: nextStatus } : prev,
      );
      toast.success(`Demo status updated to ${nextStatus}`);
      data.refreshAll();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    } finally {
      setUpdatingDemoId(null);
    }
  };

  const handleGrabSingleDemo = async (student: CrmAvailableDemoBookedStudent) => {
    if (!data.workspace.companyId || grabbingLeadId) return;
    setGrabbingLeadId(student.leadId);
    try {
      await selfAssignDemoBookedStudent(data.workspace.companyId, student.leadId);
      toast.success(`Grabbed ${student.studentName || student.parentName} into your demo schedule!`);
      data.refreshAll();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    } finally {
      setGrabbingLeadId(null);
    }
  };

  const handleGrabNextBatchDemos = async () => {
    if (!data.workspace.companyId || isGrabbingBatch) return;
    setIsGrabbingBatch(true);
    try {
      const grabbed = await grabDemoBookedStudents(data.workspace.companyId, 5);
      if (grabbed.length === 0) {
        toast.info("No unassigned Demo Booked students are available right now.");
      } else {
        toast.success(`Grabbed ${grabbed.length} Demo Booked student(s) into your schedule!`);
      }
      data.refreshAll();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    } finally {
      setIsGrabbingBatch(false);
    }
  };

  const studentOutcomes = React.useMemo(
    () => summarizeDemoStudentOutcomes(data.myDemos, data.reportByDemoId),
    [data.myDemos, data.reportByDemoId],
  );

  const filteredOutcomeRows = React.useMemo(() => {
    if (outcomeFilter === "all") return [...studentOutcomes.items];
    return studentOutcomes.items.filter((item) => item.outcomeBucket === outcomeFilter);
  }, [outcomeFilter, studentOutcomes.items]);

  const overviewCards = [
    { label: "Total Assigned", value: data.overview.totalAssigned, icon: GraduationCap },
    { label: "Today's Demos", value: data.overview.todaysDemos, icon: Calendar },
    { label: "Upcoming", value: data.overview.upcomingDemos, icon: Clock },
    { label: "Completed", value: data.overview.completedDemos, icon: CheckCircle2 },
    { label: "Pending Reports", value: data.overview.pendingReports, icon: ClipboardCheck },
    { label: "Admissions Won", value: data.overview.admissionsWon, icon: Award },
    { label: "My Total Points", value: data.overview.totalPoints, icon: Award },
  ];

  const studentDemoColumns: DataTableColumn<CrmDemoBookingRecord>[] = [
    {
      key: "studentName",
      header: "Student Name",
      cell: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.studentName}</p>
          {row.courseInterested ? (
            <p className="text-[11px] text-muted-foreground">{row.courseInterested}</p>
          ) : null}
        </div>
      ),
    },
    { key: "parentName", header: "Parent Name", cell: (r) => r.parentName || "—" },
    {
      key: "primaryPhone",
      header: "Contact Number",
      cell: (r) => formatPhoneNumber(r.primaryPhone),
    },
    {
      key: "scheduledDate",
      header: "Demo Date",
      cell: (r) => `${formatDate(r.scheduledDate)} ${r.scheduledTime}`.trim(),
    },
    {
      key: "status",
      header: "Demo Status",
      cell: (row) => (
        <div className="min-w-36 space-y-1">
          <StatusBadge status={row.status} />
          <SelectField
            value={row.status}
            disabled={updatingDemoId === row.demoId}
            onChange={(val) => {
              if (val && val !== row.status) {
                void handleStatusUpdate(row, val as DemoSessionStatus);
              }
            }}
            options={DEMO_STATUS_OPTIONS}
          />
        </div>
      ),
    },
    {
      key: "admissionStatus",
      header: "Admission",
      cell: (r) => (
        <Badge
          variant={
            r.admissionStatus === "Confirmed"
              ? "success"
              : r.admissionStatus === "Lost"
                ? "destructive"
                : "secondary"
          }
        >
          {r.admissionStatus}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={() => setDetailDemo(row)}>
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Details
          </Button>
          {row.status === "Not Started" || row.status === "Scheduled" || row.status === "Rescheduled" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={updatingDemoId === row.demoId}
              onClick={() => void handleStatusUpdate(row, "In Progress")}
            >
              <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Start
            </Button>
          ) : null}
          {row.status !== "Completed" && row.status !== "Attended" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={updatingDemoId === row.demoId}
              onClick={() => void handleStatusUpdate(row, "Completed")}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Complete
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant={row.hasReport ? "outline" : "default"}
            onClick={() => setSelectedReportDemo(row)}
          >
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {row.hasReport ? "View Report" : "Submit Report"}
          </Button>
        </div>
      ),
    },
  ];

  const outcomeColumns: DataTableColumn<DemoStudentOutcomeSummaryItem<CrmDemoBookingRecord>>[] = [
    {
      key: "studentName",
      header: "Who (Student & Parent)",
      cell: (row) => (
        <div>
          <p className="font-semibold text-foreground">{row.demo.studentName}</p>
          <p className="text-xs text-muted-foreground">
            {row.demo.parentName ? `${row.demo.parentName} · ` : ""}
            {formatPhoneNumber(row.demo.primaryPhone)}
          </p>
          {row.demo.courseInterested ? (
            <p className="text-[11px] text-primary">{row.demo.courseInterested}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "counsellor",
      header: "Counsellor",
      cell: (row) => (
        <span className="text-xs text-foreground">{row.demo.counsellorName || "—"}</span>
      ),
    },
    {
      key: "demoSession",
      header: "Demo Date & Session",
      cell: (row) => (
        <div className="space-y-1">
          <p className="text-xs font-medium text-foreground">
            {formatDate(row.demo.scheduledDate)} {row.demo.scheduledTime}
          </p>
          <StatusBadge status={row.demo.status} />
        </div>
      ),
    },
    {
      key: "outcome",
      header: "Admission Outcome",
      cell: (row) => (
        <Badge
          variant={
            row.outcomeBucket === "confirmed"
              ? "success"
              : row.outcomeBucket === "not_taken"
                ? "destructive"
                : "warning"
          }
        >
          {row.outcomeLabel}
        </Badge>
      ),
    },
    {
      key: "whatHappened",
      header: "What Happened",
      cell: (row) => (
        <p className="max-w-xs text-xs text-muted-foreground">{row.whatHappened}</p>
      ),
    },
    {
      key: "actions",
      header: "Inspect",
      cell: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setDetailDemo(row.demo)}
          >
            View
          </Button>
          <Button
            type="button"
            size="sm"
            variant={row.demo.hasReport ? "outline" : "default"}
            onClick={() => setSelectedReportDemo(row.demo)}
          >
            {row.demo.hasReport ? "View Report" : "Submit Report"}
          </Button>
        </div>
      ),
    },
  ];

  const scheduleColumns: DataTableColumn<CrmDemoBookingRecord>[] = [
    { key: "studentName", header: "Student", cell: (r) => r.studentName },
    { key: "parentName", header: "Parent", cell: (r) => r.parentName || "—" },
    { key: "contact", header: "Contact", cell: (r) => formatPhoneNumber(r.primaryPhone) },
    {
      key: "demoDate",
      header: "Demo Date & Time",
      cell: (r) => `${formatDate(r.scheduledDate)} ${r.scheduledTime}`.trim(),
    },
    { key: "status", header: "Current Status", cell: (r) => <StatusBadge status={r.status} /> },
    {
      key: "updateStatus",
      header: "Update Demo Status",
      cell: (row) => (
        <div className="w-44">
          <SelectField
            value={row.status}
            disabled={updatingDemoId === row.demoId}
            onChange={(val) => void handleStatusUpdate(row, val as DemoSessionStatus)}
            options={DEMO_STATUS_OPTIONS}
          />
        </div>
      ),
    },
  ];

  const reportColumns: DataTableColumn<CrmDemoReportRecord>[] = [
    { key: "studentName", header: "Student", cell: (r) => r.studentName },
    { key: "demoDate", header: "Demo Date", cell: (r) => formatDate(r.demoDate) },
    {
      key: "evaluation",
      header: "Participation / Confidence",
      cell: (r) => `${r.studentParticipation || "—"} · ${r.speakingConfidence || "—"}`,
    },
    {
      key: "recommendation",
      header: "Recommendation",
      cell: (r) => r.admissionRecommendation || "—",
    },
    {
      key: "dates",
      header: "Submitted / Updated",
      cell: (r) => (
        <div className="text-xs text-muted-foreground">
          <div>Submitted: {formatDateTime(r.createdAt)}</div>
          <div>Updated: {formatDateTime(r.updatedAt)}</div>
        </div>
      ),
    },
    {
      key: "edit",
      header: "Action",
      cell: (row) => {
        const linkedDemo = data.myDemos.find((d) => d.demoId === row.demoId) ?? null;
        return (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!linkedDemo}
            onClick={() => {
              if (linkedDemo) setSelectedReportDemo(linkedDemo);
            }}
          >
            View Report
          </Button>
        );
      },
    },
  ];

  const ledgerColumns: DataTableColumn<CrmPointTransactionRecord>[] = [
    {
      key: "type",
      header: "Transaction",
      cell: (r) => (
        <Badge variant={r.transactionType === "Reversal" ? "destructive" : "success"}>
          {r.transactionType}
        </Badge>
      ),
    },
    {
      key: "points",
      header: "Points",
      cell: (r) => (
        <span className="font-semibold text-foreground">{r.points > 0 ? `+${r.points}` : r.points}</span>
      ),
    },
    {
      key: "refs",
      header: "Linked References",
      cell: (r) => (
        <div className="text-[11px] text-muted-foreground">
          <span>Demo: {r.demoId ? r.demoId.slice(0, 8) : "—"}</span> ·{" "}
          <span>Lead: {r.leadId ? r.leadId.slice(0, 8) : "—"}</span> ·{" "}
          <span>Adm: {r.admissionId ? r.admissionId.slice(0, 8) : "—"}</span>
        </div>
      ),
    },
    { key: "reason", header: "Reason", cell: (r) => r.reason },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
    { key: "createdAt", header: "Recorded At", cell: (r) => formatDateTime(r.createdAt) },
  ];

  const availableDemoColumns: DataTableColumn<CrmAvailableDemoBookedStudent>[] = [
    {
      key: "studentName",
      header: "Student Name",
      cell: (row) => (
        <div>
          <p className="font-semibold text-foreground">{row.studentName}</p>
          {row.courseInterested ? (
            <p className="text-[11px] text-primary">{row.courseInterested}</p>
          ) : null}
        </div>
      ),
    },
    { key: "parentName", header: "Parent", cell: (r) => r.parentName || "—" },
    {
      key: "primaryPhone",
      header: "Phone",
      cell: (r) => formatPhoneNumber(r.primaryPhone),
    },
    {
      key: "counsellorName",
      header: "Counsellor",
      cell: (r) => r.counsellorName || "—",
    },
    {
      key: "priority",
      header: "Priority",
      cell: (r) => <PriorityBadge priority={r.priority} />,
    },
    {
      key: "notes",
      header: "Notes",
      cell: (r) => <p className="max-w-xs truncate text-xs text-muted-foreground">{r.notes || "—"}</p>,
    },
    {
      key: "grab",
      header: "Action",
      cell: (row) => (
        <Button
          type="button"
          size="sm"
          disabled={grabbingLeadId === row.leadId}
          onClick={() => void handleGrabSingleDemo(row)}
          className="h-8 gap-1 text-xs"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {grabbingLeadId === row.leadId ? "Grabbing..." : "Grab Student"}
        </Button>
      ),
    },
  ];

  const completedTotal = data.scheduleBuckets.completed.length;
  const demoWinRate =
    completedTotal > 0
      ? Math.min(100, Math.round((data.pointSummary.admissionsWon / completedTotal) * 100))
      : 0;
  const reportCoverage =
    completedTotal > 0
      ? Math.min(
          100,
          Math.round(
            (data.scheduleBuckets.completed.filter((d) => d.hasReport).length / completedTotal) *
              100,
          ),
        )
      : 0;

  const showDateFilter = section === "overview" || section === "students" || section === "performance";

  return (
    <div className="space-y-3">
      {data.isInspectingStaff ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-blue-50/80 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="info">CEO Dashboard View</Badge>
            <span className="font-medium text-foreground">
              Viewing <strong>{data.inspectedStaff?.fullName ?? "Demo Mentor"}</strong>&apos;s Demo
              Mentor Dashboard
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
                { label: "Waytone CRM", href: "/" },
                { label: "Demo Mentor Dashboard" },
              ]
            : [
                { label: "Demo Mentor", href: "/dashboard/mentor" },
                { label: meta.title },
              ]
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {section !== "overview" ? (
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link to="/dashboard/mentor">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Back to Demo Mentor Dashboard
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild size="sm" className="gap-1.5">
                  <Link to="/mentor/grab-demos">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Grab Demo Students ({data.availableDemoStudents.length})
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/mentor/student-status">
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    Demo Students Status ({studentOutcomes.counts.total})
                  </Link>
                </Button>
              </>
            )}
            <Button type="button" variant="outline" size="sm" onClick={data.refreshAll} className="gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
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
          </CardContent>
        </Card>
      ) : null}

      {data.error ? <ErrorState description={data.error} onRetry={data.refreshAll} /> : null}
      {data.isLoading ? <LoadingState label="Loading Demo Mentor records..." rows={4} /> : null}

      {!data.isLoading && !data.error ? (
        <>
          {section === "overview" ? (
            <>
              <section
                aria-label="Demo Mentor Overview Cards"
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7"
              >
                {overviewCards.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Card key={item.label} className="border-border bg-white shadow-2xs">
                      <CardContent className="px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[11px] font-medium text-muted-foreground">
                              {item.label}
                            </p>
                            <p className="text-lg font-bold leading-tight text-foreground tabular-nums">
                              {item.value}
                            </p>
                          </div>
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-secondary text-primary">
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </section>

              <section
                aria-label="Demo Mentor Quick Actions"
                className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5"
              >
                <Button asChild size="sm" className="gap-1.5">
                  <Link to="/mentor/grab-demos">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Grab Demo Students
                    <Badge variant="secondary" className="ml-0.5 px-1.5 py-0 text-[10px]">
                      {data.availableDemoStudents.length}
                    </Badge>
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/mentor/student-status">
                    <UserCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Demo Students Status
                    <Badge variant="secondary" className="ml-0.5 px-1.5 py-0 text-[10px]">
                      {studentOutcomes.counts.pendingAdmission} pending
                    </Badge>
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/mentor/demos">
                    <GraduationCap className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    My Demo Students
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/mentor/schedule">
                    <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Demo Schedule
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/mentor/reports">
                    <ClipboardCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Demo Reports
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/mentor/points">
                    <Award className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    My Points
                  </Link>
                </Button>
              </section>

              <Card className="border-border bg-white shadow-2xs">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">
                        Today&apos;s Assigned Demo Sessions ({data.scheduleBuckets.today.length})
                      </CardTitle>
                      <CardDescription className="text-xs">
                        Update status directly, start/complete sessions, or view & submit demo reports.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-1">
                  {data.scheduleBuckets.today.length === 0 ? (
                    <EmptyState
                      title="No Demos Scheduled Today"
                      description="Demos assigned to you for today appear here."
                      className="py-6"
                    />
                  ) : (
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                      {data.scheduleBuckets.today.map((row) => (
                        <div
                          key={row.demoId}
                          className="rounded-lg border border-border bg-secondary/25 px-3 py-2.5 transition-colors hover:bg-secondary/40"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setDetailDemo(row)}
                              className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <p className="truncate text-sm font-semibold leading-tight text-foreground">
                                {row.studentName || "Demo Student"}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-muted-foreground tabular-nums">
                                {formatPhoneNumber(row.primaryPhone)}
                                {row.courseInterested ? ` · ${row.courseInterested}` : ""}
                              </p>
                              <p className="mt-0.5 truncate text-[11px] font-medium text-primary">
                                {formatDate(row.scheduledDate)}
                                {row.scheduledTime ? ` · ${row.scheduledTime}` : ""}
                              </p>
                            </button>

                            <div className="flex shrink-0 flex-col items-end gap-1">
                              <StatusBadge status={row.status} />
                              <Badge
                                variant={
                                  row.admissionStatus === "Confirmed"
                                    ? "success"
                                    : row.admissionStatus === "Lost"
                                      ? "destructive"
                                      : "secondary"
                                }
                                className="px-1.5 py-0 text-[10px]"
                              >
                                {row.admissionStatus}
                              </Badge>
                            </div>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-border/70 pt-2">
                            <div className="w-36">
                              <SelectField
                                value={row.status}
                                disabled={updatingDemoId === row.demoId}
                                onChange={(val) => {
                                  if (val && val !== row.status) {
                                    void handleStatusUpdate(row, val as DemoSessionStatus);
                                  }
                                }}
                                options={DEMO_STATUS_OPTIONS}
                              />
                            </div>

                            <div className="flex flex-wrap items-center gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setDetailDemo(row)}
                                className="h-8 px-2 text-xs"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                Details
                              </Button>
                              {row.status === "Not Started" ||
                              row.status === "Scheduled" ||
                              row.status === "Rescheduled" ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={updatingDemoId === row.demoId}
                                  onClick={() => void handleStatusUpdate(row, "In Progress")}
                                  className="h-8 px-2 text-xs"
                                >
                                  <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                  Start
                                </Button>
                              ) : null}
                              {row.status !== "Completed" && row.status !== "Attended" ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={updatingDemoId === row.demoId}
                                  onClick={() => void handleStatusUpdate(row, "Completed")}
                                  className="h-8 px-2 text-xs"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Complete
                                </Button>
                              ) : null}
                              <Button
                                type="button"
                                size="sm"
                                variant={row.hasReport ? "outline" : "default"}
                                onClick={() => setSelectedReportDemo(row)}
                                className="h-8 px-2.5 text-xs"
                              >
                                <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                {row.hasReport ? "View Report" : "Submit Report"}
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          ) : null}

          {section === "grab-demos" ? (
            <Card className="border-border bg-white shadow-2xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
                    Available Demo Booked Students ({data.availableDemoStudents.length})
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Demo Booked students without an assigned mentor. Grab one student or grab the next 5 students directly.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={isGrabbingBatch || data.availableDemoStudents.length === 0}
                  onClick={() => void handleGrabNextBatchDemos()}
                  className="gap-1.5"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {isGrabbingBatch ? "Grabbing..." : "Grab Next 5 Demo Students"}
                </Button>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.availableDemoStudents}
                  columns={availableDemoColumns}
                  getRowKey={(r) => r.leadId}
                  searchable
                  searchPlaceholder="Search student, parent, phone, course..."
                  getSearchableText={(r) =>
                    `${r.studentName} ${r.parentName} ${r.primaryPhone} ${r.courseInterested} ${r.counsellorName}`
                  }
                  emptyTitle="No Unassigned Demo Booked Students"
                  emptyDescription="All Demo Booked students are already assigned to Demo Mentors."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "student-status" ? (
            <div className="space-y-4">
              <section
                aria-label="Demo Student Admission Outcome Summary"
                className="grid grid-cols-2 gap-2.5 lg:grid-cols-4"
              >
                {[
                  {
                    key: "all" as const,
                    label: "Total Demo Students",
                    value: studentOutcomes.counts.total,
                    icon: Users,
                    hint: "All students assigned to your demos",
                  },
                  {
                    key: "confirmed" as const,
                    label: "Admission Taken",
                    value: studentOutcomes.counts.admissionTaken,
                    icon: CheckCircle2,
                    hint: "Confirmed admissions after demo",
                  },
                  {
                    key: "pending" as const,
                    label: "Pending Admission",
                    value: studentOutcomes.counts.pendingAdmission,
                    icon: Clock,
                    hint: "Students awaiting decision / follow-up",
                  },
                  {
                    key: "not_taken" as const,
                    label: "Not Taken Admission",
                    value: studentOutcomes.counts.notTakenAdmission,
                    icon: XCircle,
                    hint: "Lost, cancelled, or student absent",
                  },
                ].map((stat) => {
                  const Icon = stat.icon;
                  const active = outcomeFilter === stat.key;
                  return (
                    <button
                      key={stat.key}
                      type="button"
                      onClick={() => setOutcomeFilter(stat.key)}
                      className={`rounded-xl border p-3.5 text-left transition-colors ${
                        active
                          ? "border-primary bg-blue-50"
                          : "border-border bg-white hover:bg-secondary/50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
                        <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                      </div>
                      <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
                        {stat.value}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{stat.hint}</p>
                    </button>
                  );
                })}
              </section>

              <Card className="border-border bg-white shadow-2xs">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    Demo Students — What Happened & Admission Status ({filteredOutcomeRows.length})
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Click the cards above to inspect who confirmed admission, who did not take admission, and who is pending.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <DataTable
                    data={filteredOutcomeRows}
                    columns={outcomeColumns}
                    getRowKey={(r) => r.demo.demoId}
                    searchable
                    searchPlaceholder="Search student, parent, phone, counsellor, or outcome..."
                    getSearchableText={(r) =>
                      `${r.demo.studentName} ${r.demo.parentName} ${r.demo.primaryPhone} ${r.demo.counsellorName} ${r.outcomeLabel} ${r.whatHappened}`
                    }
                    emptyTitle="No Students Match This Filter"
                    emptyDescription="Select another status filter or check when demos are assigned."
                  />
                </CardContent>
              </Card>
            </div>
          ) : null}

          {section === "students" ? (
            <Card className="border-border bg-white shadow-2xs">
              <CardHeader>
                <CardTitle className="text-base">My Demo Students</CardTitle>
                <CardDescription>
                  Strictly filtered to demo assignments owned by your Mentor ID. Access to full CRM leads is blocked.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.filteredDemos}
                  columns={studentDemoColumns}
                  getRowKey={(r) => r.demoId}
                  searchable
                  searchPlaceholder="Search student or parent name..."
                  getSearchableText={(r) => `${r.studentName} ${r.parentName} ${r.primaryPhone} ${r.status}`}
                  emptyTitle="No Assigned Demo Students"
                  emptyDescription="Only students assigned to you for demo classes appear in this table."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "schedule" ? (
            <div className="space-y-4">
              <Card className="border-border bg-white shadow-2xs">
                <CardHeader>
                  <CardTitle className="text-base">Demo Schedule by Status</CardTitle>
                  <CardDescription>
                    Update session statuses cleanly; every transition logs timestamp and your user ID.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Tabs defaultValue="today" className="space-y-4">
                    <TabsList className="flex-wrap">
                      <TabsTrigger value="today">Today&apos;s ({data.scheduleBuckets.today.length})</TabsTrigger>
                      <TabsTrigger value="upcoming">Upcoming ({data.scheduleBuckets.upcoming.length})</TabsTrigger>
                      <TabsTrigger value="completed">Completed ({data.scheduleBuckets.completed.length})</TabsTrigger>
                      <TabsTrigger value="rescheduled">Rescheduled ({data.scheduleBuckets.rescheduled.length})</TabsTrigger>
                      <TabsTrigger value="cancelled">Cancelled / Absent ({data.scheduleBuckets.cancelled.length})</TabsTrigger>
                    </TabsList>
                    <TabsContent value="today">
                      <DataTable data={data.scheduleBuckets.today} columns={scheduleColumns} getRowKey={(r) => r.demoId} emptyTitle="No Demos Today" />
                    </TabsContent>
                    <TabsContent value="upcoming">
                      <DataTable data={data.scheduleBuckets.upcoming} columns={scheduleColumns} getRowKey={(r) => r.demoId} emptyTitle="No Upcoming Demos" />
                    </TabsContent>
                    <TabsContent value="completed">
                      <DataTable data={data.scheduleBuckets.completed} columns={scheduleColumns} getRowKey={(r) => r.demoId} emptyTitle="No Completed Demos" />
                    </TabsContent>
                    <TabsContent value="rescheduled">
                      <DataTable data={data.scheduleBuckets.rescheduled} columns={scheduleColumns} getRowKey={(r) => r.demoId} emptyTitle="No Rescheduled Demos" />
                    </TabsContent>
                    <TabsContent value="cancelled">
                      <DataTable data={data.scheduleBuckets.cancelled} columns={scheduleColumns} getRowKey={(r) => r.demoId} emptyTitle="No Cancelled / Absent Demos" />
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </Card>

              <Card className="border-border bg-white shadow-2xs">
                <CardHeader>
                  <CardTitle className="text-base">Recent Demo Status Change History</CardTitle>
                  <CardDescription>Auditable timestamp & user trail from PostgreSQL.</CardDescription>
                </CardHeader>
                <CardContent>
                  {data.statusHistory.length === 0 ? (
                    <EmptyState title="No Status History Recorded" description="Status changes appear automatically as sessions progress." />
                  ) : (
                    <div className="space-y-2">
                      {data.statusHistory.slice(0, 12).map((h) => (
                        <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs">
                          <div>
                            <span className="font-medium text-foreground">{h.fromStatus ?? "Created"}</span>
                            <span className="mx-1.5 text-muted-foreground">→</span>
                            <Badge variant="outline">{h.toStatus}</Badge>
                          </div>
                          <span className="text-muted-foreground">{formatDateTime(h.changedAt)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          ) : null}

          {section === "reports" ? (
            <div className="space-y-4">
              <Card className="border-border bg-white shadow-2xs">
                <CardHeader>
                  <CardTitle className="text-base">Pending Demo Reports ({data.overview.pendingReports})</CardTitle>
                  <CardDescription>
                    Submit required evaluation reports for completed or in-progress demos.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <DataTable
                    data={data.myDemos.filter((d) => !d.hasReport)}
                    columns={studentDemoColumns}
                    getRowKey={(r) => r.demoId}
                    emptyTitle="All Assigned Demos Have Reports"
                    emptyDescription="Pending demo evaluations appear here until submitted."
                  />
                </CardContent>
              </Card>

              <Card className="border-border bg-white shadow-2xs">
                <CardHeader>
                  <CardTitle className="text-base">Submitted Demo Reports ({data.reports.length})</CardTitle>
                  <CardDescription>
                    Revision history is preserved automatically whenever a report is updated.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <DataTable
                    data={data.reports}
                    columns={reportColumns}
                    getRowKey={(r) => r.id}
                    emptyTitle="No Demo Reports Submitted Yet"
                    emptyDescription="Submitted demo reports will appear here with submission and last-updated dates."
                  />
                </CardContent>
              </Card>
            </div>
          ) : null}

          {section === "performance" ? (
            <div className="grid gap-4 md:grid-cols-3">
              <Card className="border-border bg-white shadow-2xs">
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                    <span>Demo-to-Admission Conversion</span>
                    <TrendingUp className="h-4 w-4 text-primary" />
                  </div>
                  <p className="text-2xl font-bold text-foreground">{demoWinRate}%</p>
                  <ProgressIndicator
                    value={demoWinRate}
                    label={`${data.pointSummary.admissionsWon} won / ${completedTotal} completed`}
                  />
                </CardContent>
              </Card>
              <Card className="border-border bg-white shadow-2xs">
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                    <span>Demo Report Completion</span>
                    <ClipboardCheck className="h-4 w-4 text-primary" />
                  </div>
                  <p className="text-2xl font-bold text-foreground">{reportCoverage}%</p>
                  <ProgressIndicator value={reportCoverage} label="Submitted Reports Coverage" />
                </CardContent>
              </Card>
              <Card className="border-border bg-white shadow-2xs">
                <CardContent className="space-y-2 p-4">
                  <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                    <span>Net Mentor Points</span>
                    <Award className="h-4 w-4 text-primary" />
                  </div>
                  <p className="text-2xl font-bold text-primary">{data.pointSummary.totalPoints} pts</p>
                  <p className="text-xs text-muted-foreground">
                    Admissions Won: {data.pointSummary.admissionsWon}
                  </p>
                </CardContent>
              </Card>
            </div>
          ) : null}

          {section === "points" ? (
            <section className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {[
                  { label: "Today's Points", value: data.pointSummary.todayPoints },
                  { label: "Weekly Points", value: data.pointSummary.weeklyPoints },
                  { label: "Monthly Points", value: data.pointSummary.monthlyPoints },
                  { label: "Total Points", value: data.pointSummary.totalPoints },
                  { label: "Admissions Won", value: data.pointSummary.admissionsWon },
                ].map((stat) => (
                  <Card key={stat.label} className="border-border bg-white shadow-2xs">
                    <CardContent className="p-3.5">
                      <p className="text-[11px] font-medium text-muted-foreground">{stat.label}</p>
                      <p className="mt-1 text-xl font-bold text-foreground">{stat.value}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <Card className="border-border bg-white shadow-2xs">
                <CardHeader>
                  <CardTitle className="text-base">Demo Mentor Point Transactions (Read-Only)</CardTitle>
                  <CardDescription>
                    +10 points are awarded automatically once per confirmed admission matching your conducted demo. Reversals appear automatically if an admission is cancelled.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <DataTable
                    data={data.myMentorPointsLedger}
                    columns={ledgerColumns}
                    getRowKey={(r) => r.id}
                    emptyTitle="No Demo Mentor Point Transactions Yet"
                    emptyDescription="Points are credited strictly upon verified admission confirmation in CRM."
                  />
                </CardContent>
              </Card>
            </section>
          ) : null}

          {section === "profile" ? (
            <Card className="border-border bg-white shadow-2xs">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Demo Mentor Profile & Security Boundaries
                </CardTitle>
                <CardDescription>
                  Verified Supabase identity and strict row-level isolation enforced by PostgreSQL.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Mentor Name</p>
                    <p className="font-semibold text-foreground">{data.session?.fullName ?? "Demo Mentor"}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Assigned Role</p>
                    <p className="font-semibold text-primary">{data.session?.roleLabel ?? "Demo Mentor"}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Email Address</p>
                    <p className="font-medium text-foreground">{data.session?.email || "Authenticated Staff"}</p>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2 text-xs">
                  <div className="rounded-lg border border-border bg-secondary/30 p-3">
                    <p className="mb-1.5 font-semibold text-foreground">Authorized Actions</p>
                    <ul className="space-y-1 text-muted-foreground">
                      <li>• View only demo students assigned to your Mentor ID</li>
                      <li>• Inspect demo students admission outcomes & status</li>
                      <li>• Update assigned demo status & submit/edit your demo reports</li>
                      <li>• View your own conversion points</li>
                    </ul>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/30 p-3">
                    <p className="mb-1.5 font-semibold text-foreground">Blocked Operations (RLS)</p>
                    <ul className="space-y-1 text-muted-foreground">
                      <li>• Cannot view all CRM leads or assign leads</li>
                      <li>• Cannot create staff accounts or change roles</li>
                      <li>• Cannot modify CRM admission statuses or edit point transactions</li>
                      <li>• Cannot view other mentors&apos; private demo reports</li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}

      <Modal open={Boolean(detailDemo)} onOpenChange={(o) => !o && setDetailDemo(null)}>
        <ModalContent className="sm:max-w-lg">
          <ModalHeader>
            <ModalTitle>{detailDemo?.studentName ?? "Demo Details"}</ModalTitle>
            <ModalDescription>Assigned Demo Student Contact & Session Info</ModalDescription>
          </ModalHeader>
          {detailDemo ? (
            <div className="grid gap-2.5 py-2 text-sm">
              <div className="flex justify-between rounded bg-secondary/50 px-3 py-2">
                <span className="text-muted-foreground">Parent Name</span>
                <span className="font-medium text-foreground">{detailDemo.parentName || "—"}</span>
              </div>
              <div className="flex justify-between rounded bg-secondary/50 px-3 py-2">
                <span className="text-muted-foreground">Contact Number</span>
                <span className="font-medium text-foreground">{formatPhoneNumber(detailDemo.primaryPhone)}</span>
              </div>
              <div className="flex justify-between rounded bg-secondary/50 px-3 py-2">
                <span className="text-muted-foreground">Assigned Date</span>
                <span className="font-medium text-foreground">{formatDate(detailDemo.assignedDate)}</span>
              </div>
              <div className="flex justify-between rounded bg-secondary/50 px-3 py-2">
                <span className="text-muted-foreground">Demo Schedule</span>
                <span className="font-medium text-foreground">
                  {formatDate(detailDemo.scheduledDate)} {detailDemo.scheduledTime}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-secondary/50 px-3 py-2">
                <span className="text-muted-foreground">Demo Status</span>
                <div className="flex items-center gap-2">
                  <StatusBadge status={detailDemo.status} />
                  <div className="w-36">
                    <SelectField
                      value={detailDemo.status}
                      disabled={updatingDemoId === detailDemo.demoId}
                      onChange={(val) => {
                        if (val && val !== detailDemo.status) {
                          void handleStatusUpdate(detailDemo, val as DemoSessionStatus);
                        }
                      }}
                      options={DEMO_STATUS_OPTIONS}
                    />
                  </div>
                </div>
              </div>
              <div className="flex justify-between rounded bg-secondary/50 px-3 py-2">
                <span className="text-muted-foreground">Admission Status</span>
                <Badge
                  variant={
                    detailDemo.admissionStatus === "Confirmed"
                      ? "success"
                      : detailDemo.admissionStatus === "Lost"
                        ? "destructive"
                        : "secondary"
                  }
                >
                  {detailDemo.admissionStatus}
                </Badge>
              </div>
              {detailDemo.notes ? (
                <div className="rounded border border-border bg-secondary/30 p-3 text-xs">
                  <p className="font-semibold text-foreground">Session Notes</p>
                  <p className="mt-1 text-muted-foreground">{detailDemo.notes}</p>
                </div>
              ) : null}
            </div>
          ) : null}
          <ModalFooter>
            <Button type="button" variant="outline" size="sm" onClick={() => setDetailDemo(null)}>
              Close
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <DemoReportModal
        demo={selectedReportDemo}
        existingReport={
          selectedReportDemo ? data.reportByDemoId.get(selectedReportDemo.demoId) ?? null : null
        }
        companyId={data.workspace.companyId}
        onOpenChange={(open) => {
          if (!open) setSelectedReportDemo(null);
        }}
        onSaved={data.refreshAll}
      />
    </div>
  );
};
