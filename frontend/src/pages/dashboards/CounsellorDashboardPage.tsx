import * as React from "react";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  HelpCircle,
  LayoutGrid,
  List,
  Lock,
  MessageSquarePlus,
  PhoneCall,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
  X,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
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
  MultiStatusFilter,
  PageHeader,
  PriorityBadge,
  RecordFormModal,
  SelectField,
  StatusBadge,
  Switch,
  TextareaField,
  TextInputField,
  type DataTableColumn,
} from "@/components";
import { toast, useCounsellorData } from "@/hooks";
import {
  AdmissionInvoiceModal,
  CompactLeadCard,
  CompleteFollowupModal,
  ConfirmAdmissionModal,
  CounsellorAddLeadModal,
  CounsellorCallReportModal,
  CounsellorLeadingPointsCard,
  CounsellorReportGraphCard,
  CounsellorRevenueBox,
  GrabNext10Modal,
  LeadDeleteRequestModal,
  LostReasonSelector,
  PostProcessingTrackerCard,
  RescheduleFollowupCalendarModal,
  ScheduleDemoModal,
  ScheduleFollowupModal,
  WhatsAppFollowupModal,
} from "@/modules/crm";
import {
  addWaytoneLeadNote,
  changeWaytoneLeadStage,
  createOrGetLeadLossReason,
  markWaytoneLeadLost,
  selfAssignAvailableLead,
  submitCrmFaqQuestion,
  updateLeadPriorityValue,
} from "@/services";
import {
  WAYTONE_CRM_STAGE_NAMES,
  type CounsellorReportPeriod,
  type CrmAdmissionRecord,
  type CrmAvailableUnassignedLead,
  type CrmDemoBookingRecord,
  type CrmFaqQuestionRecord,
  type CrmFollowupItem,
  type CrmLeadPriority,
  type CrmLeadRecord,
  type CrmPointTransactionRecord,
} from "@/types";
import {
  buildCounsellorTodayReportText,
  calculateAdmissionFeeSummary,
  cn,
  formatAdmissionInvoiceNumber,
  formatCurrencyINR,
  formatDate,
  formatDateTime,
  formatLeadStatusOptionLabel,
  formatPhoneNumber,
  getLeadCardStageSortOrder,
  isLeadEligibleForLostStage,
  isLeadGrabLockedForUser,
  matchesLeadStatusFilter,
  normalizeErrorMessage,
  OTHER_LOSS_REASON_VALUE,
  parseAdmissionInvoiceMeta,
  resolveLeadCanonicalStage,
  resolveLeadStageGroup,
  shouldHideNotInterestedOption,
  toIstDateIso,
  validateRequired,
  WAYTONE_CALL_OUTCOME_STATUSES,
  WAYTONE_THREE_STAGE_GROUPS,
  type AdmissionInvoiceData,
  type CounsellorOverviewMetricKey,
  type CounsellorOverviewPeriodKey,
} from "@/utils";

export type CounsellorSection =
  | "overview"
  | "my-leads"
  | "grab-leads"
  | "available-leads"
  | "add-lead"
  | "to-call"
  | "follow-ups"
  | "vacation-data"
  | "demos"
  | "admissions"
  | "reports"
  | "points"
  | "revenue"
  | "scoreboard"
  | "faq-search"
  | "ask-question"
  | "profile";

export interface CounsellorDashboardPageProps {
  section?: CounsellorSection;
}

const LEAD_STATUS_CHOICES: readonly string[] = [
  ...WAYTONE_CRM_STAGE_NAMES,
  "Already Admission Done",
];

const PRIORITY_CHOICES: Array<{ value: CrmLeadPriority; label: string }> = [
  { value: "HOT", label: "Hot" },
  { value: "WARM", label: "Warm" },
  { value: "COLD", label: "Cold" },
  { value: "NORMAL", label: "Normal" },
  { value: "DEAD", label: "Dead" },
];

const REPORT_PERIOD_TABS: Array<{ key: CounsellorReportPeriod; label: string }> = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "total", label: "Total" },
  { key: "custom", label: "Custom" },
];

const SECTION_META: Record<CounsellorSection, { title: string; subtitle: string }> = {
  overview: {
    title: "Academic Counsellor Dashboard",
    subtitle: "Fast daily calling workspace, priority follow-ups, and points progress.",
  },
  "my-leads": {
    title: "My Leads",
    subtitle: "Assigned leads ordered by latest activity. Lost leads hidden by default.",
  },
  "grab-leads": {
    title: "Grab Next 10 Unassigned Leads",
    subtitle: "Preview and assign up to 10 oldest unassigned leads in FIFO order.",
  },
  "available-leads": {
    title: "Available Unassigned Leads Pool",
    subtitle: "Browse eligible unassigned leads and self-assign individual records.",
  },
  "add-lead": {
    title: "Add New Lead",
    subtitle: "Create a new enquiry and auto-assign it to yourself with initial history.",
  },
  "to-call": {
    title: "To Call Queue",
    subtitle: "Overdue follow-ups highlighted first. Tap Call to log a required note.",
  },
  "follow-ups": {
    title: "Scheduled Follow-ups",
    subtitle: "Complete or reschedule follow-up actions in Asia/Kolkata (IST).",
  },
  "vacation-data": {
    title: "Vacation Data Store",
    subtitle: "Leads set to Call in Vacation / 3 Month Later (excluded from Processing Leads & To Call Queue).",
  },
  demos: {
    title: "Demo Bookings & Returned Demos",
    subtitle: "Track scheduled demos and continue follow-ups after mentor reports.",
  },
  admissions: {
    title: "Confirmed Admissions",
    subtitle: "Admissions closed by you with recorded package and payment summaries.",
  },
  reports: {
    title: "Counsellor Reports",
    subtitle: "Day, Week, Month, Total, and Custom performance metrics and exports.",
  },
  points: {
    title: "My Points Ledger",
    subtitle: "Milestone credits: +5 Demo Booked · +5 Closing After Demo · +10 Direct Admission.",
  },
  revenue: {
    title: "Revenue Details",
    subtitle: "Month-based earnings: Connected Calls (2 pts / ₹2 per call) + 10% Admission Paid Fees commission.",
  },
  scoreboard: {
    title: "Academic Counsellor Leading Points",
    subtitle: "Counsellor rankings by Call Connect, Processing Stage, Demo, Admission & Low Dead/Stuck across Today, Week, Month, Year, and Total.",
  },
  "faq-search": {
    title: "FAQ Search",
    subtitle: "Quick reference answers for live parent calls.",
  },
  "ask-question": {
    title: "Ask Marketing Head",
    subtitle: "Submit unanswered parent questions to Marketing Head.",
  },
  profile: {
    title: "My Profile",
    subtitle: "Verified Academic Counsellor account and access scope.",
  },
};

