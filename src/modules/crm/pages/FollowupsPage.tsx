import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  List,
  Plus,
  XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DataTable, type DataTableColumn } from "@/components/data-table"
import { FilterDropdown, PageHeading } from "@/components/common"
import { FormDialog } from "@/components/dialogs"
import {
  DatePickerInput,
  SelectInput,
  TextareaInput,
} from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useToast } from "@/hooks/use-toast"
import { CrmSubNav } from "../components/CrmSubNav"
import type {
  FollowupStatus,
  FollowupType,
  LeadFollowupRecord,
} from "@/types/crm"

const FOLLOWUP_TYPES: FollowupType[] = [
  "Call",
  "Email",
  "Meeting",
  "Demo",
  "Counselling",
  "WhatsApp",
  "Site Visit",
  "Other",
]

const FOLLOWUP_STATUSES: FollowupStatus[] = [
  "Scheduled",
  "Completed",
  "Missed",
  "Rescheduled",
  "Cancelled",
]

export const FollowupsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { leads, followups, staff, scheduleFollowup, updateFollowupStatus } =
    useCrm()
  const { success, warning, error: toastError } = useToast()

  const [viewMode, setViewMode] = React.useState<"list" | "calendar">("list")
  const [statusFilter, setStatusFilter] = React.useState<string[]>([])
  const [isAddOpen, setIsAddOpen] = React.useState(false)

  // Schedule form state
  const [leadId, setLeadId] = React.useState("")
  const [assignedTo, setAssignedTo] = React.useState("")
  const [followupDate, setFollowupDate] = React.useState("2026-12-15")
  const [followupType, setFollowupType] = React.useState<FollowupType>("Call")
  const [notes, setNotes] = React.useState("")

  const companyLeads = leads.filter((l) => l.companyId === activeCompany.id)
  const companyStaff = staff.filter(
    (s) => s.companyId === activeCompany.id && s.isActiveMember
  )
  const companyFollowups = React.useMemo(
    () => followups.filter((f) => f.companyId === activeCompany.id),
    [followups, activeCompany.id]
  )

  const filteredFollowups = React.useMemo(
    () =>
      companyFollowups.filter(
        (f) => statusFilter.length === 0 || statusFilter.includes(f.status)
      ),
    [companyFollowups, statusFilter]
  )

  // Group follow-ups by date for Calendar Agenda view
  const groupedByDate = React.useMemo(() => {
    const map = new Map<string, LeadFollowupRecord[]>()
    const sorted = [...filteredFollowups].sort((a, b) =>
      a.followupDate.localeCompare(b.followupDate)
    )
    for (const item of sorted) {
      const dateKey = item.followupDate.slice(0, 10)
      const existing = map.get(dateKey) ?? []
      map.set(dateKey, [...existing, item])
    }
    return Array.from(map.entries())
  }, [filteredFollowups])

  const handleScheduleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!leadId || !followupDate) {
      toastError("Validation failed", "Select a lead and follow-up date.")
      return
    }
    scheduleFollowup({
      companyId: activeCompany.id,
      leadId,
      assignedTo: assignedTo || null,
      followupDate: `${followupDate}T10:00:00.000Z`,
      followupType,
      notes,
    })
    setIsAddOpen(false)
    setNotes("")
    success("Follow-up Scheduled", "Added follow-up task to lead timeline.")
  }

  const columns: DataTableColumn<LeadFollowupRecord>[] = [
    {
      id: "leadId",
      header: "Lead",
      accessorFn: (row) =>
        leads.find((l) => l.id === row.leadId)?.leadName ?? "Lead",
      sortable: true,
      cell: (row) => {
        const lead = leads.find((l) => l.id === row.leadId)
        return (
          <div>
            <div className="font-semibold text-foreground">
              {lead?.leadName ?? row.leadId}
            </div>
            <div className="text-[11px] text-muted-foreground">{row.notes}</div>
          </div>
        )
      },
    },
    {
      id: "followupType",
      header: "Type",
      accessorKey: "followupType",
      sortable: true,
      cell: (row) => <Badge variant="outline">{row.followupType}</Badge>,
    },
    {
      id: "followupDate",
      header: "Scheduled For",
      accessorKey: "followupDate",
      sortable: true,
      cell: (row) => (
        <span className="font-mono text-xs">
          {new Date(row.followupDate).toLocaleString()}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      accessorKey: "status",
      sortable: true,
      cell: (row) => (
        <div className="flex items-center gap-1.5">
          <Badge
            variant={
              row.status === "Completed"
                ? "success"
                : row.status === "Missed"
                ? "destructive"
                : row.status === "Rescheduled"
                ? "warning"
                : "info"
            }
          >
            {row.status}
          </Badge>
          {row.escalatedToManager && (
            <Badge variant="destructive" className="text-[9px] gap-1">
              <AlertTriangle className="h-2.5 w-2.5" />
              Escalated
            </Badge>
          )}
        </div>
      ),
    },
    {
      id: "quickActions",
      header: "Update",
      align: "right",
      cell: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 text-[11px] gap-1"
            disabled={row.status === "Completed"}
            onClick={() => {
              updateFollowupStatus(row.id, "Completed", "Completed in CRM")
              success("Follow-up Completed", "Outcome recorded.")
            }}
          >
            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
            Complete
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-[11px] text-destructive"
            disabled={row.status === "Missed"}
            onClick={() => {
              updateFollowupStatus(row.id, "Missed", "Marked missed -> escalated")
              warning(
                "Follow-up Missed",
                "Flagged for manager escalation."
              )
            }}
          >
            <XCircle className="h-3 w-3" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Follow-up Calendar & Tracker"
        description={`Track scheduled calls, demos, counselling sessions, and missed follow-up escalations for ${activeCompany.name}.`}
        breadcrumbs={[
          { label: "CRM", href: "/crm" },
          { label: "Follow-ups" },
        ]}
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant={viewMode === "list" ? "default" : "outline"}
              size="sm"
              className="gap-1.5"
              onClick={() => setViewMode("list")}
            >
              <List className="h-3.5 w-3.5" />
              List
            </Button>
            <Button
              type="button"
              variant={viewMode === "calendar" ? "default" : "outline"}
              size="sm"
              className="gap-1.5"
              onClick={() => setViewMode("calendar")}
            >
              <Calendar className="h-3.5 w-3.5" />
              Calendar
            </Button>
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                setLeadId(companyLeads[0]?.id ?? "")
                setAssignedTo(companyStaff[0]?.id ?? "")
                setIsAddOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Schedule
            </Button>
          </div>
        }
      />

      <CrmSubNav />

      {viewMode === "list" ? (
        <DataTable
          data={filteredFollowups}
          columns={columns}
          getRowId={(r) => r.id}
          searchable={false}
          toolbarFilters={
            <FilterDropdown
              label="Status"
              multiple
              options={FOLLOWUP_STATUSES.map((st) => ({
                label: st,
                value: st,
                count: companyFollowups.filter((f) => f.status === st).length,
              }))}
              selectedValues={statusFilter}
              onSelectionChange={setStatusFilter}
            />
          }
          paginated
          pageSize={8}
          emptyTitle="No follow-ups scheduled"
          emptyDescription="Schedule a follow-up call, demo, or meeting for an active lead."
          emptyActionLabel="Schedule Follow-up"
          onEmptyAction={() => setIsAddOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {groupedByDate.map(([dateStr, items]) => (
            <Card key={dateStr}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-primary" />
                  {dateStr}
                  <Badge variant="secondary" className="ml-auto text-[10px]">
                    {items.length}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {items.map((item) => {
                  const lead = leads.find((l) => l.id === item.leadId)
                  return (
                    <div
                      key={item.id}
                      className="rounded-md border border-border bg-muted/20 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground truncate">
                          {lead?.leadName ?? item.leadId}
                        </span>
                        <Badge
                          variant={
                            item.status === "Missed"
                              ? "destructive"
                              : item.status === "Completed"
                              ? "success"
                              : "info"
                          }
                          className="text-[10px]"
                        >
                          {item.status}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {item.followupType} • {item.notes}
                      </p>
                    </div>
                  )
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <FormDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        title="Schedule Lead Follow-up"
        description={`Create a follow-up task under ${activeCompany.name}.`}
        submitLabel="Schedule Follow-up"
        onSubmit={handleScheduleSubmit}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectInput
            label="Lead"
            required
            value={leadId}
            onChange={(e) => setLeadId(e.target.value)}
            options={companyLeads.map((l) => ({
              label: l.leadName,
              value: l.id,
            }))}
          />
          <SelectInput
            label="Follow-up Type"
            required
            value={followupType}
            onChange={(e) => setFollowupType(e.target.value as FollowupType)}
            options={FOLLOWUP_TYPES.map((t) => ({ label: t, value: t }))}
          />
          <DatePickerInput
            label="Follow-up Date"
            required
            value={followupDate}
            onChange={(e) => setFollowupDate(e.target.value)}
          />
          <SelectInput
            label="Assigned Staff"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            options={companyStaff.map((s) => ({ label: s.name, value: s.id }))}
          />
        </div>
        <TextareaInput
          label="Notes / Agenda"
          placeholder="Outline call agenda, demo prep, or discussion points..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </FormDialog>
    </div>
  )
}
