import * as React from "react";
import { ArrowLeft, CalendarPlus, CheckCircle2, Edit3, MessageSquarePlus, UserCheck, XCircle } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  LoadingState,
  PageHeader,
  PriorityBadge,
  RecordFormModal,
  Select,
  SelectField,
  StatusBadge,
  TextareaField,
} from "@/components";
import { toast, useCrmWorkspace } from "@/hooks";
import { LeadFormModal, ScheduleFollowupModal } from "@/modules/crm";
import {
  addWaytoneLeadNote,
  changeWaytoneLeadStage,
  fetchWaytoneLeadDetails,
  markWaytoneLeadLost,
  reassignWaytoneLead,
} from "@/services";
import type {
  CrmAssignmentHistoryItem,
  CrmInteractionItem,
  CrmStageHistoryItem,
} from "@/types";
import {
  formatDate,
  formatDateTime,
  formatPhoneNumber,
  hasCrmPermission,
  normalizeErrorMessage,
} from "@/utils";

export const CrmLeadDetailsPage: React.FC = () => {
  const { leadId = "" } = useParams<{ leadId: string }>();
  const { workspace, isLoading, refresh } = useCrmWorkspace();

  const lead = React.useMemo(
    () => workspace.leads.find((item) => item.id === leadId) ?? null,
    [leadId, workspace.leads],
  );

  const [interactions, setInteractions] = React.useState<CrmInteractionItem[]>([]);
  const [stageHistory, setStageHistory] = React.useState<CrmStageHistoryItem[]>([]);
  const [assignmentHistory, setAssignmentHistory] = React.useState<CrmAssignmentHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);

  const [isEditOpen, setIsEditOpen] = React.useState(false);
  const [isFollowupOpen, setIsFollowupOpen] = React.useState(false);
  const [isNoteOpen, setIsNoteOpen] = React.useState(false);
  const [noteText, setNoteText] = React.useState("");
  const [isReassignOpen, setIsReassignOpen] = React.useState(false);
  const [assigneeId, setAssigneeId] = React.useState("");
  const [isLostOpen, setIsLostOpen] = React.useState(false);
  const [lossReasonId, setLossReasonId] = React.useState("");
  const [lossNotes, setLossNotes] = React.useState("");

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
        const details = await fetchWaytoneLeadDetails(
          workspace.companyId!,
          leadId,
          workspace.employees,
          workspace.stages,
        );
        if (!isCancelled) {
          setInteractions(details.interactions);
          setStageHistory(details.stageHistory);
          setAssignmentHistory(details.assignmentHistory);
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

  if (isLoading) {
    return <LoadingState label="Loading lead record..." rows={5} />;
  }

  if (!lead) {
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
          title="Lead Record Not Found"
          description="This enquiry was not found in the active CRM workspace or database migrations are not yet applied."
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

  const handleStageChange = async (toStageId: string) => {
    if (!workspace.companyId) return;
    try {
      await changeWaytoneLeadStage(workspace.companyId, lead.id, toStageId, "Changed from Lead Details");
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
            {lostStage && lead.status !== "Lost" ? (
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
          </div>
        }
      />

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
              <span className="text-xs font-medium text-muted-foreground">Change Stage</span>
              <Select
                aria-label="Change lead pipeline stage"
                value={lead.stageId}
                onChange={(e) => {
                  void handleStageChange(e.target.value);
                }}
                options={workspace.stages.map((s) => ({ value: s.id, label: s.name }))}
              />
            </div>
            <p><strong>Lead Source:</strong> {lead.sourceName || "—"}</p>
            <p><strong>Assigned Employee:</strong> {lead.assignedToName}</p>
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
        onOpenChange={setIsLostOpen}
        mode="edit"
        title="Mark Lead as Lost"
        submitLabel="Confirm Lost Status"
        onSubmit={() => {
          if (!workspace.companyId || !lostStage) return;
          void markWaytoneLeadLost(
            workspace.companyId,
            lead.id,
            lostStage.id,
            lossReasonId || null,
            lossNotes,
          )
            .then(() => {
              toast.success("Lead marked as Lost");
              setIsLostOpen(false);
              refresh();
              void loadHistory();
            })
            .catch((err) => toast.error(normalizeErrorMessage(err)));
        }}
      >
        <SelectField
          id="lost-reason-select"
          label="Loss Reason"
          value={lossReasonId}
          onChange={setLossReasonId}
          options={workspace.lossReasons.map((r) => ({ value: r.id, label: r.name }))}
          placeholder="Select loss reason..."
        />
        <TextareaField
          id="lost-notes-textarea"
          label="Closing Notes"
          value={lossNotes}
          onChange={setLossNotes}
        />
      </RecordFormModal>
    </div>
  );
};
