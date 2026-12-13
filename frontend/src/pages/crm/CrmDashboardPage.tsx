import * as React from "react";
import { Calendar, CheckCircle2, Layers, TrendingUp, Users, XCircle } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
  ProgressIndicator,
  StatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components";
import { useCrmWorkspace } from "@/hooks";
import {
  CrmHeaderBar,
  CrmReportsSection,
  LeadFormModal,
  LeadKanbanBoard,
} from "@/modules/crm";
import { changeWaytoneLeadStage } from "@/services";
import { toast } from "@/hooks";
import { formatDate, formatPhoneNumber, normalizeErrorMessage } from "@/utils";

export const CrmDashboardPage: React.FC = () => {
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const [isAddOpen, setIsAddOpen] = React.useState(false);

  const m = workspace.metrics;

  const kpis = [
    { label: "Total Leads", value: m.totalLeads, icon: Users },
    { label: "New Enquiries", value: m.newEnquiries, icon: Layers },
    { label: "Contacted", value: m.contacted, icon: Users },
    { label: "Interested", value: m.interested, icon: TrendingUp },
    { label: "Follow-ups Due", value: m.followupsDue, icon: Calendar },
    { label: "Demo Booked", value: m.demoBooked, icon: Calendar },
    { label: "Admissions Converted", value: m.admissionsConverted, icon: CheckCircle2 },
    { label: "Lost Leads", value: m.lostLeads, icon: XCircle },
  ];

  const handleMoveStage = async (leadId: string, toStageId: string) => {
    if (!workspace.companyId) return;
    try {
      await changeWaytoneLeadStage(workspace.companyId, leadId, toStageId, "Pipeline drag update");
      toast.success("Pipeline stage updated");
      refresh();
    } catch (err) {
      toast.error(normalizeErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <CrmHeaderBar
        title="CRM Dashboard"
        description="Real-time enquiries, admissions pipeline, follow-ups, and counsellor conversion indicators."
        breadcrumbLabel="CRM Dashboard"
        workspace={workspace}
        onAddLeadClick={() => setIsAddOpen(true)}
      />

      {error ? (
        <ErrorState title="Unable to load CRM dashboard" description={error} onRetry={refresh} />
      ) : null}

      {isLoading ? <LoadingState label="Loading CRM overview..." rows={5} /> : null}

      {!isLoading && !error ? (
        <Tabs defaultValue="overview">
          <TabsList>
            <TabsTrigger value="overview">CRM Overview</TabsTrigger>
            <TabsTrigger value="pipeline">Kanban Pipeline</TabsTrigger>
            <TabsTrigger value="reports">CRM Reports</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="space-y-6">
            {/* 8 Real-Data Overview KPI Cards */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {kpis.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.label}>
                    <CardContent className="p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                          <p className="mt-1 text-2xl font-bold text-foreground">{item.value}</p>
                        </div>
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border/80 bg-secondary text-primary">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </section>

            {/* Conversion Rate & Pipeline Overview */}
            <div className="grid gap-4 lg:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Lead Conversion Rate</CardTitle>
                  <CardDescription>Ratio of enquiries converted to Admission.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-3xl font-bold text-primary">{m.conversionRate}%</p>
                  <ProgressIndicator
                    value={m.conversionRate}
                    label={`${m.admissionsConverted} of ${m.totalLeads} total leads converted`}
                  />
                </CardContent>
              </Card>

              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="text-base">Pipeline Overview</CardTitle>
                  <CardDescription>Live distribution across Waytone&apos;s 8 enquiry stages.</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {m.pipelineOverview.map((stage) => (
                    <div
                      key={stage.stageName}
                      className="rounded-lg border border-border bg-secondary/60 p-3"
                    >
                      <p className="truncate text-xs font-medium text-muted-foreground">
                        {stage.stageName}
                      </p>
                      <p className="mt-1 text-xl font-bold text-foreground">{stage.count}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Source Overview & Employee Performance */}
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Lead Source Overview</CardTitle>
                  <CardDescription>Enquiry counts grouped by intake channel.</CardDescription>
                </CardHeader>
                <CardContent>
                  {m.sourceOverview.length === 0 ? (
                    <EmptyState
                      title="No Source Data"
                      description="Lead source distribution will populate when leads are recorded."
                    />
                  ) : (
                    <div className="space-y-3">
                      {m.sourceOverview.map((src) => (
                        <ProgressIndicator
                          key={src.sourceName}
                          label={`${src.sourceName} (${src.count})`}
                          value={m.totalLeads > 0 ? (src.count / m.totalLeads) * 100 : 0}
                        />
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Employee-wise Lead Performance</CardTitle>
                  <CardDescription>Assigned enquiries and admission conversions per staff member.</CardDescription>
                </CardHeader>
                <CardContent>
                  {m.employeePerformance.length === 0 ? (
                    <EmptyState
                      title="No Employee Metrics"
                      description="Counsellor stats will populate once leads are assigned."
                    />
                  ) : (
                    <div className="divide-y divide-border rounded-lg border border-border bg-secondary/60">
                      {m.employeePerformance.map((emp) => (
                        <div
                          key={emp.employeeId}
                          className="flex items-center justify-between px-3.5 py-2.5 text-sm"
                        >
                          <span className="font-medium text-foreground">{emp.employeeName}</span>
                          <span className="text-xs text-muted-foreground">
                            {emp.convertedLeads}/{emp.totalLeads} converted ({emp.conversionRate}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Today's Follow-ups & Recent CRM Activities */}
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Today&apos;s Follow-ups</CardTitle>
                  <CardDescription>Scheduled follow-up calls and meetings due today.</CardDescription>
                </CardHeader>
                <CardContent>
                  {m.todaysFollowups.length === 0 ? (
                    <EmptyState
                      title="No Follow-ups Scheduled Today"
                      description="Scheduled follow-up reminders due today appear here."
                    />
                  ) : (
                    <ul className="divide-y divide-border rounded-lg border border-border bg-secondary/60">
                      {m.todaysFollowups.map((item) => (
                        <li key={item.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                          <div className="min-w-0">
                            <Link
                              to={`/crm/leads/${item.leadId}`}
                              className="truncate font-medium text-primary hover:underline"
                            >
                              {item.leadName}
                            </Link>
                            <p className="text-xs text-muted-foreground">
                              {item.followupType} · {formatPhoneNumber(item.primaryPhone)}
                            </p>
                          </div>
                          <StatusBadge status={item.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Recent CRM Activities</CardTitle>
                  <CardDescription>Audit log of newly created, assigned, and updated leads.</CardDescription>
                </CardHeader>
                <CardContent>
                  {m.recentActivities.length === 0 ? (
                    <EmptyState
                      title="No Recent CRM Activities"
                      description="Lead intake, stage changes, and conversion events appear here."
                    />
                  ) : (
                    <ul className="divide-y divide-border rounded-lg border border-border bg-secondary/60">
                      {m.recentActivities.map((act) => (
                        <li key={act.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
                          <span className="truncate font-medium capitalize text-foreground">
                            {act.description}
                          </span>
                          <Badge variant="outline" className="shrink-0 text-[11px]">
                            {formatDate(act.createdAt)}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="pipeline">
            <LeadKanbanBoard
              leads={workspace.leads}
              stages={workspace.stages}
              employees={workspace.employees}
              sources={workspace.sources}
              courses={workspace.courses}
              onMoveStage={handleMoveStage}
            />
          </TabsContent>

          <TabsContent value="reports">
            <CrmReportsSection
              companyId={workspace.companyId}
              leads={workspace.leads}
              followups={workspace.followups}
              metrics={workspace.metrics}
              sources={workspace.sources}
            />
          </TabsContent>
        </Tabs>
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
        onSaved={() => refresh()}
      />
    </div>
  );
};
