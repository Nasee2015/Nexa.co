import * as React from "react"
import { useOutletContext } from "react-router-dom"
import { RefreshCw, Sparkles, UserCheck, Users } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import { PageHeading, StatusBadge } from "@/components/common"
import { CheckboxInput, SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useToast } from "@/hooks/use-toast"
import { CrmSubNav } from "../components/CrmSubNav"
import type { AssignmentStrategy, LeadAssignmentRecord } from "@/types/crm"

export const LeadAssignmentPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const {
    staff,
    leads,
    assignments,
    assignmentRules,
    assignLead,
    autoAssignLead,
    toggleStaffAvailability,
    updateAssignmentStrategy,
  } = useCrm()
  const { success, error: toastError } = useToast()

  const companyStaff = staff.filter(
    (s) => s.companyId === activeCompany.id && s.isActiveMember
  )
  const companyLeads = leads.filter((l) => l.companyId === activeCompany.id)
  const companyAssignments = assignments.filter(
    (a) => a.companyId === activeCompany.id
  )
  const activeRule = assignmentRules.find(
    (r) => r.companyId === activeCompany.id
  )

  const handleManualReassign = (leadId: string, newAssigneeId: string) => {
    if (!newAssigneeId) return
    try {
      assignLead(
        activeCompany.id,
        leadId,
        newAssigneeId,
        "Reassignment",
        "Manager manual reassignment"
      )
      const member = companyStaff.find((s) => s.id === newAssigneeId)
      success("Lead Reassigned", `Assigned to ${member?.name ?? "staff"}.`)
    } catch (err) {
      toastError(
        "Assignment Error",
        err instanceof Error ? err.message : "Unable to assign lead."
      )
    }
  }

  const columns: DataTableColumn<LeadAssignmentRecord>[] = [
    {
      id: "leadId",
      header: "Lead",
      accessorFn: (row) =>
        leads.find((l) => l.id === row.leadId)?.leadName ?? row.leadId,
      sortable: true,
    },
    {
      id: "assignedTo",
      header: "Assigned To",
      accessorFn: (row) =>
        staff.find((s) => s.id === row.assignedTo)?.name ?? row.assignedTo,
      sortable: true,
    },
    {
      id: "assignmentType",
      header: "Method",
      accessorKey: "assignmentType",
      cell: (row) => <Badge variant="outline">{row.assignmentType}</Badge>,
    },
    {
      id: "reason",
      header: "Reason",
      accessorKey: "reason",
      className: "text-muted-foreground",
    },
    {
      id: "assignedAt",
      header: "Assigned At",
      accessorKey: "assignedAt",
      sortable: true,
      cell: (row) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {new Date(row.assignedAt).toLocaleString()}
        </span>
      ),
    },
  ]

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Lead Assignment & Workload"
        description={`Manage Manual, Round Robin, and Workload-based distribution rules and employee availability for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "CRM", href: "/crm" },
          { label: "Assignments" },
        ]}
      />

      <CrmSubNav />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Assignment Strategy Configuration */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-primary" />
              Auto-Assignment Rule
            </CardTitle>
            <CardDescription>
              Configure intake distribution strategy for {activeCompany.code}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <SelectInput
              label="Distribution Strategy"
              value={activeRule?.strategy ?? "Round Robin"}
              onChange={(e) => {
                const nextStrategy = e.target.value as AssignmentStrategy
                updateAssignmentStrategy(
                  activeCompany.id,
                  nextStrategy,
                  activeRule?.respectAvailability ?? true
                )
                success(
                  "Rule Updated",
                  `Strategy set to ${nextStrategy} for ${activeCompany.code}.`
                )
              }}
              options={[
                { label: "Manual Assignment", value: "Manual" },
                { label: "Round Robin", value: "Round Robin" },
                { label: "Workload-Based (Lowest Open)", value: "Workload" },
              ]}
            />

            <CheckboxInput
              label="Respect Employee Availability"
              description="Skip unavailable staff during Round Robin and Workload assignment."
              checked={activeRule?.respectAvailability ?? true}
              onCheckedChange={(checked) =>
                updateAssignmentStrategy(
                  activeCompany.id,
                  activeRule?.strategy ?? "Round Robin",
                  checked
                )
              }
            />
          </CardContent>
        </Card>

        {/* Staff Workload & Availability */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              Active Company Staff Workload &amp; Availability
            </CardTitle>
            <CardDescription>
              Only active members of {activeCompany.name} are eligible for lead assignment.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {companyStaff.map((member) => {
              const activeCount = companyLeads.filter(
                (l) => l.assignedTo === member.id && l.status === "Open"
              ).length

              return (
                <div
                  key={member.id}
                  className="flex items-center justify-between rounded-lg border border-border p-3"
                >
                  <div>
                    <div className="text-xs font-semibold text-foreground">
                      {member.name}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {member.role} • {activeCount} open lead
                      {activeCount === 1 ? "" : "s"}
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={member.isAvailable ? "outline" : "secondary"}
                    className="h-7 text-[11px]"
                    onClick={() => {
                      toggleStaffAvailability(member.id, !member.isAvailable)
                      success(
                        "Availability Updated",
                        `${member.name} marked ${!member.isAvailable ? "Available" : "Unavailable"}.`
                      )
                    }}
                  >
                    <StatusBadge
                      status={member.isAvailable ? "active" : "inactive"}
                      label={member.isAvailable ? "Available" : "Away"}
                    />
                  </Button>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      {/* Lead Reassignment Quick Queue */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-primary" />
            Lead Assignment &amp; Manager Reassignment
          </CardTitle>
          <CardDescription>
            Reassign leads manually or trigger automatic rule-based assignment.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y divide-border/60">
          {companyLeads.map((lead) => (
            <div
              key={lead.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground truncate">
                  {lead.leadName}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Status: {lead.status} • Priority: {lead.priority}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label={`Assign ${lead.leadName}`}
                  value={lead.assignedTo ?? ""}
                  onChange={(e) => handleManualReassign(lead.id, e.target.value)}
                  className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
                >
                  <option value="">Unassigned</option>
                  {companyStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1 text-xs"
                  onClick={() => {
                    try {
                      const assigned = autoAssignLead(activeCompany.id, lead.id)
                      success(
                        "Auto-Assigned",
                        `${lead.leadName} → ${assigned.name}`
                      )
                    } catch (err) {
                      toastError(
                        "Auto-Assign Failed",
                        err instanceof Error ? err.message : "No available staff."
                      )
                    }
                  }}
                >
                  <Sparkles className="h-3 w-3" />
                  Auto
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Assignment History Table */}
      <DataTable
        data={companyAssignments}
        columns={columns}
        getRowId={(r) => r.id}
        searchable={false}
        paginated
        pageSize={5}
        emptyTitle="No assignment history yet"
        emptyDescription="Assign or reassign a lead to record assignment history."
      />
    </div>
  )
}
