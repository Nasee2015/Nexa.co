import * as React from "react"
import {
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Edit,
  GitCommit,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { StatusBadge } from "@/components/common"
import { DetailsDialog } from "@/components/dialogs"
import { SelectInput, TextInput } from "@/components/forms"
import { useCrm } from "@/hooks/use-crm"
import { useToast } from "@/hooks/use-toast"
import type { ConversionTargetType, LeadRecord } from "@/types/crm"

export interface LeadDetailsDialogProps {
  lead: LeadRecord | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: (lead: LeadRecord) => void
}

const CONVERSION_TARGETS: Array<{ label: string; value: ConversionTargetType }> = [
  { label: "Student Admission (Waytone / Ithra)", value: "StudentAdmission" },
  { label: "Business Client (Bizgroo)", value: "BusinessClient" },
  { label: "Commercial Project (Bizgroo)", value: "Project" },
]

export const LeadDetailsDialog: React.FC<LeadDetailsDialogProps> = ({
  lead,
  open,
  onOpenChange,
  onEdit,
}) => {
  const {
    pipelines,
    stages,
    sources,
    staff,
    contacts,
    followups,
    interactions,
    stageHistory,
    assignments,
    conversions,
    convertLead,
  } = useCrm()
  const { success, error: toastError } = useToast()

  const [targetType, setTargetType] =
    React.useState<ConversionTargetType>("BusinessClient")
  const [conversionNotes, setConversionNotes] = React.useState("")

  if (!lead) return null

  const pipeline = pipelines.find((p) => p.id === lead.pipelineId)
  const stage = stages.find((s) => s.id === lead.stageId)
  const source = sources.find((s) => s.id === lead.sourceId)
  const assignee = staff.find((s) => s.id === lead.assignedTo)
  const linkedContact = contacts.find((c) => c.id === lead.contactId)

  const leadFollowups = followups.filter((f) => f.leadId === lead.id)
  const leadInteractions = interactions.filter((i) => i.leadId === lead.id)
  const leadStageHistory = stageHistory.filter((h) => h.leadId === lead.id)
  const leadAssignments = assignments.filter((a) => a.leadId === lead.id)
  const existingConversion = conversions.find((c) => c.leadId === lead.id)

  const handleConvert = () => {
    try {
      convertLead(lead.companyId, lead.id, targetType, conversionNotes)
      setConversionNotes("")
      success(
        "Lead Converted Safely (Demo)",
        `Snapshot preserved for ${lead.leadName} (${targetType}). Duplicate conversions are now locked.`
      )
    } catch (err) {
      toastError(
        "Conversion Blocked",
        err instanceof Error ? err.message : "Unable to convert lead."
      )
    }
  }

  return (
    <DetailsDialog
      open={open}
      onOpenChange={onOpenChange}
      title={lead.leadName}
      subtitle={`${pipeline?.name ?? "Pipeline"} • ${stage?.name ?? "Stage"}`}
      badge={
        <div className="flex items-center gap-1.5">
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
          <Badge variant="outline">{lead.priority}</Badge>
        </div>
      }
      fields={[
        {
          label: "Phone",
          value: (
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-muted-foreground" />
              {lead.phone || "—"}
            </span>
          ),
        },
        {
          label: "Email",
          value: (
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-muted-foreground" />
              {lead.email || "—"}
            </span>
          ),
        },
        { label: "Lead Source", value: source?.name ?? "Unspecified" },
        { label: "Assigned To", value: assignee?.name ?? "Unassigned" },
        {
          label: "Linked Shared Contact",
          value: linkedContact
            ? `${linkedContact.contactName} (${linkedContact.contactType})`
            : "Standalone Lead",
        },
        {
          label: "Normalized Phone Key",
          value: lead.normalizedPhone || "—",
        },
        { label: "Notes", value: lead.notes || "No notes.", fullWidth: true },
      ]}
      footerActions={
        <Button
          type="button"
          size="sm"
          className="gap-1.5"
          onClick={() => {
            onOpenChange(false)
            onEdit(lead)
          }}
        >
          <Edit className="h-3.5 w-3.5" />
          Edit Lead
        </Button>
      }
    >
      {/* Follow-ups */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <CalendarClock className="h-3.5 w-3.5 text-primary" />
          Follow-ups ({leadFollowups.length})
        </h4>
        {leadFollowups.length === 0 ? (
          <p className="text-xs text-muted-foreground">No follow-ups scheduled.</p>
        ) : (
          <div className="space-y-1.5">
            {leadFollowups.map((fu) => (
              <div
                key={fu.id}
                className="flex items-center justify-between rounded-md border border-border bg-muted/20 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-medium text-foreground">
                    {fu.followupType}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    • {new Date(fu.followupDate).toLocaleString()}
                  </span>
                  {fu.notes && (
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {fu.notes}
                    </p>
                  )}
                </div>
                <Badge
                  variant={
                    fu.status === "Completed"
                      ? "success"
                      : fu.status === "Missed"
                      ? "destructive"
                      : "info"
                  }
                  className="text-[10px]"
                >
                  {fu.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Stage & Assignment History */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <GitCommit className="h-3.5 w-3.5 text-primary" />
            Stage History ({leadStageHistory.length})
          </h4>
          {leadStageHistory.length === 0 ? (
            <p className="text-xs text-muted-foreground">No stage transitions yet.</p>
          ) : (
            <ul className="space-y-1.5 text-[11px]">
              {leadStageHistory.map((sh) => {
                const toStage = stages.find((s) => s.id === sh.toStageId)
                return (
                  <li
                    key={sh.id}
                    className="rounded border border-border/60 bg-muted/20 p-2"
                  >
                    <span className="font-semibold text-foreground">
                      {toStage?.name ?? "Stage"}
                    </span>{" "}
                    — {sh.changedBy}
                    <div className="text-muted-foreground">{sh.reason}</div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <UserCheck className="h-3.5 w-3.5 text-primary" />
            Assignments &amp; Interactions
          </h4>
          <ul className="space-y-1.5 text-[11px]">
            {leadAssignments.map((a) => {
              const target = staff.find((s) => s.id === a.assignedTo)
              return (
                <li
                  key={a.id}
                  className="rounded border border-border/60 bg-muted/20 p-2"
                >
                  <span className="font-semibold text-foreground">
                    {target?.name ?? a.assignedTo}
                  </span>{" "}
                  ({a.assignmentType})
                  <div className="text-muted-foreground">{a.reason}</div>
                </li>
              )
            })}
            {leadInteractions.map((i) => (
              <li
                key={i.id}
                className="rounded border border-border/60 bg-muted/20 p-2"
              >
                <span className="font-semibold text-foreground">
                  {i.interactionType}
                </span>
                : {i.outcome}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Transactional Lead Conversion Safeguard Panel */}
      <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-primary flex items-center gap-1.5">
            <ArrowRightLeft className="h-4 w-4" />
            Lead Conversion Safeguard
          </span>
          {existingConversion && (
            <Badge variant="success" className="gap-1 text-[10px]">
              <CheckCircle2 className="h-3 w-3" />
              Converted
            </Badge>
          )}
        </div>

        {existingConversion ? (
          <div className="text-xs text-muted-foreground space-y-1">
            <p className="text-foreground font-medium">
              Converted to {existingConversion.targetType} on{" "}
              {new Date(existingConversion.convertedAt).toLocaleDateString()}
            </p>
            <p className="flex items-center gap-1.5 text-[11px]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Duplicate conversions are locked; original lead snapshot preserved.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-[11px] text-muted-foreground">
              Prepare transactional conversion record preserving original lead data without creating duplicate client records.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SelectInput
                label="Conversion Target"
                value={targetType}
                onChange={(e) =>
                  setTargetType(e.target.value as ConversionTargetType)
                }
                options={CONVERSION_TARGETS}
              />
              <TextInput
                label="Conversion Notes"
                placeholder="Optional handoff notes..."
                value={conversionNotes}
                onChange={(e) => setConversionNotes(e.target.value)}
              />
            </div>
            <Button
              type="button"
              size="sm"
              onClick={handleConvert}
              className="gap-1.5"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Convert Lead (Demo Safeguard)
            </Button>
          </div>
        )}
      </div>
    </DetailsDialog>
  )
}