export const CounsellorDashboardPage: React.FC<CounsellorDashboardPageProps> = ({
  section = "overview",
}) => {
  const data = useCounsellorData();
  const [searchParams] = useSearchParams();

  const [isGrabOpen, setIsGrabOpen] = React.useState(false);
  const [isAddLeadOpen, setIsAddLeadOpen] = React.useState(false);
  const [callLead, setCallLead] = React.useState<CrmLeadRecord | null>(null);
  const [waLead, setWaLead] = React.useState<CrmLeadRecord | null>(null);
  const [deleteLeadTarget, setDeleteLeadTarget] = React.useState<CrmLeadRecord | null>(null);
  const [invoiceTarget, setInvoiceTarget] = React.useState<AdmissionInvoiceData | null>(null);
  const [demoLeadTarget, setDemoLeadTarget] = React.useState<CrmLeadRecord | null>(null);
  const [admissionLeadTarget, setAdmissionLeadTarget] = React.useState<CrmLeadRecord | null>(null);
  const [lostLeadTarget, setLostLeadTarget] = React.useState<CrmLeadRecord | null>(null);
  const [lostTargetStatusLabel, setLostTargetStatusLabel] = React.useState<"Lost" | "Not Interested">("Lost");
  const [lostReasonSelection, setLostReasonSelection] = React.useState("");
  const [lostCustomReasonText, setLostCustomReasonText] = React.useState("");
  const [lostNotesInput, setLostNotesInput] = React.useState("");
  const [lostReasonError, setLostReasonError] = React.useState<string | null>(null);
  const [lostSaving, setLostSaving] = React.useState(false);
  const [completeFollowup, setCompleteFollowup] = React.useState<CrmFollowupItem | null>(null);
  const [scheduleFollowupLeadId, setScheduleFollowupLeadId] = React.useState<string | null>(null);
  const [rescheduleCalendarLead, setRescheduleCalendarLead] = React.useState<CrmLeadRecord | null>(null);
  const [selfAssigningId, setSelfAssigningId] = React.useState<string | null>(null);
  const [updatingStageLeadId, setUpdatingStageLeadId] = React.useState<string | null>(null);
  const [topSlideIndex, setTopSlideIndex] = React.useState(0);

  const slidesCount = data.yesterdayTopSlides.length;
  React.useEffect(() => {
    if (section !== "overview" || slidesCount <= 1) return;
    const timer = window.setInterval(() => {
      setTopSlideIndex((prev) => (prev + 1) % slidesCount);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [section, slidesCount]);

  const activeTopSlide =
    data.yesterdayTopSlides[topSlideIndex % Math.max(1, slidesCount)] ?? data.yesterdayTopSlides[0];

  const [myLeadsView, setMyLeadsView] = React.useState<"cards" | "table">("cards");
  const [showTodayCalls, setShowTodayCalls] = React.useState(false);
  const [selectedMetricKey, setSelectedMetricKey] =
    React.useState<CounsellorOverviewMetricKey | null>(null);
  const [showOverviewGraph, setShowOverviewGraph] = React.useState(false);
  const [toCallSearch, setToCallSearch] = React.useState("");

  const selectedOverviewBucket = React.useMemo(() => {
    if (!selectedMetricKey) return null;
    const found = data.overviewMetricBuckets.find((b) => b.key === selectedMetricKey) ?? null;
    if (!found) return null;
    return {
      ...found,
      leads: [...found.leads].sort(
        (a, b) => getLeadCardStageSortOrder(a) - getLeadCardStageSortOrder(b),
      ),
    };
  }, [data.overviewMetricBuckets, selectedMetricKey]);
  const [toCallStatusFilters, setToCallStatusFilters] = React.useState<string[]>(() =>
    searchParams.get("view") === "processing_pending"
      ? ["Not Started Stage", "Processing Stage"]
      : [],
  );
  const [copiedTodayReport, setCopiedTodayReport] = React.useState(false);

  // First-time dismissible onboarding hint per user
  const onboardingStorageKey = `waytone_counsellor_hint_v1_${data.session?.userId ?? "anon"}`;
  const [dismissedHintKey, setDismissedHintKey] = React.useState<string | null>(null);
  const hintDismissed = React.useMemo(() => {
    if (dismissedHintKey === onboardingStorageKey) return true;
    try {
      return window.localStorage.getItem(onboardingStorageKey) === "1";
    } catch {
      return false;
    }
  }, [dismissedHintKey, onboardingStorageKey]);

  const dismissOnboardingHint = () => {
    setDismissedHintKey(onboardingStorageKey);
    try {
      window.localStorage.setItem(onboardingStorageKey, "1");
    } catch {
      // Ignore storage failures
    }
  };

  // Apply ?stage= filter when jumping from pipeline summary pills
  const { setHideLostLeads, setStatusFilters } = data;
  React.useEffect(() => {
    const stageParam = searchParams.get("stage");
    if (section === "my-leads" && stageParam) {
      setStatusFilters([stageParam]);
      if (stageParam === "Lost" || stageParam === "Not Interested" || stageParam === "Wrong Lead") {
        setHideLostLeads(false);
      }
    }
  }, [searchParams, section, setHideLostLeads, setStatusFilters]);

  // FAQ search & Ask a question local states
  const [faqSearch, setFaqSearch] = React.useState("");
  const [faqCategoryFilter, setFaqCategoryFilter] = React.useState("all");
  const [askCategory, setAskCategory] = React.useState("Admissions");
  const [askQuestion, setAskQuestion] = React.useState("");
  const [askDetails, setAskDetails] = React.useState("");
  const [askError, setAskError] = React.useState<string | null>(null);
  const [isAsking, setIsAsking] = React.useState(false);

  const meta = SECTION_META[section];
  const counsellorDisplayName =
    data.inspectedStaff?.fullName ?? data.session?.fullName ?? "Academic Counsellor";

  const handleCopyTodayReport = async () => {
    const reportText = buildCounsellorTodayReportText({
      ...data.overview.todayReportSummary,
      counsellorName: counsellorDisplayName,
    });
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(reportText);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = reportText;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopiedTodayReport(true);
      toast.success("Today's report copied to clipboard!");
      window.setTimeout(() => setCopiedTodayReport(false), 2500);
    } catch (err) {
      toast.error(normalizeErrorMessage(err, "Unable to copy today's report."));
    }
  };

  const handleStageChange = async (lead: CrmLeadRecord, targetLabel: string) => {
    if (!data.workspace.companyId) return;

    if (
      targetLabel === "Demo Booked" ||
      targetLabel === "Demo Scheduled" ||
      targetLabel === "To Demo"
    ) {
      setDemoLeadTarget(lead);
      return;
    }
    if (targetLabel === "Admission" || targetLabel === "Admission Won") {
      setAdmissionLeadTarget(lead);
      return;
    }
    if (targetLabel === "Lost" || targetLabel === "Not Interested") {
      if (targetLabel === "Lost" && !isLeadEligibleForLostStage(lead)) {
        toast.error(
          "Lost status is only allowed after the lead enters a Processing stage (Follow-up, Demo Booked, Demo Completed, or Interest).",
        );
        return;
      }
      setLostTargetStatusLabel(targetLabel);
      setLostReasonSelection("");
      setLostCustomReasonText("");
      setLostNotesInput("");
      setLostReasonError(null);
      setLostLeadTarget(lead);
      return;
    }

    const lowerTarget = targetLabel.toLowerCase();
    const stageMatch =
      data.workspace.stages.find((s) => s.name.toLowerCase() === lowerTarget) ??
      (lowerTarget === "interest"
        ? data.workspace.stages.find((s) => s.name.toLowerCase() === "interested")
        : lowerTarget === "switch off"
          ? data.workspace.stages.find((s) => s.name.toLowerCase() === "switched off")
          : lowerTarget === "wrong lead"
            ? data.workspace.stages.find((s) => s.name.toLowerCase() === "wrong data")
            : undefined);

    if (!stageMatch) {
      if (lowerTarget === "call in vacation") {
        setUpdatingStageLeadId(lead.id);
        try {
          await changeWaytoneLeadStage(
            data.workspace.companyId,
            lead.id,
            "name:Call in Vacation",
            "Moved to Vacation Data store (no follow-up date required)",
          );
          toast.success("Moved to Vacation Data store (removed from Processing Leads).");
          data.refreshAll();
        } catch (err) {
          toast.error(normalizeErrorMessage(err));
        } finally {
          setUpdatingStageLeadId(null);
        }
        return;
      }
      if (
        (WAYTONE_CALL_OUTCOME_STATUSES as readonly string[]).includes(targetLabel) ||
        targetLabel === "Call Not Connected"
      ) {
        const callOutcome = targetLabel === "Call Not Connected" ? "Not Connected" : targetLabel;
        setUpdatingStageLeadId(lead.id);
        try {
          await addWaytoneLeadNote(
            data.workspace.companyId,
            lead.id,
            `Lead status updated to ${targetLabel}`,
            "Call",
            callOutcome,
          );
          toast.success(`Status saved: ${targetLabel}`);
          data.refreshAll();
        } catch (err) {
          toast.error(normalizeErrorMessage(err));
        } finally {
          setUpdatingStageLeadId(null);
        }
        return;
      }
      toast.error(`Pipeline stage "${targetLabel}" not configured.`);
      return;
    }
    if (lead.stageId === stageMatch.id) {
      return;
    }

    setUpdatingStageLeadId(lead.id);
    try {
      await changeWaytoneLeadStage(
        data.workspace.companyId,
        lead.id,
        stageMatch.id,
        `Academic Counsellor updated status to ${stageMatch.name}`,
      );
      toast.success(
        stageMatch.name.trim().toLowerCase() === "call in vacation"
          ? "Moved to Vacation Data store (removed from Processing Leads)."
          : `Stage saved: ${stageMatch.name}`,
      );
      data.refreshAll();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    } finally {
      setUpdatingStageLeadId(null);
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
    const targetLead = data.availableLeads.find((l) => l.leadId === leadId);
    if (targetLead && isLeadGrabLockedForUser(targetLead, data.effectiveUserId)) {
      toast.error("This protected lead is restricted to selected Academic Counsellors.");
      return;
    }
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

  const myLeadColumns: DataTableColumn<CrmLeadRecord>[] = [
    {
      key: "parentName",
      header: "Parent / Student",
      cell: (row) => (
        <Link to={`/crm/leads/${row.id}`} className="font-medium text-primary hover:underline">
          {row.studentName || row.parentName || row.leadName}
        </Link>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      cell: (row) => formatPhoneNumber(row.primaryPhone),
    },
    {
      key: "notes",
      header: "Latest Note",
      cell: (row) => (
        <span className="block max-w-[200px] truncate text-xs text-muted-foreground" title={row.notes}>
          {row.notes || "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => {
        const displayStage = resolveLeadCanonicalStage(row);
        const hideNotInterested = shouldHideNotInterestedOption(row);
        const rowOptions = LEAD_STATUS_CHOICES.filter((s) => {
          if (s === "Lost") return isLeadEligibleForLostStage(row) || displayStage === "Lost";
          if (s === "Not Interested" && hideNotInterested && displayStage !== "Not Interested") {
            return false;
          }
          return true;
        }).map((s) => ({ value: s, label: formatLeadStatusOptionLabel(s) }));
        return (
          <div className="w-36">
            <SelectField
              value={displayStage}
              onChange={(val) => void handleStageChange(row, val)}
              options={rowOptions}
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
      key: "nextFollowup",
      header: "Follow-up",
      cell: (row) => (row.nextFollowupDate ? formatDate(row.nextFollowupDate) : "—"),
    },
    {
      key: "actions",
      header: "Actions",
      cell: (row) => (
        <div className="flex flex-wrap gap-1">
          <Button type="button" size="sm" onClick={() => setCallLead(row)} className="h-7 px-2 text-xs">
            Call
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setWaLead(row)}
            className="h-7 px-2 text-xs"
          >
            WhatsApp
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setDeleteLeadTarget(row)}
            className="h-7 border-destructive/40 px-2 text-xs text-destructive hover:bg-destructive/10"
          >
            {data.session?.role === "ceo" ? "Delete" : "Request Delete"}
          </Button>
        </div>
      ),
    },
  ];

  const availableColumns: DataTableColumn<CrmAvailableUnassignedLead>[] = [
    { key: "parentName", header: "Parent Name", cell: (r) => r.parentName || r.leadName },
    { key: "phone", header: "Phone Number", cell: (r) => formatPhoneNumber(r.phone) },
    { key: "studentName", header: "Student", cell: (r) => r.studentName || "—" },
    { key: "course", header: "Course", cell: (r) => r.courseInterested || "—" },
    { key: "source", header: "Source", cell: (r) => r.sourceName },
    { key: "priority", header: "Priority", cell: (r) => <PriorityBadge priority={r.priority} /> },
    { key: "createdAt", header: "Queued At", cell: (r) => formatDateTime(r.createdAt) },
    {
      key: "grab",
      header: "Action",
      cell: (r) =>
        isLeadGrabLockedForUser(r, data.effectiveUserId) ? (
          <Badge
            variant="outline"
            className="gap-1 border-slate-300 bg-slate-100 text-slate-700"
            title="Protected data — restricted to selected Academic Counsellors"
          >
            <Lock className="h-3 w-3" aria-hidden="true" />
            Protected
          </Badge>
        ) : (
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
      cell: (r) => {
        const d = toIstDateIso(r.scheduledDate || r.followupDate);
        const isOverdue = r.status === "Scheduled" && Boolean(d) && d < data.todayIso;
        return (
          <div className="flex items-center gap-1.5">
            <Link to={`/crm/leads/${r.leadId}`} className="font-medium text-primary hover:underline">
              {r.leadName}
            </Link>
            {isOverdue ? <Badge variant="destructive">Overdue</Badge> : null}
          </div>
        );
      },
    },
    { key: "phone", header: "Phone", cell: (r) => formatPhoneNumber(r.primaryPhone) },
    { key: "date", header: "Scheduled (IST)", cell: (r) => `${formatDate(r.scheduledDate)} ${r.scheduledTime}`.trim() },
    { key: "status", header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
    {
      key: "act",
      header: "Actions",
      cell: (row) => (
        <div className="flex flex-wrap gap-1.5">
          {row.status === "Scheduled" ? (
            <Button type="button" size="sm" onClick={() => setCompleteFollowup(row)} className="h-7 px-2 text-xs">
              Complete
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setScheduleFollowupLeadId(row.leadId)}
            className="h-7 px-2 text-xs"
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
      header: "Mentor Feedback",
      cell: (r) => {
        const rep = data.demoReportsByDemoId.get(r.demoId);
        if (!rep) {
          return <span className="text-xs text-muted-foreground">Awaiting Mentor Report</span>;
        }
        return (
          <div className="max-w-xs space-y-0.5 text-xs">
            <p className="font-medium text-foreground">{rep.admissionRecommendation || "Report Submitted"}</p>
            <p className="text-muted-foreground">{rep.mentorRemarks}</p>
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
            {leadObj ? (
              <Button type="button" size="sm" onClick={() => setAdmissionLeadTarget(leadObj)} className="h-7 px-2 text-xs">
                Confirm Admission
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setScheduleFollowupLeadId(row.leadId)}
              className="h-7 px-2 text-xs"
            >
              Follow-up
            </Button>
          </div>
        );
      },
    },
  ];

  const admissionColumns: DataTableColumn<CrmAdmissionRecord>[] = [
    {
      key: "student",
      header: "Student & Parent",
      cell: (r) => {
        const meta = parseAdmissionInvoiceMeta(r.admissionNotes);
        const leadPhone =
          meta.phoneNumber ||
          data.workspace.leads.find((l) => l.id === r.leadId)?.primaryPhone ||
          "";
        return (
          <div>
            <p className="font-medium text-foreground">{r.studentName}</p>
            <p className="text-xs text-muted-foreground">
              {leadPhone ? formatPhoneNumber(leadPhone) : r.parentName || "—"}
            </p>
          </div>
        );
      },
    },
    { key: "package", header: "Course / Package", cell: (r) => r.packageName },
    {
      key: "amount",
      header: "Package Fee",
      cell: (r) => {
        const meta = parseAdmissionInvoiceMeta(r.admissionNotes);
        const gross = meta.grossPackageAmount ?? r.packageAmount;
        const disc = meta.discountAmount ?? 0;
        return (
          <div>
            <span>{formatCurrencyINR(gross)}</span>
            {disc > 0 ? (
              <p className="text-[10px] text-amber-700">Disc: -{formatCurrencyINR(disc)}</p>
            ) : null}
          </div>
        );
      },
    },
    { key: "paid", header: "Paid", cell: (r) => formatCurrencyINR(r.paidAmount) },
    {
      key: "balance",
      header: "Balance",
      cell: (r) => (
        <span className={r.balanceAmount > 0 ? "font-semibold text-amber-700" : "font-semibold text-emerald-700"}>
          {formatCurrencyINR(r.balanceAmount)}
        </span>
      ),
    },
    { key: "mode", header: "Payment Mode", cell: (r) => `${r.paymentMode} · ${formatDate(r.paymentDate)}` },
    {
      key: "invoice",
      header: "Invoice",
      cell: (r) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 gap-1 px-2 text-xs"
          onClick={() => {
            const meta = parseAdmissionInvoiceMeta(r.admissionNotes);
            const matchedLead = data.workspace.leads.find((l) => l.id === r.leadId);
            const grossPackage = meta.grossPackageAmount ?? r.packageAmount;
            const discountAmount = meta.discountAmount ?? 0;
            const calc = calculateAdmissionFeeSummary({
              packageAmount: grossPackage,
              discountAmount,
              feesPaid: r.paidAmount,
            });
            setInvoiceTarget({
              invoiceNumber: formatAdmissionInvoiceNumber(r.id, r.paymentDate),
              admissionId: r.id,
              studentName: r.studentName,
              phoneNumber: meta.phoneNumber || matchedLead?.primaryPhone || "",
              parentName: r.parentName,
              packageName: r.packageName,
              packageAmount: calc.packageAmount,
              discountAmount: calc.discountAmount,
              netPayableAmount: calc.netPayableAmount,
              feesPaid: calc.feesPaid,
              balanceAmount: calc.balanceAmount,
              paymentDate: r.paymentDate,
              paymentMode: r.paymentMode,
              transactionReference: r.transactionReference,
              notes: meta.cleanNotes,
              counsellorName: r.counsellorName,
            });
          }}
        >
          <Receipt className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          Get Invoice
        </Button>
      ),
    },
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

  const filteredToCallQueue = React.useMemo(() => {
    const q = toCallSearch.trim().toLowerCase();
    return data.toCallLeads.filter((l) => {
      if (!matchesLeadStatusFilter(l, toCallStatusFilters)) return false;
      if (!q) return true;
      return `${l.leadName} ${l.parentName} ${l.studentName} ${l.primaryPhone} ${l.notes}`
        .toLowerCase()
        .includes(q);
    });
  }, [data.toCallLeads, toCallSearch, toCallStatusFilters]);

  const toCallStageGroupCounts = React.useMemo(() => {
    const counts = {
      "Not Started Stage": 0,
      "Processing Stage": 0,
      "Stuck Stage": 0,
    };
    for (const lead of data.toCallLeads) {
      const grp = resolveLeadStageGroup(lead);
      if (grp === "Not Started Stage" || grp === "Processing Stage" || grp === "Stuck Stage") {
        counts[grp] += 1;
      }
    }
    return counts;
  }, [data.toCallLeads]);

  const myLeadsStageGroupCounts = React.useMemo(() => {
    const counts = {
      "Not Started Stage": 0,
      "Processing Stage": 0,
      "Stuck Stage": 0,
    };
    for (const lead of data.myLeads) {
      const grp = resolveLeadStageGroup(lead);
      if (grp === "Not Started Stage" || grp === "Processing Stage" || grp === "Stuck Stage") {
        counts[grp] += 1;
      }
    }
    return counts;
  }, [data.myLeads]);

  const sortedMyFollowups = React.useMemo(() => {
    return [...data.myFollowups].sort((a, b) => {
      if (a.status === "Scheduled" && b.status !== "Scheduled") return -1;
      if (a.status !== "Scheduled" && b.status === "Scheduled") return 1;
      const ad = toIstDateIso(a.scheduledDate || a.followupDate) || "9999-12-31";
      const bd = toIstDateIso(b.scheduledDate || b.followupDate) || "9999-12-31";
      return ad.localeCompare(bd);
    });
  }, [data.myFollowups]);

  const isCeoOrManager =
    (data.session?.role === "ceo" || data.session?.role === "marketing_manager") &&
    !data.isInspectingStaff;

  return (
    <div className={section === "overview" ? "space-y-3" : "space-y-4"}>
      {data.isInspectingStaff ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-blue-50/80 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="info">CEO Dashboard View</Badge>
            <span className="font-medium text-foreground">
              Viewing <strong>{counsellorDisplayName}</strong>&apos;s Academic Counsellor Dashboard
            </span>
          </div>
          <Button asChild type="button" size="sm" variant="outline" className="h-7 px-2.5 text-xs">
            <Link to="/admin/users">← Back to Staff Accounts</Link>
          </Button>
        </div>
      ) : null}
      {section === "overview" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-2 py-1.5 sm:px-3 sm:py-2">
          <div className="hidden min-w-0 flex-1 sm:block">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
              <span className="font-bold text-foreground truncate">{counsellorDisplayName}</span>
              <span className="text-xs font-medium text-primary">Academic Counsellor</span>
              <span className="text-xs text-muted-foreground">
                · Today: {data.overview.todaysCalls} calls done · {data.overview.followupsToday} follow-ups due · {data.overview.myTotalPoints} pts
              </span>
            </div>
          </div>
          <div className="flex w-full flex-wrap items-center justify-between gap-1.5 sm:w-auto sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={data.refreshAll}
              className="h-8 gap-1 px-2 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAddLeadOpen(true)}
              className="h-8 gap-1 px-2.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Lead
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                void handleCopyTodayReport();
              }}
              className="h-8 gap-1 border-primary/30 px-2.5 text-xs font-medium text-primary hover:bg-secondary"
            >
              {copiedTodayReport ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedTodayReport ? "Copied Report" : "Get My Today Report"}
            </Button>
          </div>
        </div>
      ) : (
        <PageHeader
          title={meta.title}
          description={meta.subtitle}
          breadcrumbs={[
            { label: "Academic Counsellor", href: "/dashboard/counsellor" },
            { label: meta.title },
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              <Button type="button" variant="outline" size="sm" onClick={data.refreshAll} className="h-8 gap-1 text-xs">
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => setIsAddLeadOpen(true)} className="h-8 gap-1 text-xs">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Lead
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void handleCopyTodayReport();
                }}
                className="h-8 gap-1 border-primary/30 text-xs font-medium text-primary hover:bg-secondary"
              >
                {copiedTodayReport ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {copiedTodayReport ? "Copied Report" : "Get My Today Report"}
              </Button>
              <Button type="button" size="sm" onClick={() => setIsGrabOpen(true)} className="h-8 gap-1 text-xs">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Grab Next 10 Leads ({data.availableLeads.length})
              </Button>
            </div>
          }
        />
      )}

      {data.error ? <ErrorState description={data.error} /> : null}
      {data.isLoading ? <LoadingState label="Loading Academic Counsellor workspace..." rows={3} /> : null}

      {!data.isLoading ? (
        <>
          {section === "overview" ? (
            <>
              {!hintDismissed ? (
                <div className="flex items-start justify-between gap-2 rounded-lg border border-primary/25 bg-secondary/70 px-3 py-2 text-xs text-foreground">
                  <p className="leading-snug">
                    <span className="font-semibold text-primary">First-time guide:</span>{" "}
                    1. Start with &quot;To Call Today&quot; (red cards are overdue) → 2. Tap{" "}
                    <span className="font-semibold">Call</span> and save a compulsory note → 3. Set next follow-up date.
                  </p>
                  <button
                    type="button"
                    onClick={dismissOnboardingHint}
                    aria-label="Dismiss guide"
                    className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-card hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              {/* Section 1 (Top): Grab Next 10 Leads & Yesterday Top Performer Slider */}
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <Button
                  type="button"
                  onClick={() => setIsGrabOpen(true)}
                  className="h-9 justify-between px-3 text-xs font-semibold sm:h-10 sm:px-4 sm:text-sm"
                >
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Grab Next 10 Leads
                  </span>
                  <span className="rounded bg-white/20 px-2 py-0.5 text-[11px]">
                    {data.availableLeads.length} queued
                  </span>
                </Button>

                {activeTopSlide ? (
                  <div
                    aria-label="Yesterday Top Performer"
                    className="flex h-9 items-center justify-between gap-2 rounded-lg border border-amber-300/70 bg-amber-50/70 px-2.5 sm:h-10 sm:px-3"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                      <span className="shrink-0 rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
                        Yesterday {activeTopSlide.categoryLabel}
                      </span>
                      <span className="truncate text-xs font-bold text-slate-900">
                        {activeTopSlide.performerName}
                      </span>
                      {activeTopSlide.count > 0 ? (
                        <span className="shrink-0 text-[11px] font-semibold text-amber-800 tabular-nums">
                          · {activeTopSlide.count} {activeTopSlide.unitLabel}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <div className="hidden items-center gap-1 sm:flex">
                        {data.yesterdayTopSlides.map((sl, idx) => (
                          <button
                            key={sl.key}
                            type="button"
                            aria-label={`Show yesterday top ${sl.categoryLabel}`}
                            onClick={() => setTopSlideIndex(idx)}
                            className={cn(
                              "h-1.5 rounded-full transition-all",
                              idx === topSlideIndex % Math.max(1, slidesCount)
                                ? "w-3.5 bg-amber-600"
                                : "w-1.5 bg-amber-300 hover:bg-amber-400",
                            )}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        aria-label="Previous yesterday top performer"
                        onClick={() =>
                          setTopSlideIndex(
                            (prev) => (prev - 1 + slidesCount) % Math.max(1, slidesCount),
                          )
                        }
                        className="rounded p-0.5 text-amber-900 hover:bg-amber-200/70"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next yesterday top performer"
                        onClick={() =>
                          setTopSlideIndex((prev) => (prev + 1) % Math.max(1, slidesCount))
                        }
                        className="rounded p-0.5 text-amber-900 hover:bg-amber-200/70"
                      >
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Section 2: Period Filter (Today · Week · Month · Year), Graph Switch & Clickable Metrics */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-1.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { key: "today", label: "Today" },
                        { key: "week", label: "Week" },
                        { key: "month", label: "Month" },
                        { key: "year", label: "Year" },
                      ] as Array<{ key: CounsellorOverviewPeriodKey; label: string }>
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => data.setOverviewPeriod(tab.key)}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
                          data.overviewPeriod === tab.key
                            ? "bg-primary text-primary-foreground shadow-2xs"
                            : "bg-secondary/60 text-foreground hover:bg-secondary",
                        )}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Switch
                      checked={showOverviewGraph}
                      onCheckedChange={setShowOverviewGraph}
                      aria-label="Toggle Overview Graph"
                    />
                    <span>Graph</span>
                  </label>
                </div>

                <section
                  aria-label="Academic Counsellor Quick Stats"
                  className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8"
                >
                  {data.overviewMetricBuckets.map((stat) => {
                    const isSelected = selectedMetricKey === stat.key;
                    const tone =
                      stat.key === "attempted"
                        ? "text-indigo-700"
                        : stat.key === "connected"
                          ? "text-primary"
                          : stat.key === "pending_calls" && stat.value > 0
                            ? "text-amber-700"
                            : stat.key === "admission"
                              ? "text-emerald-700"
                              : stat.key === "stuck" && stat.value > 0
                                ? "text-slate-900"
                                : "text-foreground";
                    return (
                      <button
                        key={stat.key}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() =>
                          setSelectedMetricKey((prev) => (prev === stat.key ? null : stat.key))
                        }
                        className={cn(
                          "rounded-lg border px-2.5 py-1.5 text-left shadow-2xs transition-colors",
                          isSelected
                            ? "border-primary bg-blue-50/70 ring-1 ring-primary"
                            : "border-border bg-card hover:border-primary/40 hover:bg-secondary/40",
                        )}
                      >
                        <p className="truncate text-[10px] font-medium leading-tight text-muted-foreground">
                          {stat.label}
                        </p>
                        <p className={cn("mt-0.5 text-base font-bold leading-tight tabular-nums", tone)}>
                          {stat.value}
                        </p>
                      </button>
                    );
                  })}

                  <Link
                    to="/counsellor/revenue"
                    aria-label="Open Revenue Details"
                    className="rounded-lg border border-emerald-200/90 bg-card px-2.5 py-1.5 text-left shadow-2xs transition-colors hover:border-primary/50 hover:bg-emerald-50/40"
                  >
                    <p className="truncate text-[10px] font-medium leading-tight text-muted-foreground">
                      Revenue ({data.revenueSummary.monthLabel})
                    </p>
                    <p className="mt-0.5 text-base font-bold leading-tight text-emerald-700 tabular-nums">
                      {formatCurrencyINR(data.revenueSummary.totalMonthRevenue)}
                    </p>
                  </Link>
                </section>

                {selectedOverviewBucket ? (
                  <section
                    aria-label={`${selectedOverviewBucket.label} Leads`}
                    className="space-y-1.5 rounded-lg border border-primary/30 bg-card p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs font-bold text-foreground sm:text-sm">
                          {selectedOverviewBucket.label} ({selectedOverviewBucket.leads.length})
                        </h3>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedMetricKey(null)}
                        className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        Close
                      </Button>
                    </div>
                    {selectedOverviewBucket.leads.length === 0 ? (
                      <div className="rounded-md border border-dashed border-border px-3 py-3 text-center text-xs text-muted-foreground">
                        No leads in {selectedOverviewBucket.label} for this period.
                      </div>
                    ) : (
                      <div className="grid gap-1.5 md:grid-cols-2">
                        {selectedOverviewBucket.leads.map((lead) => (
                          <CompactLeadCard
                            key={lead.id}
                            lead={lead}
                            isOverdue={data.overdueLeadIdSet.has(lead.id)}
                            followupDate={data.followupDateByLeadId.get(lead.id) ?? lead.nextFollowupDate}
                            onCall={setCallLead}
                            onWhatsApp={setWaLead}
                            onStageChange={handleStageChange}
                            onFollowupDateClick={(targetLead) => setRescheduleCalendarLead(targetLead)}
                            isUpdatingStage={updatingStageLeadId === lead.id}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                ) : null}

                {showOverviewGraph ? (
                  <CounsellorReportGraphCard
                    preset={data.overviewGraphData.preset}
                    startIso={data.overviewGraphData.startIso}
                    endIso={data.overviewGraphData.endIso}
                    chartType={data.overviewGraphData.series.chartType}
                    metrics={data.overviewGraphData.series.metrics}
                    buckets={data.overviewGraphData.series.buckets}
                    todaySummary={data.reportComparison.today}
                    weekSummary={data.reportComparison.week}
                    monthSummary={data.reportComparison.month}
                  />
                ) : null}
              </div>

              {/* Section 3: Today Calls Switch Bar (Collapsed by default; opens inline on switch or full queue via button) */}
              <section aria-label="Today Calls" className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <PhoneCall className="h-3.5 w-3.5 text-primary sm:h-4 sm:w-4" aria-hidden="true" />
                    <h2 className="text-xs font-bold text-foreground sm:text-sm">
                      Today Calls ({data.toCallTodayLeads.length})
                    </h2>
                    {data.overview.overdueCount > 0 ? (
                      <Badge variant="destructive" className="px-1.5 py-0 text-[10px]">
                        {data.overview.overdueCount} Overdue
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Switch
                        checked={showTodayCalls}
                        onCheckedChange={setShowTodayCalls}
                        aria-label="Toggle Today Calls"
                      />
                      <span>Today Calls</span>
                    </label>
                    <Button
                      asChild
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 shrink-0 border-primary/35 px-2.5 text-xs font-semibold text-primary hover:bg-secondary"
                    >
                      <Link
                        to="/counsellor/to-call?view=processing_pending"
                        onClick={() =>
                          setToCallStatusFilters(["Not Started Stage", "Processing Stage"])
                        }
                      >
                        View all (
                        {data.overview.processingStageCount +
                          data.overview.pendingCallsTodayAssigned}
                        ) →
                      </Link>
                    </Button>
                  </div>
                </div>

                {showTodayCalls ? (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-xs border border-border bg-white" />New</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-xs border border-yellow-300 bg-yellow-100" />Demo</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-xs border border-emerald-300 bg-emerald-100" />Interest</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-xs border border-sky-200 bg-sky-100" />Follow-up</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-xs bg-emerald-600" />Admission</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-xs border border-violet-300 bg-violet-100" />Vacation</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-xs bg-red-600" />Dead End</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-xs border border-zinc-400 bg-zinc-200" />Stuck</span>
                    </div>

                    {data.toCallTodayLeads.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border bg-card px-3 py-3 text-center text-xs text-muted-foreground">
                        No calls pending today. Tap &quot;Grab Next 10 Leads&quot; above to pick new enquiries.
                      </div>
                    ) : (
                      <div className="grid gap-1.5 md:grid-cols-2">
                        {data.toCallTodayLeads.slice(0, 8).map((lead) => (
                          <CompactLeadCard
                            key={lead.id}
                            lead={lead}
                            isOverdue={data.overdueLeadIdSet.has(lead.id)}
                            followupDate={data.followupDateByLeadId.get(lead.id) ?? lead.nextFollowupDate}
                            onCall={setCallLead}
                            onWhatsApp={setWaLead}
                            onStageChange={handleStageChange}
                            onFollowupDateClick={(targetLead) => setRescheduleCalendarLead(targetLead)}
                            isUpdatingStage={updatingStageLeadId === lead.id}
                          />
                        ))}
                      </div>
                    )}
                  </>
                ) : null}
              </section>

              {/* Section 4: Compact My Lead Pipeline Summary */}
              <section
                aria-label="My Lead Pipeline"
                className="rounded-lg border border-border bg-card px-3 py-2.5"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs font-semibold text-foreground">My Lead Pipeline</h3>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      ({data.overview.myTotalLeads} total · {data.overview.myTotalLeads - data.overview.lostLeads - data.overview.vacationCount} active · {data.overview.vacationCount} vacation · {data.overview.lostLeads} dead end)
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Link
                      to="/counsellor/vacation"
                      className="inline-flex items-center gap-1 rounded-md border border-violet-300 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-800 hover:bg-violet-100"
                    >
                      Vacation Data ({data.overview.vacationCount})
                    </Link>
                    <Link to="/counsellor/my-leads" className="text-[11px] font-medium text-primary hover:underline">
                      Open My Leads →
                    </Link>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.stageSummary.map((st) => (
                    <Link
                      key={st.stageName}
                      to={
                        st.stageName === "Call in Vacation"
                          ? "/counsellor/vacation"
                          : `/counsellor/my-leads?stage=${encodeURIComponent(st.stageName)}`
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] transition-colors",
                        st.stageName === "Call in Vacation"
                          ? "border-violet-300 bg-violet-50 hover:bg-violet-100"
                          : "border-border bg-secondary/40 hover:border-primary/40 hover:bg-secondary",
                      )}
                    >
                      <span className={st.stageName === "Call in Vacation" ? "font-medium text-violet-900" : "text-muted-foreground"}>
                        {st.stageName === "Call in Vacation" ? "Vacation Data" : st.stageName}
                      </span>
                      <span className="font-bold text-foreground tabular-nums">{st.count}</span>
                    </Link>
                  ))}
                </div>
              </section>

              {data.myDemos.some((d) => d.status === "Completed" || d.status === "Attended") ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
                  <span>
                    <strong className="text-foreground">Returned Demos Ready:</strong>{" "}
                    {
                      data.myDemos.filter(
                        (d) => d.status === "Completed" || d.status === "Attended",
                      ).length
                    }{" "}
                    completed demo(s) awaiting admission follow-up.
                  </span>
                  <Link to="/counsellor/demos" className="font-semibold text-primary hover:underline">
                    Review Feedback →
                  </Link>
                </div>
              ) : null}

              <PostProcessingTrackerCard
                title="After-Processing Conversion Tracker"
                subtitle="Out of your leads that entered Processing Stage: Active vs Lost vs Admission"
                leads={data.myLeads}
                demos={data.myDemos}
                admissions={data.admissions}
              />
            </>
          ) : null}

          {section === "my-leads" ? (
            <div className="space-y-2.5">
              <div className="rounded-lg border border-border bg-card p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMyLeadsView("cards")}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium",
                        myLeadsView === "cards"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground",
                      )}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                      Compact Cards ({data.filteredMyLeads.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMyLeadsView("table")}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium",
                        myLeadsView === "table"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground",
                      )}
                    >
                      <List className="h-3.5 w-3.5" aria-hidden="true" />
                      Table View
                    </button>
                  </div>
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-foreground">
                    <Checkbox
                      checked={data.hideLostLeads}
                      onCheckedChange={(c) => data.setHideLostLeads(Boolean(c))}
                    />
                    <span>Hide Lost Leads</span>
                  </label>
                </div>

                <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
                  <Input
                    value={data.searchQuery}
                    onChange={(e) => data.setSearchQuery(e.target.value)}
                    placeholder="Search name, phone, note..."
                    className="h-8 text-xs"
                  />
                  <MultiStatusFilter
                    id="my-leads-status-multi-filter"
                    value={data.statusFilters}
                    onChange={data.setStatusFilters}
                    placeholder="All Lead Statuses"
                    options={[
                      ...WAYTONE_THREE_STAGE_GROUPS.map((g) => ({ value: g, label: g })),
                      { value: "Vacation Data", label: "Vacation Data (3M Later)" },
                      { value: "Won Stage", label: "Won Stage (Admission)" },
                      { value: "Dead End Stage", label: "Dead End Stage" },
                      { value: "Already Admission Done", label: "Already Admission Done" },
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
                    className="h-8 text-xs"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2">
                  <button
                    type="button"
                    onClick={() => data.setStatusFilters([])}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                      data.statusFilters.length === 0
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:bg-secondary",
                    )}
                  >
                    All ({data.myLeads.length})
                  </button>
                  {WAYTONE_THREE_STAGE_GROUPS.map((grp) => {
                    const active = data.statusFilters.includes(grp);
                    return (
                      <button
                        key={grp}
                        type="button"
                        onClick={() =>
                          data.setStatusFilters(active ? [] : [grp])
                        }
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:bg-secondary",
                        )}
                      >
                        <span>{grp}</span>
                        <span className="font-bold tabular-nums">
                          ({myLeadsStageGroupCounts[grp]})
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      data.setStatusFilters(
                        data.statusFilters.includes("Vacation Data") ? [] : ["Vacation Data"],
                      )
                    }
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                      data.statusFilters.includes("Vacation Data")
                        ? "border-violet-600 bg-violet-600 text-white"
                        : "border-violet-300 bg-violet-50 text-violet-900 hover:bg-violet-100",
                    )}
                  >
                    <span>Vacation Data</span>
                    <span className="font-bold tabular-nums">
                      ({data.myVacationLeads.length})
                    </span>
                  </button>
                </div>
                {data.statusFilters.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {data.statusFilters.map((st) => (
                      <Badge key={st} variant="info" className="gap-1 text-[11px]">
                        {st}
                        <button
                          type="button"
                          aria-label={`Remove ${st} status filter`}
                          onClick={() =>
                            data.setStatusFilters(data.statusFilters.filter((s) => s !== st))
                          }
                          className="ml-0.5 rounded hover:bg-blue-200"
                        >
                          ×
                        </button>
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>

              {myLeadsView === "cards" ? (
                data.filteredMyLeads.length === 0 ? (
                  <EmptyState
                    title="No Matching Leads Found"
                    description="Try grabbing unassigned leads or resetting filters."
                  />
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 px-0.5 text-[10px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs border border-border bg-white" />New Enquiry</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs border border-yellow-300 bg-yellow-100" />Demo</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs border border-emerald-300 bg-emerald-100" />Interest</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs border border-sky-200 bg-sky-100" />Follow-up</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-emerald-600" />Admission</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs border border-violet-300 bg-violet-100" />Vacation Data</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs bg-red-600" />Dead End</span>
                      <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-xs border border-zinc-400 bg-zinc-200" />Stuck (Busy / Switch Off / Not Attending)</span>
                    </div>
                    <div className="grid gap-1.5 md:grid-cols-2">
                      {data.filteredMyLeads.map((lead) => (
                        <CompactLeadCard
                          key={lead.id}
                          lead={lead}
                          isOverdue={data.overdueLeadIdSet.has(lead.id)}
                          followupDate={data.followupDateByLeadId.get(lead.id) ?? lead.nextFollowupDate}
                          onCall={setCallLead}
                          onWhatsApp={setWaLead}
                          onStageChange={handleStageChange}
                          onFollowupDateClick={(targetLead) => setRescheduleCalendarLead(targetLead)}
                          isUpdatingStage={updatingStageLeadId === lead.id}
                        />
                      ))}
                    </div>
                  </div>
                )
              ) : (
                <Card className="border-border bg-card shadow-xs">
                  <CardContent className="p-3">
                    <DataTable
                      data={data.filteredMyLeads}
                      columns={myLeadColumns}
                      getRowKey={(r) => r.id}
                      pageSize={12}
                      searchable={false}
                      emptyTitle="No Matching Leads Found"
                      emptyDescription="Try grabbing unassigned leads or adjusting filters."
                    />
                  </CardContent>
                </Card>
              )}
            </div>
          ) : null}

          {section === "grab-leads" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="text-base">Next 10 Unassigned Leads Preview (FIFO)</CardTitle>
                  <CardDescription className="text-xs">
                    Oldest eligible unassigned leads are queued first and assigned atomically on confirmation.
                  </CardDescription>
                </div>
                <Button type="button" onClick={() => setIsGrabOpen(true)} className="gap-1.5">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Grab Next 10 Leads
                </Button>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.availableLeads.slice(0, 10)}
                  columns={availableColumns}
                  getRowKey={(r) => r.leadId}
                  searchable={false}
                  emptyTitle="No Unassigned Leads Ready"
                  emptyDescription="All eligible leads have already been assigned."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "available-leads" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="text-base">Available Unassigned Leads ({data.availableLeads.length})</CardTitle>
                  <CardDescription className="text-xs">
                    Self-assign individual leads or click Grab Next 10 Leads for bulk FIFO pickup.
                  </CardDescription>
                </div>
                <Button type="button" size="sm" onClick={() => setIsGrabOpen(true)} className="gap-1.5">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Grab Next 10 Leads
                </Button>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.availableLeads}
                  columns={availableColumns}
                  getRowKey={(r) => r.leadId}
                  searchable
                  searchPlaceholder="Search available leads..."
                  getSearchableText={(r) => `${r.parentName} ${r.studentName} ${r.phone} ${r.courseInterested}`}
                  emptyTitle="Available Pool Empty"
                  emptyDescription="No unassigned eligible leads are waiting in the pool."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "add-lead" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base">Add New Enquiry Directly to Your Workspace</CardTitle>
                <CardDescription className="text-xs">
                  New leads added here are automatically assigned to {counsellorDisplayName}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button type="button" onClick={() => setIsAddLeadOpen(true)} className="gap-2">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Open Add Lead Form
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {section === "to-call" ? (
            <div className="space-y-2.5">
              <div className="space-y-2 rounded-lg border border-border bg-card p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      To Call ({filteredToCallQueue.length})
                    </span>
                    {data.overview.overdueCount > 0 ? (
                      <Badge variant="destructive" className="text-[10px]">
                        {data.overview.overdueCount} Overdue First
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Input
                      value={toCallSearch}
                      onChange={(e) => setToCallSearch(e.target.value)}
                      placeholder="Search name, phone..."
                      className="h-8 w-44 text-xs"
                    />
                    <div className="w-48">
                      <MultiStatusFilter
                        id="to-call-status-multi-filter"
                        value={toCallStatusFilters}
                        onChange={setToCallStatusFilters}
                        placeholder="All Lead Statuses"
                        options={WAYTONE_THREE_STAGE_GROUPS.map((g) => ({ value: g, label: g }))}
                      />
                    </div>
                    <div className="w-36">
                      <SelectField
                        value={data.priorityFilter}
                        onChange={data.setPriorityFilter}
                        options={[{ value: "all", label: "All Priorities" }, ...PRIORITY_CHOICES]}
                      />
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2">
                  <button
                    type="button"
                    onClick={() => setToCallStatusFilters([])}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                      toCallStatusFilters.length === 0
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:bg-secondary",
                    )}
                  >
                    All ({data.toCallLeads.length})
                  </button>
                  {WAYTONE_THREE_STAGE_GROUPS.map((grp) => {
                    const active = toCallStatusFilters.includes(grp);
                    return (
                      <button
                        key={grp}
                        type="button"
                        onClick={() =>
                          setToCallStatusFilters(active ? [] : [grp])
                        }
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:bg-secondary",
                        )}
                      >
                        <span>{grp}</span>
                        <span className="font-bold tabular-nums">
                          ({toCallStageGroupCounts[grp]})
                        </span>
                      </button>
                    );
                  })}
                </div>
                {toCallStatusFilters.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      Status Filter:
                    </span>
                    {toCallStatusFilters.map((st) => (
                      <Badge key={st} variant="info" className="gap-1 text-[11px]">
                        {st}
                        <button
                          type="button"
                          aria-label={`Remove ${st} filter`}
                          onClick={() =>
                            setToCallStatusFilters((prev) => prev.filter((item) => item !== st))
                          }
                          className="ml-0.5 rounded hover:bg-blue-200"
                        >
                          ×
                        </button>
                      </Badge>
                    ))}
                  </div>
                ) : null}
              </div>

              {filteredToCallQueue.length === 0 ? (
                <EmptyState
                  title="To Call Queue Empty"
                  description="No active leads waiting for calls."
                />
              ) : (
                <div className="grid gap-1.5 md:grid-cols-2">
                  {filteredToCallQueue.map((lead) => (
                    <CompactLeadCard
                      key={lead.id}
                      lead={lead}
                      isOverdue={data.overdueLeadIdSet.has(lead.id)}
                      followupDate={data.followupDateByLeadId.get(lead.id) ?? lead.nextFollowupDate}
                      onCall={setCallLead}
                      onWhatsApp={setWaLead}
                      onStageChange={handleStageChange}
                      onFollowupDateClick={(targetLead) => setRescheduleCalendarLead(targetLead)}
                      isUpdatingStage={updatingStageLeadId === lead.id}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {section === "follow-ups" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">My Follow-ups ({sortedMyFollowups.length})</CardTitle>
                <CardDescription className="text-xs">
                  Overdue and today&apos;s scheduled follow-ups (IST) appear at the top.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <DataTable
                  data={sortedMyFollowups}
                  columns={followupColumns}
                  getRowKey={(r) => r.id}
                  emptyTitle="No Follow-ups Assigned"
                  emptyDescription="Tap Call on any lead and save a note + next follow-up date."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "vacation-data" ? (
            <div className="space-y-2.5">
              <Card className="border-violet-200 bg-violet-50/40 shadow-xs">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base text-violet-950">
                        Vacation Data Store ({data.myVacationLeads.length})
                      </CardTitle>
                      <CardDescription className="text-xs text-violet-900/80">
                        Leads marked as Call in Vacation / 3 Month Later. Removed from Processing Leads and To Call Queue without follow-up dates.
                      </CardDescription>
                    </div>
                    <Input
                      value={data.searchQuery}
                      onChange={(e) => data.setSearchQuery(e.target.value)}
                      placeholder="Search name, phone, note..."
                      className="h-8 w-56 bg-white text-xs"
                    />
                  </div>
                </CardHeader>
              </Card>
              {(() => {
                const vq = data.searchQuery.trim().toLowerCase();
                const visibleVacation = vq
                  ? data.myVacationLeads.filter((l) =>
                      `${l.leadName} ${l.parentName} ${l.studentName} ${l.primaryPhone} ${l.notes}`
                        .toLowerCase()
                        .includes(vq),
                    )
                  : data.myVacationLeads;
                if (visibleVacation.length === 0) {
                  return (
                    <EmptyState
                      title="No Vacation Data Leads"
                      description="When you select Call in Vacation / 3 Month Later for a lead, it is automatically moved here out of Processing Leads."
                    />
                  );
                }
                return (
                  <div className="grid gap-1.5 md:grid-cols-2">
                    {visibleVacation.map((lead) => (
                      <CompactLeadCard
                        key={lead.id}
                        lead={lead}
                        onCall={setCallLead}
                        onWhatsApp={setWaLead}
                        onStageChange={handleStageChange}
                        isUpdatingStage={updatingStageLeadId === lead.id}
                      />
                    ))}
                  </div>
                );
              })()}
            </div>
          ) : null}

          {section === "demos" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">My Demo Bookings & Returned Demos</CardTitle>
                <CardDescription className="text-xs">
                  Completed demos return to you with Demo Mentor feedback.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.myDemos}
                  columns={demoColumns}
                  getRowKey={(r) => r.demoId}
                  emptyTitle="No Demo Bookings Scheduled"
                  emptyDescription="Select Demo Booked on any lead to schedule a demo."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "admissions" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Confirmed Admissions ({data.admissions.length})</CardTitle>
                <CardDescription className="text-xs">
                  Recorded packages and fee payments.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DataTable
                  data={data.admissions}
                  columns={admissionColumns}
                  getRowKey={(r) => r.id}
                  emptyTitle="No Confirmed Admissions Yet"
                  emptyDescription="Confirmed admissions appear here."
                />
              </CardContent>
            </Card>
          ) : null}

          {section === "reports" ? (
            <div className="space-y-3">
              <Card className="border-border bg-card shadow-xs">
                <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {REPORT_PERIOD_TABS.map((tab) => (
                      <Button
                        key={tab.key}
                        type="button"
                        size="sm"
                        variant={data.reportPreset === tab.key ? "default" : "outline"}
                        onClick={() => data.setReportPreset(tab.key)}
                        className="h-8 px-3 text-xs"
                      >
                        {tab.label}
                      </Button>
                    ))}
                    {isCeoOrManager ? (
                      <div className="w-48">
                        <SelectField
                          value={data.selectedReportStaffId}
                          onChange={data.setSelectedReportStaffId}
                          options={[
                            { value: "all", label: "All Academic Counsellors" },
                            ...data.reportStaffOptions.map((s) => ({
                              value: s.userId,
                              label: s.fullName,
                            })),
                          ]}
                        />
                      </div>
                    ) : null}
                  </div>

                  {data.reportPreset === "custom" ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Input
                        type="date"
                        aria-label="Report start date"
                        value={data.reportCustomStart}
                        onChange={(e) => data.setReportCustomStart(e.target.value)}
                        className="h-8 w-36 text-xs"
                      />
                      <span className="text-xs text-muted-foreground">to</span>
                      <Input
                        type="date"
                        aria-label="Report end date"
                        value={data.reportCustomEnd}
                        onChange={(e) => data.setReportCustomEnd(e.target.value)}
                        className="h-8 w-36 text-xs"
                      />
                    </div>
                  ) : null}

                  <div className="flex gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => data.exportIndividualReport("csv")}
                      className="h-8 gap-1 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      CSV
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => data.exportIndividualReport("xlsx")}
                      className="h-8 gap-1 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Excel
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <CounsellorReportGraphCard
                preset={data.reportPreset}
                startIso={data.reportBounds.startIso}
                endIso={data.reportBounds.endIso}
                chartType={data.reportSeries.chartType}
                metrics={data.reportMetrics}
                buckets={data.reportSeries.buckets}
                todaySummary={data.reportComparison.today}
                weekSummary={data.reportComparison.week}
                monthSummary={data.reportComparison.month}
              />

              <PostProcessingTrackerCard
                title="Post-Processing Lost vs Admission Conversion"
                subtitle="Tracks all leads that reached Processing Stage -> converted to Lost or Admission"
                leads={
                  data.selectedReportStaffId !== "all"
                    ? data.workspace.leads.filter((l) => l.assignedTo === data.selectedReportStaffId)
                    : data.myLeads
                }
                demos={data.myDemos}
                admissions={data.admissions}
              />
            </div>
          ) : null}

          {section === "points" ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {[
                  { label: "Today's Points", value: data.pointSummary.todayPoints },
                  { label: "Weekly Points", value: data.pointSummary.weeklyPoints },
                  { label: "Monthly Points", value: data.pointSummary.monthlyPoints },
                  { label: "Total Points", value: data.pointSummary.totalPoints },
                  { label: "Rank", value: data.pointSummary.myRank },
                ].map((s) => (
                  <Card key={s.label} className="border-border bg-card shadow-xs">
                    <CardContent className="p-3">
                      <p className="text-xs text-muted-foreground">{s.label}</p>
                      <p className="mt-0.5 text-xl font-bold text-foreground tabular-nums">
                        {s.value}
                      </p>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <Card className="border-border bg-card shadow-xs">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Point Transactions Ledger (Read-Only)</CardTitle>
                  <CardDescription className="text-xs">
                    Demo Booked: +5 pts · Closing After Demo: +5 pts · Direct Admission: +10 pts. Awarded once per lead per milestone.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <DataTable
                    data={data.myCounsellorPointsLedger}
                    columns={ledgerColumns}
                    getRowKey={(r) => r.id}
                    emptyTitle="No Point Credits Recorded Yet"
                    emptyDescription="Move leads to Demo Booked or Admission to earn milestone points automatically."
                  />
                </CardContent>
              </Card>
            </div>
          ) : null}

          {section === "revenue" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <Link to="/dashboard/counsellor">
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Back to Dashboard
                  </Link>
                </Button>
              </div>

              <CounsellorRevenueBox
                summary={data.revenueSummary}
                selectedMonth={data.revenueMonth}
                monthOptions={data.revenueMonthOptions}
                onMonthChange={data.setRevenueMonth}
              />

              <div className="grid gap-4 lg:grid-cols-2">
                <Card className="border-border bg-card shadow-xs">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-bold">
                      Daily Connected Calls ({data.revenueSummary.monthLabel})
                    </CardTitle>
                    <CardDescription className="text-xs">
                      1 Connected Call = 2 points (₹2). Attempted / Stuck calls are excluded.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {data.revenueSummary.dailyCallConnectBreakdown.length === 0 ? (
                      <p className="py-4 text-center text-xs text-muted-foreground">
                        No connected calls recorded for {data.revenueSummary.monthLabel}.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-border text-muted-foreground">
                              <th className="py-2 pr-3 font-medium">Date</th>
                              <th className="py-2 px-3 text-right font-medium">Connected Calls</th>
                              <th className="py-2 px-3 text-right font-medium">Points (×2)</th>
                              <th className="py-2 pl-3 text-right font-medium">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/70">
                            {data.revenueSummary.dailyCallConnectBreakdown.map((row) => (
                              <tr key={row.dayIso}>
                                <td className="py-2 pr-3 font-medium text-foreground">
                                  {row.dayLabel}
                                </td>
                                <td className="py-2 px-3 text-right font-semibold tabular-nums">
                                  {row.connectedCalls}
                                </td>
                                <td className="py-2 px-3 text-right font-semibold text-indigo-700 tabular-nums">
                                  {row.points} pts
                                </td>
                                <td className="py-2 pl-3 text-right font-bold text-primary tabular-nums">
                                  {formatCurrencyINR(row.amount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-border bg-card shadow-xs">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-bold">
                      Admission Commission ({data.revenueSummary.monthLabel})
                    </CardTitle>
                    <CardDescription className="text-xs">
                      10% commission calculated on Admission Paid Fees recorded in {data.revenueSummary.monthLabel}.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {data.revenueSummary.admissionCommissionBreakdown.length === 0 ? (
                      <p className="py-4 text-center text-xs text-muted-foreground">
                        No admissions recorded for {data.revenueSummary.monthLabel}.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-border text-muted-foreground">
                              <th className="py-2 pr-3 font-medium">Student</th>
                              <th className="py-2 px-3 font-medium">Package</th>
                              <th className="py-2 px-3 text-right font-medium">Fees Paid</th>
                              <th className="py-2 pl-3 text-right font-medium">10% Comm.</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/70">
                            {data.revenueSummary.admissionCommissionBreakdown.map((row) => (
                              <tr key={row.admissionId}>
                                <td className="py-2 pr-3 font-medium text-foreground">
                                  <Link
                                    to={`/crm/leads/${row.leadId}`}
                                    className="text-primary hover:underline"
                                  >
                                    {row.studentName}
                                  </Link>
                                </td>
                                <td className="py-2 px-3 text-muted-foreground">
                                  {row.packageName}
                                </td>
                                <td className="py-2 px-3 text-right font-semibold tabular-nums">
                                  {formatCurrencyINR(row.paidAmount)}
                                </td>
                                <td className="py-2 pl-3 text-right font-bold text-emerald-700 tabular-nums">
                                  {formatCurrencyINR(row.commissionAmount)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : null}

          {section === "scoreboard" ? (
            <CounsellorLeadingPointsCard
              companyId={data.workspace.companyId}
              useCompanyScoreboardRpc
              staffDirectory={data.roleOps.staffDirectory}
              leads={data.workspace.leads}
              callLogs={data.myCallLogs}
              demos={data.myDemos}
              admissions={data.admissions}
            />
          ) : null}

          {section === "faq-search" ? (
            <Card className="border-border bg-card shadow-xs">
              <CardHeader className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                      FAQ Knowledge Base Search
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Find verified course, fee, schedule, and admission answers quickly during calls.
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
                      <div key={faq.id} className="rounded-lg border border-border bg-secondary/40 p-3 text-sm">
                        <Badge variant="outline" className="mb-1 text-[10px]">
                          {faq.category}
                        </Badge>
                        <p className="font-semibold text-foreground">{faq.question}</p>
                        <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">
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
                    <MessageSquarePlus className="h-4 w-4 text-primary" aria-hidden="true" />
                    Ask Marketing Head
                  </CardTitle>
                  <CardDescription className="text-xs">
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
                  <CardTitle className="text-base">Submitted FAQ Questions &amp; Answers</CardTitle>
                  <CardDescription className="text-xs">Track status: Submitted → Under Review → Answered.</CardDescription>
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
                  <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                  Academic Counsellor Profile &amp; Access Rules
                </CardTitle>
                <CardDescription className="text-xs">
                  Verified Supabase identity and row-level isolation enforced by PostgreSQL RLS.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Counsellor Name</p>
                    <p className="font-semibold text-foreground">{counsellorDisplayName}</p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/40 p-3">
                    <p className="text-xs text-muted-foreground">Role</p>
                    <p className="font-semibold text-primary">Academic Counsellor</p>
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
                      <li>• FIFO Grab Next 10 Leads &amp; self-assign leads transactionally</li>
                      <li>• Log compulsory call notes, set follow-ups, schedule demos &amp; confirm admissions</li>
                      <li>• Search FAQs, ask questions, view Scoreboard &amp; export performance reports</li>
                    </ul>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/30 p-3">
                    <p className="mb-1.5 font-semibold text-foreground">Database Restrictions</p>
                    <ul className="space-y-1 text-muted-foreground">
                      <li>• Cannot view or edit other counsellors&apos; private call activities</li>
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
        currentUserId={data.effectiveUserId}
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
        counsellorName={counsellorDisplayName}
        stages={data.workspace.stages}
        lossReasons={data.workspace.lossReasons}
        onRequestDemo={(targetLead) => setDemoLeadTarget(targetLead)}
        onRequestAdmission={(targetLead) => setAdmissionLeadTarget(targetLead)}
        onOpenChange={(o) => !o && setCallLead(null)}
        onSaved={data.refreshAll}
      />

      <WhatsAppFollowupModal
        lead={waLead}
        onOpenChange={(o) => !o && setWaLead(null)}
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

      <AdmissionInvoiceModal
        invoice={invoiceTarget}
        onOpenChange={(o) => !o && setInvoiceTarget(null)}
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

      <RescheduleFollowupCalendarModal
        lead={rescheduleCalendarLead}
        currentFollowupDate={
          rescheduleCalendarLead
            ? data.followupDateByLeadId.get(rescheduleCalendarLead.id) ??
              rescheduleCalendarLead.nextFollowupDate
            : null
        }
        companyId={data.workspace.companyId}
        defaultAssigneeId={data.session?.userId ?? null}
        onOpenChange={(o) => !o && setRescheduleCalendarLead(null)}
        onSaved={data.refreshAll}
      />

      <CompleteFollowupModal
        followup={completeFollowup}
        companyId={data.workspace.companyId}
        onOpenChange={(o) => !o && setCompleteFollowup(null)}
        onCompleted={data.refreshAll}
      />

      <LeadDeleteRequestModal
        lead={deleteLeadTarget}
        companyId={data.workspace.companyId}
        userRole={data.session?.role}
        onOpenChange={(o) => !o && setDeleteLeadTarget(null)}
        onCompleted={data.refreshAll}
      />

      <RecordFormModal
        open={Boolean(lostLeadTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setLostLeadTarget(null);
            setLostReasonError(null);
          }
        }}
        mode="edit"
        title={`Mark ${lostTargetStatusLabel} — ${lostLeadTarget?.studentName || lostLeadTarget?.parentName || lostLeadTarget?.leadName || ""}`}
        description={`Select a common reason or enter Other for ${lostTargetStatusLabel}. No follow-up is required.`}
        submitLabel={`Confirm ${lostTargetStatusLabel}`}
        isSubmitting={lostSaving}
        errorMessage={lostReasonError}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!data.workspace.companyId || !lostLeadTarget || lostSaving) return;
          const targetStageObj =
            data.workspace.stages.find(
              (s) => s.name.trim().toLowerCase() === lostTargetStatusLabel.toLowerCase(),
            ) ?? data.workspace.stages.find((s) => s.isLostStage);
          if (!targetStageObj) {
            setLostReasonError("Lost stage is not configured in pipeline.");
            return;
          }
          const rawReason =
            lostReasonSelection === OTHER_LOSS_REASON_VALUE
              ? lostCustomReasonText.trim()
              : lostReasonSelection.trim();
          if (!rawReason) {
            setLostReasonError("Please select a Common Reason or choose Other to enter one.");
            return;
          }
          if (
            lostReasonSelection === OTHER_LOSS_REASON_VALUE &&
            lostCustomReasonText.trim().length < 2
          ) {
            setLostReasonError("Please enter the custom Reason before saving.");
            return;
          }
          setLostSaving(true);
          setLostReasonError(null);
          try {
            const persisted = await createOrGetLeadLossReason(
              data.workspace.companyId,
              rawReason,
            );
            const combinedReason = [persisted.name, lostNotesInput.trim()]
              .filter(Boolean)
              .join(" — ");
            await markWaytoneLeadLost(
              data.workspace.companyId,
              lostLeadTarget.id,
              targetStageObj.id,
              persisted.id,
              combinedReason,
            );
            toast.success(`Lead marked as ${lostTargetStatusLabel} (${persisted.name})`);
            setLostLeadTarget(null);
            setLostCustomReasonText("");
            data.refreshAll();
          } catch (err) {
            setLostReasonError(normalizeErrorMessage(err));
          } finally {
            setLostSaving(false);
          }
        }}
      >
        <LostReasonSelector
          label={`Reason for ${lostTargetStatusLabel}`}
          required
          lossReasons={data.workspace.lossReasons}
          selectedValue={lostReasonSelection}
          customReasonText={lostCustomReasonText}
          onSelectedValueChange={(val) => {
            setLostReasonSelection(val);
            if (lostReasonError) setLostReasonError(null);
          }}
          onCustomReasonChange={(txt) => {
            setLostCustomReasonText(txt);
            if (lostReasonError && txt.trim()) setLostReasonError(null);
          }}
        />
        <TextareaField
          id="counsellor-lost-notes"
          label="Additional Closing Notes (Optional)"
          value={lostNotesInput}
          onChange={(val) => {
            setLostNotesInput(val);
            if (lostReasonError && val.trim()) setLostReasonError(null);
          }}
          placeholder="Optional details about why the lead is not interested or lost..."
        />
      </RecordFormModal>
    </div>
  );
};
