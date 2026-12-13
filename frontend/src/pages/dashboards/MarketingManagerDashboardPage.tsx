import * as React from "react";
import { BookOpen, Layers, PhoneCall, Plus, TrendingUp, Users } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  ProgressIndicator,
} from "@/components";
import { useAuth, useCrmRoleOperations, useCrmWorkspace } from "@/hooks";
import { LeaderboardCard, LeadFormModal } from "@/modules/crm";

export const MarketingManagerDashboardPage: React.FC = () => {
  const { session } = useAuth();
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const roleOps = useCrmRoleOperations(workspace.companyId, workspace.employees);
  const [isAddOpen, setIsAddOpen] = React.useState(false);

  const staffCallMap = React.useMemo(
    () => new Map(roleOps.callStats.staffCallCounts.map((item) => [item.employeeId, item])),
    [roleOps.callStats.staffCallCounts],
  );

  const kpis = [
    { label: "Total Leads", value: workspace.metrics.totalLeads, icon: Users },
    { label: "Sales Team Call Count", value: roleOps.callStats.totalCalls, icon: PhoneCall },
    { label: "Conversion Rate", value: `${workspace.metrics.conversionRate}%`, icon: TrendingUp },
    { label: "Follow-ups", value: workspace.followups.length, icon: Layers },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Marketing Manager Dashboard"
        description="Sales team leads, call count analysis, conversion tracking, leaderboard, and FAQ management."
        breadcrumbs={[
          { label: "Waytone ERP", href: "/" },
          { label: "Marketing Manager Dashboard" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link to="/crm/faqs">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                FAQ Management ({roleOps.faqs.length})
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/crm/leads">Sales Team Leads</Link>
            </Button>
            <Button type="button" size="sm" onClick={() => setIsAddOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add New Lead
            </Button>
          </div>
        }
      />

      {error ? <ErrorState description={error} onRetry={refresh} /> : null}
      {isLoading ? <LoadingState label="Loading marketing team analytics..." rows={4} /> : null}

      {!isLoading && !error ? (
        <>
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
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-secondary text-primary">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Individual Staff Performance & Call Count</CardTitle>
                <CardDescription>
                  Assigned enquiries, call volume, connected calls, and conversion rate.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {workspace.metrics.employeePerformance.length === 0 ? (
                  <EmptyState
                    title="No Sales Team Activity Yet"
                    description="Team call counts and conversion ratios appear once enquiries are worked."
                  />
                ) : (
                  <div className="space-y-3">
                    {workspace.metrics.employeePerformance.map((emp) => {
                      const calls = staffCallMap.get(emp.employeeId);
                      return (
                        <div key={emp.employeeId} className="space-y-1.5 rounded-lg border border-border bg-secondary/60 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium">
                            <span className="text-foreground">{emp.employeeName}</span>
                            <span className="text-muted-foreground">
                              Calls: {calls?.totalCalls ?? 0} ({calls?.connectedCalls ?? 0} connected) · Converted: {emp.convertedLeads}/{emp.totalLeads}
                            </span>
                          </div>
                          <ProgressIndicator value={emp.conversionRate} label="Conversion Rate" />
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <LeaderboardCard
              entries={roleOps.leaderboard}
              currentUserId={session?.userId ?? null}
              title="Staff Leaderboard"
            />
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">CRM FAQ Knowledge Base</CardTitle>
                <CardDescription>
                  Maintain standardized course, fee, and admission answers for counsellors and demo mentors.
                </CardDescription>
              </div>
              <Button asChild size="sm">
                <Link to="/crm/faqs">Open FAQ Manager</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {roleOps.faqs.length === 0 ? (
                <EmptyState
                  title="No FAQs Published Yet"
                  description="Open FAQ Manager to add categorized answers for your counselling team."
                />
              ) : (
                <div className="grid gap-2.5 md:grid-cols-2">
                  {roleOps.faqs.slice(0, 4).map((faq) => (
                    <div key={faq.id} className="rounded-lg border border-border bg-secondary/60 p-3 text-sm">
                      <p className="text-xs font-semibold text-primary">{faq.category}</p>
                      <p className="mt-0.5 font-medium text-foreground">{faq.question}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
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
        onSaved={() => {
          refresh();
          roleOps.refresh();
        }}
      />
    </div>
  );
};
