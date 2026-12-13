import * as React from "react";
import { Calendar, CheckCircle2, PhoneCall, Trophy, Users } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  ErrorState,
  LoadingState,
  PageHeader,
  RecordFormModal,
  SelectField,
  StatusBadge,
  TextareaField,
  type DataTableColumn,
} from "@/components";
import { toast, useAuth, useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import { LeaderboardCard } from "@/modules/crm";
import { addWaytoneLeadNote } from "@/services";
import type { CrmLeadRecord } from "@/types";
import { formatDate, formatPhoneNumber, normalizeErrorMessage } from "@/utils";

export const CounsellorDashboardPage: React.FC = () => {
  const { session } = useAuth();
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);

  const [callLead, setCallLead] = React.useState<CrmLeadRecord | null>(null);
  const [callOutcome, setCallOutcome] = React.useState("Connected");
  const [callNotes, setCallNotes] = React.useState("");

  const currentUserId = session?.userId ?? null;

  const myLeads = React.useMemo(
    () => workspace.leads.filter((l) => Boolean(currentUserId) && l.assignedTo === currentUserId),
    [currentUserId, workspace.leads],
  );

  const myPendingFollowups = React.useMemo(
    () =>
      workspace.followups.filter(
        (f) => f.status === "Scheduled" && Boolean(currentUserId) && f.assignedTo === currentUserId,
      ),
    [currentUserId, workspace.followups],
  );

  const myPointsEntry = React.useMemo(
    () => roleOps.leaderboard.find((e) => e.userId === currentUserId) ?? null,
    [currentUserId, roleOps.leaderboard],
  );

  const myRank = React.useMemo(() => {
    const idx = roleOps.leaderboard.findIndex((e) => e.userId === currentUserId);
    return idx >= 0 ? `#${idx + 1}` : "Unranked";
  }, [currentUserId, roleOps.leaderboard]);

  const columns: DataTableColumn<CrmLeadRecord>[] = [
    {
      key: "lead",
      header: "Student / Parent",
      cell: (row) => (
        <Link to={`/crm/leads/${row.id}`} className="font-medium text-primary hover:underline">
          {row.studentName || row.leadName}
        </Link>
      ),
    },
    { key: "phone", header: "Phone", cell: (row) => formatPhoneNumber(row.primaryPhone) },
    { key: "course", header: "Course", cell: (row) => row.courseInterested || "—" },
    { key: "stage", header: "Stage", cell: (row) => <StatusBadge status={row.stageName} /> },
    { key: "followup", header: "Follow-up", cell: (row) => formatDate(row.nextFollowupDate) },
    {
      key: "actions",
      header: "Actions",
      cell: (row) => (
        <Button type="button" size="sm" variant="outline" onClick={() => setCallLead(row)}>
          Log Call
        </Button>
      ),
    },
  ];

  const kpis = [
    { label: "My Assigned Leads", value: myLeads.length, icon: Users },
    { label: "Today's Calls", value: roleOps.callStats.myTotalCallsToday, icon: PhoneCall },
    { label: "Connected Calls", value: roleOps.callStats.myConnectedCalls, icon: CheckCircle2 },
    { label: "Pending Follow-ups", value: myPendingFollowups.length, icon: Calendar },
    { label: "Demo Bookings", value: roleOps.demos.length, icon: Calendar },
    { label: "My Points", value: myPointsEntry?.counsellorPoints ?? 0, icon: Trophy },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Academic Counsellor Dashboard"
        description={`My Leads, Call Logs, Follow-ups & Personal Points (${myRank} on Leaderboard)`}
        breadcrumbs={[
          { label: "Waytone ERP", href: "/" },
          { label: "Counsellor Dashboard" },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to="/crm/follow-ups">My Follow-ups</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/crm/faqs">Course FAQs</Link>
            </Button>
          </div>
        }
      />

      {error ? <ErrorState description={error} onRetry={refresh} /> : null}
      {isLoading ? <LoadingState label="Loading counsellor workspace..." rows={4} /> : null}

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
            <CardHeader>
              <CardTitle className="text-base">My Assigned Leads</CardTitle>
              <CardDescription>
                Connected Call = +1 Point · Follow-up Completed = +2 Points · Demo Conversion = +5 Points.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DataTable
                data={myLeads}
                columns={columns}
                getRowKey={(r) => r.id}
                pageSize={8}
                emptyTitle="No Leads Assigned to You"
                emptyDescription="Assigned student enquiries will appear here."
              />
            </CardContent>
          </Card>

          <LeaderboardCard
            entries={roleOps.leaderboard}
            currentUserId={session?.userId ?? null}
            title={`Staff Leaderboard · My Position: ${myRank}`}
          />
        </>
      ) : null}

      <RecordFormModal
        open={callLead !== null}
        onOpenChange={(open) => {
          if (!open) setCallLead(null);
        }}
        mode="add"
        title={`Log Call — ${callLead?.studentName || callLead?.leadName || ""}`}
        submitLabel="Save Call Log"
        onSubmit={() => {
          if (!workspace.companyId || !callLead) return;
          void addWaytoneLeadNote(
            workspace.companyId,
            callLead.id,
            callNotes || "Counselling call logged",
            "Call",
            callOutcome,
          )
            .then(() => {
              toast.success(
                callOutcome === "Connected"
                  ? "Connected call logged (+1 point audited)"
                  : "Call log saved",
              );
              setCallLead(null);
              setCallNotes("");
              roleOps.refresh();
            })
            .catch((err) => toast.error(normalizeErrorMessage(err)));
        }}
      >
        <SelectField
          id="call-outcome-select"
          label="Call Outcome"
          value={callOutcome}
          onChange={setCallOutcome}
          options={[
            { value: "Connected", label: "Connected (+1 Point)" },
            { value: "No Answer", label: "No Answer" },
            { value: "Busy", label: "Busy" },
            { value: "Callback Requested", label: "Callback Requested" },
          ]}
        />
        <TextareaField
          id="call-notes-textarea"
          label="Call Notes"
          value={callNotes}
          onChange={setCallNotes}
          placeholder="Parent discussion notes..."
        />
      </RecordFormModal>
    </div>
  );
};
