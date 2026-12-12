import * as React from "react"
import { Link, useOutletContext } from "react-router-dom"
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Kanban,
  Plus,
  Target,
  TrendingUp,
  UserCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { PageHeading, StatusBadge } from "@/components/common"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { CrmSubNav } from "../components/CrmSubNav"
import { LeadDetailsDialog } from "../components/LeadDetailsDialog"
import { LeadFormDialog } from "../components/LeadFormDialog"
import type { LeadRecord } from "@/types/crm"

export const CrmDashboardPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { leads, pipelines, stages, followups, staff, conversions } = useCrm()

  const [isAddOpen, setIsAddOpen] = React.useState(false)
  const [editingLead, setEditingLead] = React.useState<LeadRecord | null>(null)
  const [detailsLead, setDetailsLead] = React.useState<LeadRecord | null>(null)

  const companyLeads = leads.filter((l) => l.companyId === activeCompany.id)
  const companyPipelines = pipelines.filter(
    (p) => p.companyId === activeCompany.id && p.isActive
  )
  const activePipeline =
    companyPipelines.find((p) => p.isDefault) ?? companyPipelines[0]
  const pipelineStages = stages
    .filter(
      (s) =>
        s.companyId === activeCompany.id &&
        s.pipelineId === activePipeline?.id
    )
    .sort((a, b) => a.sortOrder - b.sortOrder)

  const companyFollowups = followups.filter(
    (f) => f.companyId === activeCompany.id
  )
  const missedFollowups = companyFollowups.filter((f) => f.status === "Missed")
  const convertedCount = conversions.filter(
    (c) => c.companyId === activeCompany.id
  ).length
  const unassignedCount = companyLeads.filter((l) => !l.assignedTo).length

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="CRM & Lead Management"
        description={`Configurable lead pipelines, duplicate-safe enquiries, and follow-up governance for ${activeCompany.name} (${activeCompany.code}).`}
        breadcrumbs={[{ label: "CRM" }]}
        badge={
          <Badge variant="outline" className="border-primary/40 text-primary">
            Demo Data Mode
          </Badge>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="gap-1.5">
              <Link to="/crm/pipeline">
                <Kanban className="h-4 w-4" />
                <span>Kanban Board</span>
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setEditingLead(null)
                setIsAddOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              <span>Add Lead</span>
            </Button>
          </>
        }
      />

      <CrmSubNav />

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total Leads
            </CardTitle>
            <Target className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyLeads.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {unassignedCount} awaiting assignment
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Active Pipeline
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{pipelineStages.length} Stages</div>
            <p className="mt-1 text-xs text-muted-foreground truncate">
              {activePipeline?.name ?? "Default"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Follow-ups &amp; Escalations
            </CardTitle>
            <CalendarClock className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{companyFollowups.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              {missedFollowups.length} missed (escalated)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Converted Leads
            </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{convertedCount}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Duplicate conversion protected
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Stage Distribution & Missed Follow-up Alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Pipeline Stage Breakdown
            </CardTitle>
            <CardDescription>
              Live counts for {activePipeline?.name ?? "active pipeline"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {pipelineStages.map((stage) => {
              const count = companyLeads.filter(
                (l) => l.stageId === stage.id
              ).length
              const pct =
                companyLeads.length > 0
                  ? Math.round((count / companyLeads.length) * 100)
                  : 0
              return (
                <div key={stage.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-foreground">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: stage.color }}
                      />
                      {stage.name}
                    </span>
                    <span className="text-muted-foreground">
                      {count} lead{count === 1 ? "" : "s"} ({stage.probability}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: stage.color,
                      }}
                    />
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold">
                Recent Leads &amp; Follow-up Alerts
              </CardTitle>
              <CardDescription>
                Quick access to leads and missed follow-up escalations
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm" className="text-xs gap-1">
              <Link to="/crm/leads">
                View All <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {missedFollowups.length > 0 && (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-destructive">
                    {missedFollowups.length} Missed Follow-up Escalation
                    {missedFollowups.length > 1 ? "s" : ""}
                  </p>
                  <p className="text-muted-foreground text-[11px]">
                    Review overdue follow-ups in the{" "}
                    <Link to="/crm/followups" className="underline font-medium">
                      Follow-up Tracker
                    </Link>
                    .
                  </p>
                </div>
              </div>
            )}

            <div className="divide-y divide-border/60">
              {companyLeads.slice(0, 5).map((lead) => {
                const st = stages.find((s) => s.id === lead.stageId)
                const owner = staff.find((s) => s.id === lead.assignedTo)
                return (
                  <div
                    key={lead.id}
                    onClick={() => setDetailsLead(lead)}
                    className="flex items-center justify-between py-2.5 cursor-pointer hover:bg-muted/30 px-2 rounded transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {lead.leadName}
                      </p>
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                        <span>{st?.name ?? "Stage"}</span>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="h-3 w-3" />
                          {owner?.name ?? "Unassigned"}
                        </span>
                      </p>
                    </div>
                    <StatusBadge
                      status={
                        lead.status === "Converted" || lead.status === "Won"
                          ? "approved"
                          : lead.status === "Lost"
                          ? "rejected"
                          : "active"
                      }
                      label={lead.status}
                    />
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <LeadFormDialog
        open={isAddOpen || Boolean(editingLead)}
        onOpenChange={(open) => {
          if (!open) {
            setIsAddOpen(false)
            setEditingLead(null)
          }
        }}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        editingLead={editingLead}
      />

      <LeadDetailsDialog
        lead={detailsLead}
        open={Boolean(detailsLead)}
        onOpenChange={(open) => {
          if (!open) setDetailsLead(null)
        }}
        onEdit={(lead) => setEditingLead(lead)}
      />
    </div>
  )
}
