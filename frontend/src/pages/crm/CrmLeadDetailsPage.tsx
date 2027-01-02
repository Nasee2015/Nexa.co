import * as React from "react";
import {
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  History,
  IndianRupee,
  MessageSquarePlus,
  Receipt,
  Trash2,
  UserCheck,
  XCircle,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmationAlert,
  DatePickerField,
  EmptyState,
  FormSection,
  LoadingState,
  NumberInputField,
  PageHeader,
  PriorityBadge,
  RecordFormModal,
  Select,
  SelectField,
  StatusBadge,
  TextareaField,
  TextInputField,
} from "@/components";
import { toast, useAuth, useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import {
  AdmissionInvoiceModal,
  ConfirmAdmissionModal,
  LeadDeleteRequestModal,
  LeadFormModal,
  ScheduleDemoModal,
  ScheduleFollowupModal,
} from "@/modules/crm";
import {
  addWaytoneLeadNote,
  changeWaytoneLeadStage,
  fetchCrmPackages,
  fetchLeadAcquisitionCosts,
  fetchLeadCostAuditHistory,
  fetchWaytoneLeadDetails,
  markWaytoneLeadLost,
  reassignWaytoneLead,
  upsertAdmissionLeadCost,
} from "@/services";
import {
  WAYTONE_CRM_STAGE_NAMES,
  type CrmAssignmentHistoryItem,
  type CrmInteractionItem,
  type CrmLeadAcquisitionCostRecord,
  type CrmLeadCostAuditRecord,
  type CrmPackageOption,
  type CrmStageHistoryItem,
} from "@/types";
import {
  OTHER_LOSS_REASON_VALUE,
  calculateAdmissionFeeSummary,
  formatAdmissionInvoiceNumber,
  formatCurrencyINR,
  formatDate,
  formatDateTime,
  formatLeadStatusOptionLabel,
  formatPhoneNumber,
  getTodayIstIso,
  hasCrmPermission,
  isDataSourceAccessibleToUser,
  isLeadEligibleForLostStage,
  normalizeErrorMessage,
  parseAdmissionInvoiceMeta,
  shouldHideNotInterestedOption,
  WAYTONE_CALL_OUTCOME_STATUSES,
  type AdmissionInvoiceData,
} from "@/utils";
import { LostReasonSelector } from "@/modules/crm/components/LostReasonSelector";
import { createOrGetLeadLossReason } from "@/services";

export const CrmLeadDetailsPage: React.FC = () => {
  const { leadId = "" } = useParams<{ leadId: string }>();
  const navigate = useNavigate();
  const { session } = useAuth();
  const { workspace, isLoading, refresh } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);
  const [isDeleteOpen, setIsDeleteOpen] = React.useState(false);

  const pendingDeleteRequest = React.useMemo(
    () =>
      roleOps.leadDeleteRequests.find(
        (r) => r.leadId === leadId && r.status === "Pending",
      ) ?? null,
    [leadId, roleOps.leadDeleteRequests],
  );

  const lead = React.useMemo(
    () => workspace.leads.find((item) => item.id === leadId) ?? null,
    [leadId, workspace.leads],
  );

  const isSourceRestrictedForCaller = React.useMemo(() => {
    if (!lead || !lead.sourceId) return false;
    const src = workspace.sources.find((s) => s.id === lead.sourceId) ?? null;
    return !isDataSourceAccessibleToUser(src, workspace.currentUserId, session?.role);
  }, [lead, session?.role, workspace.currentUserId, workspace.sources]);

  const [interactions, setInteractions] = React.useState<CrmInteractionItem[]>([]);
  const [stageHistory, setStageHistory] = React.useState<CrmStageHistoryItem[]>([]);
  const [assignmentHistory, setAssignmentHistory] = React.useState<CrmAssignmentHistoryItem[]>([]);
  const [acquisitionCost, setAcquisitionCost] = React.useState<CrmLeadAcquisitionCostRecord | null>(null);
  const [costAuditLogs, setCostAuditLogs] = React.useState<CrmLeadCostAuditRecord[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);

  const [isCostModalOpen, setIsCostModalOpen] = React.useState(false);
  const [costAmountInput, setCostAmountInput] = React.useState("");
  const [costCategoryInput, setCostCategoryInput] = React.useState("");
  const [costDescriptionInput, setCostDescriptionInput] = React.useState("");
  const [costDateInput, setCostDateInput] = React.useState(() =>
    getTodayIstIso(),
  );
  const [costSaving, setCostSaving] = React.useState(false);
  const [costError, setCostError] = React.useState<string | null>(null);

  const [isEditOpen, setIsEditOpen] = React.useState(false);
  const [isFollowupOpen, setIsFollowupOpen] = React.useState(false);
  const [isNoteOpen, setIsNoteOpen] = React.useState(false);
  const [noteText, setNoteText] = React.useState("");
  const [isReassignOpen, setIsReassignOpen] = React.useState(false);
  const [assigneeId, setAssigneeId] = React.useState("");
  const [isDemoOpen, setIsDemoOpen] = React.useState(false);
  const [isAdmissionOpen, setIsAdmissionOpen] = React.useState(false);
  const [packages, setPackages] = React.useState<CrmPackageOption[]>([]);
  const [invoiceTarget, setInvoiceTarget] = React.useState<AdmissionInvoiceData | null>(null);
  const [isLostOpen, setIsLostOpen] = React.useState(false);
  const [lostTargetStageId, setLostTargetStageId] = React.useState("");
  const [lostTargetStatusLabel, setLostTargetStatusLabel] = React.useState("Lost");
  const [lossReasonId, setLossReasonId] = React.useState("");
  const [lossPresetText, setLossPresetText] = React.useState("");
  const [lossCustomText, setLossCustomText] = React.useState("");
  const [lossNotes, setLossNotes] = React.useState("");
  const [lossError, setLossError] = React.useState<string | null>(null);

  const [historyRefreshToken, setHistoryRefreshToken] = React.useState(0);

  const loadHistory = React.useCallback(() => {
    setHistoryLoading(true);
    setHistoryRefreshToken((prev) => prev + 1);
  }, []);

  React.useEffect(() => {
    if (!workspace.companyId || !leadId) {
      return;
    }
    let isCancelled = false;

    async function fetchDetails() {
      try {
        const [details, costs, costAudits, pkgRows] = await Promise.all([
          fetchWaytoneLeadDetails(
            workspace.companyId!,
            leadId,
            workspace.employees,
            workspace.stages,
          ),
          fetchLeadAcquisitionCosts(workspace.companyId!, workspace.employees, leadId),
          fetchLeadCostAuditHistory(workspace.companyId!, leadId, workspace.employees),
          fetchCrmPackages(workspace.companyId!),
        ]);
        if (!isCancelled) {
          setInteractions(details.interactions);
          setStageHistory(details.stageHistory);
          setAssignmentHistory(details.assignmentHistory);
          setAcquisitionCost(costs[0] ?? null);
          setCostAuditLogs(costAudits);
          setPackages(pkgRows);
        }
      } finally {
        if (!isCancelled) {
          setHistoryLoading(false);
        }
      }
    }

    void fetchDetails();
    return () => {
      isCancelled = true;
    };
  }, [historyRefreshToken, leadId, workspace.companyId, workspace.employees, workspace.stages]);

  const wonStage = workspace.stages.find((s) => s.isWonStage) ?? null;
  const lostStage = workspace.stages.find((s) => s.isLostStage) ?? null;
  const canAssign = hasCrmPermission(workspace.roleKey, "assign_lead");
  const isAdmissionWon = Boolean(
    lead &&
      (lead.status === "Converted" ||
        lead.stageName.trim().toLowerCase() === "admission"),
  );
  const canManageCostRecords = hasCrmPermission(workspace.roleKey, "manage_sources");
  const canOpenCostModal =
    isAdmissionWon && (acquisitionCost === null || canManageCostRecords);

  const openCostModal = () => {
    setCostAmountInput(acquisitionCost ? String(acquisitionCost.costAmount) : "");
    setCostCategoryInput(acquisitionCost?.costCategory ?? "");
    setCostDescriptionInput(acquisitionCost?.costDescription ?? "");
    setCostDateInput(
      acquisitionCost?.recordedDate || getTodayIstIso(),
    );
    setCostError(null);
    setIsCostModalOpen(true);
  };

  const handleSaveCost = async () => {
    if (costSaving || !workspace.companyId || !lead) return;
    if (costAmountInput.trim() === "") {
      setCostError("Please enter the Lead Cost (₹).");
      return;
    }
    const parsed = Number(costAmountInput);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setCostError("Lead Cost (₹) must be 0 or higher.");
      return;
    }

    setCostSaving(true);
    setCostError(null);
    try {
      await upsertAdmissionLeadCost({
        companyId: workspace.companyId,
        leadId: lead.id,
        costAmount: parsed,
        costCategory: costCategoryInput,
        costDescription: costDescriptionInput,
        recordedDate: costDateInput,
      });
      toast.success(
        acquisitionCost
          ? "Lead acquisition cost updated and logged in audit history"
          : "Lead acquisition cost recorded",
      );
      setIsCostModalOpen(false);
      void loadHistory();
    } catch (err) {
      setCostError(normalizeErrorMessage(err));
    } finally {
      setCostSaving(false);
    }
  };

  const stageStatusOptions = React.useMemo(() => {
    const canonicalLower = new Set(WAYTONE_CRM_STAGE_NAMES.map((s) => s.toLowerCase()));
    const canMarkLost = lead ? isLeadEligibleForLostStage(lead, stageHistory) : false;
    const hideNotInterested = lead ? shouldHideNotInterestedOption(lead, stageHistory) : false;
    const leadStageLower = (lead?.stageName ?? "").trim().toLowerCase();
    const base = [...workspace.stages]
      .filter((s) => {
        const lower = s.name.trim().toLowerCase();
        if (!canonicalLower.has(lower)) return false;
        if ((lower === "lost" || s.isLostStage) && !canMarkLost) return false;
        if (lower === "not interested" && hideNotInterested && leadStageLower !== "not interested") {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((s) => ({ value: s.id, label: formatLeadStatusOptionLabel(s.name) }));
    const existingLower = new Set(base.map((o) => o.label.trim().toLowerCase()));
    if (!workspace.stages.some((s) => s.name.trim().toLowerCase() === "call in vacation")) {
      base.push({
        value: "name:Call in Vacation",
        label: formatLeadStatusOptionLabel("Call in Vacation"),
      });
      existingLower.add("call in vacation / 3 month later");
    }
    for (const extra of WAYTONE_CALL_OUTCOME_STATUSES) {
      if (hideNotInterested && extra.toLowerCase() === "not interested" && leadStageLower !== "not interested") {
        continue;
      }
      if (!existingLower.has(extra.toLowerCase())) {
        base.push({ value: `call_outcome:${extra}`, label: extra });
      }
    }
    return base;
  }, [lead, stageHistory, workspace.stages]);

  const currentStatusSelectValue = React.useMemo(() => {
    if (!lead) return "";
    if (lead.status === "Lost" || lead.status === "Converted") return lead.stageId;
    const outcome = (lead.latestCallOutcome ?? "").trim();
    const match = WAYTONE_CALL_OUTCOME_STATUSES.find(
      (extra) =>
        extra.toLowerCase() === outcome.toLowerCase() ||
        (extra === "Call Not Attending" &&
          (outcome.toLowerCase() === "not connected" || outcome.toLowerCase() === "call not connected")),
    );
    return match ? `call_outcome:${match}` : lead.stageId;
  }, [lead]);

  const availableMentors = React.useMemo(
    () =>
      roleOps.staffDirectory.filter(
        (s) => s.role === "demo_mentor" && s.accountStatus === "active",
      ),
    [roleOps.staffDirectory],
  );

  const activeLeadDemo = React.useMemo(
    () =>
      lead
        ? roleOps.demos.find((d) => d.leadId === lead.id && d.status !== "Cancelled") ?? null
        : null,
    [lead, roleOps.demos],
  );

  if (isLoading) {
    return <LoadingState label="Loading lead record..." rows={5} />;
  }

  if (!lead || isSourceRestrictedForCaller) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Lead Details"
          breadcrumbs={[
            { label: "Waytone ERP", href: "/" },
            { label: "CRM", href: "/crm" },
            { label: "Lead Details" },
          ]}
        />
        <EmptyState
          title={
            isSourceRestrictedForCaller
              ? "Data Source Access Restricted"
              : "Lead Record Not Found"
          }
          description={
            isSourceRestrictedForCaller
              ? "This lead belongs to a locked Data Source. Ask the CEO to grant you access under CRM -> Data Sources."
              : "This enquiry was not found in the active CRM workspace or you do not have access to its Data Source."
          }
          action={
            <Button asChild variant="outline" size="sm">
              <Link to="/crm/leads">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Return to All Leads
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  const handleStageChange = async (selectedValue: string) => {
    if (!workspace.companyId) return;
    if (selectedValue.startsWith("call_outcome:")) {
      const outcomeLabel = selectedValue.slice("call_outcome:".length);
      if (outcomeLabel.trim().toLowerCase() === "not interested") {
        setLostTargetStageId(lead.stageId);
        setLostTargetStatusLabel("Not Interested");
        setLossReasonId("");
        setLossPresetText("");
        setLossCustomText("");
        setLossNotes("");
        setLossError(null);
        setIsLostOpen(true);
        return;
      }
      try {
        await addWaytoneLeadNote(
          workspace.companyId,
          lead.id,
          `Lead status updated to ${outcomeLabel}`,
          "Call",
          outcomeLabel,
        );
        toast.success(`Lead status saved: ${outcomeLabel}`);
        refresh();
        void loadHistory();
      } catch (err) {
        toast.error(normalizeErrorMessage(err));
      }
      return;
    }

    const targetStageObj = workspace.stages.find((s) => s.id === selectedValue);
    const targetNameLower = (targetStageObj?.name ?? "").trim().toLowerCase();
    if (
      targetNameLower === "demo booked" ||
      targetNameLower === "demo scheduled" ||
      targetNameLower === "to demo"
    ) {
      setIsDemoOpen(true);
      return;
    }

    if (targetStageObj?.isWonStage || targetNameLower === "admission" || targetNameLower === "admission won") {
      setIsAdmissionOpen(true);
      return;
    }

    if (
      (lostStage && selectedValue === lostStage.id) ||
      targetNameLower === "not interested"
    ) {
      if (lostStage && selectedValue === lostStage.id && !isLeadEligibleForLostStage(lead, stageHistory)) {
        toast.error(
          "Lost status is only allowed after the lead enters a Processing stage (Follow-up, Demo Booked, Demo Completed, or Interest).",
        );
        return;
      }
      setLostTargetStageId(selectedValue);
      setLostTargetStatusLabel(targetStageObj?.name || "Lost");
      setLossReasonId("");
      setLossPresetText("");
      setLossCustomText("");
      setLossNotes("");
      setLossError(null);
      setIsLostOpen(true);
      return;
    }

    try {
      await changeWaytoneLeadStage(workspace.companyId, lead.id, selectedValue, "Changed from Lead Details");
      toast.success("Pipeline stage updated");
      refresh();
      void loadHistory();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={lead.studentName || lead.leadName}
        description={`Parent: ${lead.parentName} · Course: ${lead.courseInterested || "Unspecified"}`}
        breadcrumbs={[
          { label: "Waytone ERP", href: "/" },
          { label: "CRM", href: "/crm" },
          { label: "All Leads", href: "/crm/leads" },
          { label: lead.studentName || lead.leadName },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsEditOpen(true)}>
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              Edit Lead
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setIsFollowupOpen(true)}>
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              Add Follow-up
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setIsNoteOpen(true)}>
              <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
              Add Note
            </Button>
            {canAssign ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setAssigneeId(lead.assignedTo ?? "");
                  setIsReassignOpen(true);
                }}
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                Reassign Lead
              </Button>
            ) : null}
            {lead.status === "Converted" ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const adm = roleOps.admissions.find((a) => a.leadId === lead.id);
                  const meta = parseAdmissionInvoiceMeta(adm?.admissionNotes);
                  const calc = calculateAdmissionFeeSummary({
                    packageAmount: meta.grossPackageAmount ?? adm?.packageAmount ?? 0,
                    discountAmount: meta.discountAmount ?? 0,
                    feesPaid: adm?.paidAmount ?? 0,
                  });
                  setInvoiceTarget({
                    invoiceNumber: formatAdmissionInvoiceNumber(
                      adm?.id ?? lead.id,
                      adm?.paymentDate ?? getTodayIstIso(),
                    ),
                    admissionId: adm?.id,
                    studentName: adm?.studentName || lead.studentName || lead.leadName,
                    phoneNumber: meta.phoneNumber || lead.primaryPhone,
                    parentName: adm?.parentName || lead.parentName,
                    packageName: adm?.packageName || lead.courseInterested || "Course Admission",
                    packageAmount: calc.packageAmount,
                    discountAmount: calc.discountAmount,
                    netPayableAmount: calc.netPayableAmount,
                    feesPaid: calc.feesPaid,
                    balanceAmount: calc.balanceAmount,
                    paymentDate: adm?.paymentDate || getTodayIstIso(),
                    paymentMode: adm?.paymentMode || "UPI",
                    transactionReference: adm?.transactionReference,
                    notes: meta.cleanNotes,
                    counsellorName: adm?.counsellorName || lead.assignedToName,
                  });
                }}
              >
                <Receipt className="h-4 w-4 text-primary" aria-hidden="true" />
                Get Invoice
              </Button>
            ) : null}
            {wonStage && lead.status !== "Converted" ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  void handleStageChange(wonStage.id);
                }}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Convert to Admission
              </Button>
            ) : null}
            {lostStage && lead.status !== "Lost" && isLeadEligibleForLostStage(lead, stageHistory) ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setIsLostOpen(true)}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Mark as Lost
              </Button>
            ) : null}
            {session?.role === "ceo" ||
            session?.role === "marketing_manager" ||
            session?.role === "academic_counsellor" ? (
              <Button
                type="button"
                variant={session?.role === "ceo" ? "destructive" : "outline"}
                size="sm"
                disabled={session?.role !== "ceo" && Boolean(pendingDeleteRequest)}
                onClick={() => setIsDeleteOpen(true)}
                className={
                  session?.role === "ceo"
                    ? "gap-1.5"
                    : "gap-1.5 border-destructive/40 text-destructive hover:bg-destructive/10"
                }
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {session?.role === "ceo"
                  ? "Delete Permanently"
                  : pendingDeleteRequest
                    ? "Delete Requested"
                    : "Request Delete"}
              </Button>
            ) : null}
          </div>
        }
      />

      {pendingDeleteRequest ? (
        <ConfirmationAlert
          tone="warning"
          title="Deletion Pending CEO Approval"
          description={`Requested by ${pendingDeleteRequest.requestedByName} (${pendingDeleteRequest.requesterRole}): "${pendingDeleteRequest.reason}". ${
            session?.role === "ceo"
              ? "Click 'Delete Permanently' above or review in CEO Dashboard -> Lead Deletion Approvals."
              : "This lead stays active until the CEO approves deletion."
          }`}
        />
      ) : null}

      {/* Profile Overview Grid */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Parent / Contact Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p><strong>Parent Name:</strong> {lead.parentName}</p>
            <p><strong>Primary Phone:</strong> {formatPhoneNumber(lead.primaryPhone)}</p>
            <p><strong>WhatsApp:</strong> {formatPhoneNumber(lead.whatsappNumber)}</p>
            <p><strong>Email:</strong> {lead.email || "—"}</p>
            <p><strong>Place:</strong> {lead.place || "—"}</p>
            <p><strong>Address:</strong> {lead.address || "—"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Student Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p><strong>Student Name:</strong> {lead.studentName || "—"}</p>
            <p><strong>Class / Grade:</strong> {lead.gradeClass || "—"}</p>
            <p><strong>Age:</strong> {lead.age ?? "—"}</p>
            <p><strong>Gender:</strong> {lead.gender || "—"}</p>
            <p><strong>Course Interested:</strong> {lead.courseInterested || "—"}</p>
            <p><strong>Enquiry Date:</strong> {formatDate(lead.enquiryDate)}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pipeline, Assignment & Follow-up</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Status</span>
              <StatusBadge status={lead.status} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Priority</span>
              <PriorityBadge priority={lead.priority} />
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-muted-foreground">Lead Status</span>
              <Select
                aria-label="Change lead status"
                value={currentStatusSelectValue}
                onChange={(e) => {
                  void handleStageChange(e.target.value);
                }}
                options={stageStatusOptions}
              />
            </div>
            {lead.lossReasonName ? (
              <p className="text-xs text-destructive">
                <strong>Lost Reason:</strong> {lead.lossReasonName}
              </p>
            ) : null}
            <p><strong>Lead Source:</strong> {lead.sourceName || "—"}</p>
            <p><strong>Assigned Employee:</strong> {lead.assignedToName}</p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p>
                <strong>Demo Mentor:</strong>{" "}
                {activeLeadDemo?.mentorName || "Not Assigned"}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsDemoOpen(true)}
                className="h-7 px-2 text-xs"
              >
                {activeLeadDemo ? "Reassign Demo Mentor" : "Assign Demo Mentor"}
              </Button>
            </div>
            <p>
              <strong>Next Follow-up:</strong>{" "}
              {lead.nextFollowupDate
                ? `${formatDate(lead.nextFollowupDate)} ${lead.nextFollowupTime}`.trim()
                : "Not scheduled"}
            </p>
            {lead.notes ? (
              <div className="rounded-md border border-border bg-secondary/60 p-2.5 text-xs">
                {lead.notes}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Acquisition Cost Section — Strictly shown ONLY after Admission Won */}
      {isAdmissionWon ? (
        <Card className="border-primary/25 bg-card">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <IndianRupee className="h-4 w-4 text-primary" aria-hidden="true" />
                Lead Acquisition Cost (Admission Won)
              </CardTitle>
              <CardDescription>
                Recorded post-admission attribution cost. Authorized CEO and Marketing Head can edit cost records with full audit history.
              </CardDescription>
            </div>
            {canOpenCostModal ? (
              <Button type="button" size="sm" variant="outline" onClick={openCostModal}>
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                {acquisitionCost ? "Edit Acquisition Cost" : "Record Acquisition Cost"}
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4">
            {acquisitionCost ? (
              <div className="grid gap-3 rounded-lg border border-border bg-secondary/50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <p className="text-xs text-muted-foreground">Lead Cost (₹)</p>
                  <p className="font-semibold text-foreground">
                    {formatCurrencyINR(acquisitionCost.costAmount)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Cost Category</p>
                  <p className="font-medium text-foreground">
                    {acquisitionCost.costCategory || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Recorded Date</p>
                  <p className="font-medium text-foreground">
                    {formatDate(acquisitionCost.recordedDate)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Recorded By</p>
                  <p className="font-medium text-foreground">
                    {acquisitionCost.recordedByName}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Cost Description</p>
                  <p className="font-medium text-foreground">
                    {acquisitionCost.costDescription || "—"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-border bg-secondary/40 px-4 py-3 text-sm text-muted-foreground">
                <strong className="text-foreground">Not Recorded</strong> — No acquisition cost has been logged for this admission yet.
              </div>
            )}

            {costAuditLogs.length > 0 ? (
              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  Cost Audit History ({costAuditLogs.length})
                </p>
                <ul className="space-y-2">
                  {costAuditLogs.map((entry) => {
                    const oldAmt = entry.oldValues?.cost_amount;
                    const newAmt = entry.newValues.cost_amount;
                    const newCat =
                      typeof entry.newValues.cost_category === "string"
                        ? entry.newValues.cost_category
                        : "";
                    const newDesc =
                      typeof entry.newValues.cost_description === "string"
                        ? entry.newValues.cost_description
                        : "";
                    const metaText = [newCat, newDesc].filter(Boolean).join(" · ");

                    return (
                      <li
                        key={entry.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <span className="font-semibold text-foreground">
                            {entry.action === "Created" ? "Initial Cost Recorded" : "Cost Updated"}:{" "}
                            {oldAmt !== undefined && oldAmt !== null
                              ? `${formatCurrencyINR(Number(oldAmt))} → `
                              : ""}
                            {newAmt !== undefined && newAmt !== null
                              ? formatCurrencyINR(Number(newAmt))
                              : "—"}
                          </span>
                          {metaText ? (
                            <p className="text-muted-foreground">{metaText}</p>
                          ) : null}
                        </div>
                        <span className="text-muted-foreground">
                          By {entry.changedByName} · {formatDateTime(entry.changedAt)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Audit & Activity Histories */}
      {historyLoading ? <LoadingState rows={3} /> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Interaction History</CardTitle>
            <CardDescription>Notes, calls, demos, and WhatsApp touchpoints.</CardDescription>
          </CardHeader>
          <CardContent>
            {interactions.length === 0 ? (
              <EmptyState title="No Interactions" description="Add a note or follow-up above." />
            ) : (
              <ul className="space-y-2.5">
                {interactions.map((item) => (
                  <li key={item.id} className="rounded-lg border border-border bg-secondary/60 p-3 text-xs">
                    <div className="flex items-center justify-between font-semibold text-foreground">
                      <span>{item.interactionType}</span>
                      <span className="text-muted-foreground">{formatDateTime(item.interactionDate)}</span>
                    </div>
                    <p className="mt-1 text-foreground/90">{item.notes}</p>
                    <p className="mt-1 text-muted-foreground">By: {item.employeeName}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Stage Change History</CardTitle>
            <CardDescription>Pipeline transitions recorded transactionally.</CardDescription>
          </CardHeader>
          <CardContent>
            {stageHistory.length === 0 ? (
              <EmptyState title="No Stage Changes Yet" description="Moving pipeline stages logs transitions here." />
            ) : (
              <ul className="space-y-2.5">
                {stageHistory.map((item) => (
                  <li key={item.id} className="rounded-lg border border-border bg-secondary/60 p-3 text-xs">
                    <div className="font-semibold text-foreground">
                      {item.fromStageName} → {item.toStageName}
                    </div>
                    <p className="mt-0.5 text-muted-foreground">
                      {formatDateTime(item.changedAt)} · {item.changedByName}
                    </p>
                    {item.reason ? <p className="mt-1">{item.reason}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Assignment History</CardTitle>
            <CardDescription>Counsellor ownership & manager reassignments.</CardDescription>
          </CardHeader>
          <CardContent>
            {assignmentHistory.length === 0 ? (
              <EmptyState title="No Assignment History" description="Assignments and reassignments are tracked here." />
            ) : (
              <ul className="space-y-2.5">
                {assignmentHistory.map((item) => (
                  <li key={item.id} className="rounded-lg border border-border bg-secondary/60 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">{item.assignedToName}</span>
                      <Badge variant="outline">{item.assignmentType}</Badge>
                    </div>
                    <p className="mt-0.5 text-muted-foreground">
                      By {item.assignedByName} · {formatDateTime(item.assignedAt)}
                    </p>
                    {item.reason ? <p className="mt-1">{item.reason}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <LeadFormModal
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        mode="edit"
        companyId={workspace.companyId}
        initialLead={lead}
        existingLeads={workspace.leads}
        stages={workspace.stages}
        sources={workspace.sources}
        employees={workspace.employees}
        courses={workspace.courses}
        onSaved={() => {
          refresh();
          void loadHistory();
        }}
      />

      <ScheduleFollowupModal
        open={isFollowupOpen}
        onOpenChange={setIsFollowupOpen}
        companyId={workspace.companyId}
        leadId={lead.id}
        leadName={lead.studentName || lead.leadName}
        defaultAssigneeId={lead.assignedTo}
        employees={workspace.employees}
        onSaved={() => {
          refresh();
          void loadHistory();
        }}
      />

      <ScheduleDemoModal
        lead={isDemoOpen ? lead : null}
        companyId={workspace.companyId}
        mentors={availableMentors}
        onOpenChange={setIsDemoOpen}
        onScheduled={() => {
          refresh();
          roleOps.refresh();
          void loadHistory();
        }}
      />

      <RecordFormModal
        open={isNoteOpen}
        onOpenChange={setIsNoteOpen}
        mode="add"
        title="Add Interaction Note"
        submitLabel="Save Note"
        onSubmit={() => {
          if (!workspace.companyId || !noteText.trim()) return;
          void addWaytoneLeadNote(workspace.companyId, lead.id, noteText)
            .then(() => {
              toast.success("Interaction note saved");
              setNoteText("");
              setIsNoteOpen(false);
              refresh();
              void loadHistory();
            })
            .catch((err) => toast.error(normalizeErrorMessage(err)));
        }}
      >
        <TextareaField
          id="lead-note-textarea"
          label="Note"
          required
          value={noteText}
          onChange={setNoteText}
          placeholder="Call summary or counselling note..."
        />
      </RecordFormModal>

      <RecordFormModal
        open={isReassignOpen}
        onOpenChange={setIsReassignOpen}
        mode="edit"
        title="Reassign Lead Owner"
        submitLabel="Update Assignment"
        onSubmit={() => {
          if (!workspace.companyId) return;
          void reassignWaytoneLead(
            workspace.companyId,
            lead.id,
            assigneeId || null,
            "Manager reassignment from Lead Details",
          )
            .then(() => {
              toast.success("Lead reassigned");
              setIsReassignOpen(false);
              refresh();
              void loadHistory();
            })
            .catch((err) => toast.error(normalizeErrorMessage(err)));
        }}
      >
        <SelectField
          id="reassign-emp-select"
          label="Assigned Employee"
          value={assigneeId}
          onChange={setAssigneeId}
          options={workspace.employees.map((e) => ({ value: e.userId, label: e.fullName }))}
          placeholder="Unassigned"
        />
      </RecordFormModal>

      <RecordFormModal
        open={isLostOpen}
        onOpenChange={(nextOpen) => {
          setIsLostOpen(nextOpen);
          if (!nextOpen) setLossError(null);
        }}
        mode="edit"
        title="Mark Lead as Lost"
        description="Please provide the reason why this lead was lost before closing."
        submitLabel="Confirm Lost Status"
        errorMessage={lossError}
        onSubmit={async () => {
          const targetStageId = lostTargetStageId || lostStage?.id || lead.stageId;
          if (!workspace.companyId || !targetStageId) return;
          const rawReason =
            lossPresetText === OTHER_LOSS_REASON_VALUE
              ? lossCustomText.trim()
              : lossPresetText.trim() ||
                workspace.lossReasons.find((r) => r.id === lossReasonId)?.name ||
                "";
          if (!rawReason) {
            setLossError("Please select a Common Reason or choose Other to enter one.");
            return;
          }
          if (lossPresetText === OTHER_LOSS_REASON_VALUE && lossCustomText.trim().length < 2) {
            setLossError("Please enter the custom Reason before saving.");
            return;
          }
          setLossError(null);
          try {
            const persisted = await createOrGetLeadLossReason(workspace.companyId, rawReason);
            const combinedReason = [persisted.name, lossNotes.trim()].filter(Boolean).join(" — ");
            await markWaytoneLeadLost(
              workspace.companyId,
              lead.id,
              targetStageId,
              persisted.id,
              combinedReason,
            );
            toast.success(`Lead marked as ${lostTargetStatusLabel || "Lost"}`);
            setIsLostOpen(false);
            setLossReasonId("");
            setLossPresetText("");
            setLossCustomText("");
            setLossNotes("");
            refresh();
            void loadHistory();
          } catch (err) {
            toast.error(normalizeErrorMessage(err));
          }
        }}
      >
        <LostReasonSelector
          label={`Reason for ${lostTargetStatusLabel || "Not Interested / Lost"}`}
          required
          lossReasons={workspace.lossReasons}
          selectedValue={lossPresetText}
          customReasonText={lossCustomText}
          onSelectedValueChange={(val) => {
            setLossPresetText(val);
            if (lossError) setLossError(null);
          }}
          onCustomReasonChange={(txt) => {
            setLossCustomText(txt);
            if (lossError && txt.trim()) setLossError(null);
          }}
        />
        <TextareaField
          id="lost-notes-textarea"
          label="Additional Notes (Optional)"
          value={lossNotes}
          onChange={(val) => {
            setLossNotes(val);
            if (lossError && val.trim()) setLossError(null);
          }}
          placeholder="Optional details about why the student/parent did not join..."
        />
      </RecordFormModal>

      <RecordFormModal
        open={isCostModalOpen}
        onOpenChange={setIsCostModalOpen}
        mode={acquisitionCost ? "edit" : "add"}
        title={acquisitionCost ? "Edit Lead Acquisition Cost" : "Record Lead Acquisition Cost"}
        description="Optional attribution cost recorded after Admission Won. Edits preserve immutable audit history."
        submitLabel={acquisitionCost ? "Update Cost" : "Save Cost"}
        isSubmitting={costSaving}
        errorMessage={costError}
        onSubmit={() => {
          void handleSaveCost();
        }}
      >
        <FormSection title="Acquisition Cost Details" columns={2}>
          <NumberInputField
            id="admission-lead-cost-amount"
            label="Lead Cost (₹)"
            required
            min={0}
            value={costAmountInput}
            onChange={setCostAmountInput}
            placeholder="e.g., 450"
          />
          <SelectField
            id="admission-lead-cost-category"
            label="Cost Category (Optional)"
            value={costCategoryInput}
            onChange={setCostCategoryInput}
            placeholder="Select category..."
            options={[
              { value: "Ad Spend", label: "Ad Spend" },
              { value: "Referral / Commission", label: "Referral / Commission" },
              { value: "Event / Stall", label: "Event / Stall" },
              { value: "Partner / Agent", label: "Partner / Agent" },
              { value: "Other", label: "Other" },
            ]}
          />
          <DatePickerField
            id="admission-lead-cost-date"
            label="Recorded Date"
            value={costDateInput}
            onChange={setCostDateInput}
          />
          <TextInputField
            id="admission-lead-cost-description"
            label="Cost Description (Optional)"
            value={costDescriptionInput}
            onChange={setCostDescriptionInput}
            placeholder="Campaign, ad set, or reference remarks..."
          />
        </FormSection>
      </RecordFormModal>

      <ConfirmAdmissionModal
        lead={isAdmissionOpen ? lead : null}
        companyId={workspace.companyId}
        packages={packages}
        onOpenChange={setIsAdmissionOpen}
        onConfirmed={() => {
          refresh();
          roleOps.refresh();
          void loadHistory();
        }}
      />

      <AdmissionInvoiceModal
        invoice={invoiceTarget}
        onOpenChange={(o) => !o && setInvoiceTarget(null)}
      />

      <LeadDeleteRequestModal
        lead={isDeleteOpen ? lead : null}
        companyId={workspace.companyId}
        userRole={session?.role}
        onOpenChange={setIsDeleteOpen}
        onCompleted={() => {
          if (session?.role === "ceo") {
            navigate("/crm/leads");
          } else {
            refresh();
            roleOps.refresh();
          }
        }}
      />
    </div>
  );
};
