import * as React from "react";
import { Link } from "react-router-dom";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  DatePickerField,
  ErrorState,
  LoadingState,
  RecordFormModal,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TextareaField,
  TextInputField,
  type DataTableColumn,
  type DataTableRowAction,
} from "@/components";
import { toast, useCrmWorkspace } from "@/hooks";
import { CompleteFollowupModal, CrmHeaderBar } from "@/modules/crm";
import { rescheduleWaytoneFollowup } from "@/services";
import type { CrmFollowupItem } from "@/types";
import { formatDate, formatPhoneNumber, normalizeErrorMessage } from "@/utils";

export const CrmFollowupsPage: React.FC = () => {
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const [completeTarget, setCompleteTarget] = React.useState<CrmFollowupItem | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = React.useState<CrmFollowupItem | null>(null);
  const [rescheduleDate, setRescheduleDate] = React.useState("");
  const [rescheduleTime, setRescheduleTime] = React.useState("10:30 AM");
  const [rescheduleNotes, setRescheduleNotes] = React.useState("");

  const [todayIso] = React.useState(() => new Date().toISOString().slice(0, 10));

  const buckets = React.useMemo(() => {
    const todays: CrmFollowupItem[] = [];
    const upcoming: CrmFollowupItem[] = [];
    const overdue: CrmFollowupItem[] = [];
    const completed: CrmFollowupItem[] = [];

    for (const item of workspace.followups) {
      const dateStr = item.scheduledDate || item.followupDate.slice(0, 10);
      if (item.status === "Completed") {
        completed.push(item);
      } else if (item.status === "Scheduled") {
        if (dateStr < todayIso) {
          overdue.push(item);
        } else if (dateStr === todayIso) {
          todays.push(item);
        } else {
          upcoming.push(item);
        }
      }
    }

    return { todays, upcoming, overdue, completed };
  }, [todayIso, workspace.followups]);

  const columns: DataTableColumn<CrmFollowupItem>[] = [
    {
      key: "leadName",
      header: "Lead",
      sortable: true,
      sortValue: (row) => row.leadName,
      cell: (row) => (
        <Link to={`/crm/leads/${row.leadId}`} className="font-medium text-primary hover:underline">
          {row.leadName}
        </Link>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      cell: (row) => formatPhoneNumber(row.primaryPhone),
    },
    {
      key: "followupType",
      header: "Type",
      cell: (row) => row.followupType,
    },
    {
      key: "scheduledDate",
      header: "Schedule",
      sortable: true,
      sortValue: (row) => row.scheduledDate,
      cell: (row) => `${formatDate(row.scheduledDate)} ${row.scheduledTime}`.trim(),
    },
    {
      key: "assignedToName",
      header: "Assigned To",
      cell: (row) => row.assignedToName,
    },
    {
      key: "status",
      header: "Status",
      cell: (row) => <StatusBadge status={row.status} />,
    },
  ];

  const rowActions = (row: CrmFollowupItem): DataTableRowAction<CrmFollowupItem>[] => {
    if (row.status === "Completed") {
      return [];
    }
    return [
      { label: "Mark Completed", onClick: (item) => setCompleteTarget(item) },
      {
        label: "Reschedule",
        onClick: (item) => {
          setRescheduleTarget(item);
          setRescheduleDate(item.scheduledDate || todayIso);
          setRescheduleTime(item.scheduledTime || "10:30 AM");
          setRescheduleNotes(item.notes);
        },
      },
    ];
  };

  return (
    <div className="space-y-6">
      <CrmHeaderBar
        title="Follow-ups"
        description="Track today's, upcoming, overdue, and completed CRM follow-up interactions."
        breadcrumbLabel="Follow-ups"
        workspace={workspace}
      />

      {error ? <ErrorState description={error} onRetry={refresh} /> : null}
      {isLoading ? <LoadingState label="Loading follow-up schedules..." rows={4} /> : null}

      {!isLoading && !error ? (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Today&apos;s Follow-ups</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-primary">{buckets.todays.length}</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Upcoming Follow-ups</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-foreground">{buckets.upcoming.length}</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Overdue Follow-ups</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-destructive">{buckets.overdue.length}</CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">Completed Follow-ups</CardTitle>
              </CardHeader>
              <CardContent className="text-2xl font-bold text-success">{buckets.completed.length}</CardContent>
            </Card>
          </div>

          <Tabs defaultValue="today">
            <TabsList>
              <TabsTrigger value="today">Today&apos;s ({buckets.todays.length})</TabsTrigger>
              <TabsTrigger value="upcoming">Upcoming ({buckets.upcoming.length})</TabsTrigger>
              <TabsTrigger value="overdue">Overdue ({buckets.overdue.length})</TabsTrigger>
              <TabsTrigger value="completed">Completed ({buckets.completed.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="today">
              <DataTable
                data={buckets.todays}
                columns={columns}
                getRowKey={(r) => r.id}
                rowActions={rowActions}
                emptyTitle="No Follow-ups Due Today"
                emptyDescription="All scheduled follow-ups for today are complete."
              />
            </TabsContent>
            <TabsContent value="upcoming">
              <DataTable
                data={buckets.upcoming}
                columns={columns}
                getRowKey={(r) => r.id}
                rowActions={rowActions}
                emptyTitle="No Upcoming Follow-ups"
                emptyDescription="Future scheduled follow-ups will appear here."
              />
            </TabsContent>
            <TabsContent value="overdue">
              <DataTable
                data={buckets.overdue}
                columns={columns}
                getRowKey={(r) => r.id}
                rowActions={rowActions}
                emptyTitle="No Overdue Follow-ups"
                emptyDescription="Missed follow-ups past their scheduled date appear here."
              />
            </TabsContent>
            <TabsContent value="completed">
              <DataTable
                data={buckets.completed}
                columns={columns}
                getRowKey={(r) => r.id}
                emptyTitle="No Completed Follow-ups"
                emptyDescription="Completed calls and meetings with logged outcomes appear here."
              />
            </TabsContent>
          </Tabs>
        </>
      ) : null}

      <CompleteFollowupModal
        followup={completeTarget}
        companyId={workspace.companyId}
        onOpenChange={(open) => {
          if (!open) setCompleteTarget(null);
        }}
        onCompleted={refresh}
      />

      <RecordFormModal
        open={rescheduleTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRescheduleTarget(null);
        }}
        mode="edit"
        title="Reschedule Follow-up"
        submitLabel="Save New Schedule"
        onSubmit={() => {
          if (!workspace.companyId || !rescheduleTarget) return;
          void rescheduleWaytoneFollowup(
            workspace.companyId,
            rescheduleTarget.id,
            rescheduleDate,
            rescheduleTime,
            rescheduleNotes,
          )
            .then(() => {
              toast.success("Follow-up rescheduled");
              setRescheduleTarget(null);
              refresh();
            })
            .catch((err) => toast.error(normalizeErrorMessage(err)));
        }}
      >
        <DatePickerField
          id="reschedule-date"
          label="New Follow-up Date"
          required
          value={rescheduleDate}
          onChange={setRescheduleDate}
        />
        <TextInputField
          id="reschedule-time"
          label="New Time"
          value={rescheduleTime}
          onChange={setRescheduleTime}
        />
        <TextareaField
          id="reschedule-notes"
          label="Notes"
          value={rescheduleNotes}
          onChange={setRescheduleNotes}
        />
      </RecordFormModal>
    </div>
  );
};
