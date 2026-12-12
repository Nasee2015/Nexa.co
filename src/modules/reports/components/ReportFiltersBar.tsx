import * as React from "react"
import { Download, Globe, RotateCcw } from "lucide-react"
import { DatePickerInput, SelectInput, TextInput } from "@/components/forms"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  createDefaultFilterState,
  resolveDateRangeBounds,
} from "@/services/reports"
import type { CrmStaffMember, LeadSourceRecord, PipelineRecord } from "@/types/crm"
import type { ClientRecord, ProjectRecord, ServiceRecord } from "@/types/delivery"
import type {
  AnalyticsFilterState,
  DateRangePreset,
  ExportFormat,
} from "@/types/reports"

const DATE_PRESETS: Array<{ value: DateRangePreset; label: string }> = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "this_week", label: "This Week" },
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "this_quarter", label: "This Quarter" },
  { value: "this_year", label: "This Year" },
  { value: "custom", label: "Custom Date Range" },
]

export interface ReportFiltersBarProps {
  filters: AnalyticsFilterState
  onChange: (next: AnalyticsFilterState) => void
  staff?: CrmStaffMember[]
  clients?: ClientRecord[]
  projects?: ProjectRecord[]
  services?: ServiceRecord[]
  sources?: LeadSourceRecord[]
  pipelines?: PipelineRecord[]
  statusOptions?: string[]
  showEmployee?: boolean
  showDepartment?: boolean
  showClient?: boolean
  showProject?: boolean
  showService?: boolean
  showLeadSource?: boolean
  showPipeline?: boolean
  showStatus?: boolean
  onExport?: (format: ExportFormat) => void
}

export const ReportFiltersBar: React.FC<ReportFiltersBarProps> = ({
  filters,
  onChange,
  staff = [],
  clients = [],
  projects = [],
  services = [],
  sources = [],
  pipelines = [],
  statusOptions = [],
  showEmployee = false,
  showDepartment = false,
  showClient = false,
  showProject = false,
  showService = false,
  showLeadSource = false,
  showPipeline = false,
  showStatus = false,
  onExport,
}) => {
  const handlePresetChange = (preset: DateRangePreset) => {
    const bounds = resolveDateRangeBounds(
      preset,
      filters.startDate,
      filters.endDate,
      filters.timezone
    )
    onChange({
      ...filters,
      preset,
      startDate: bounds.startDate,
      endDate: bounds.endDate,
    })
  }

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Globe className="h-3.5 w-3.5 text-primary" />
          <span>
            Company Timezone: <strong>{filters.timezone}</strong> · Active
            Window: <strong>{filters.startDate}</strong> to{" "}
            <strong>{filters.endDate}</strong>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              onChange(createDefaultFilterState(filters.timezone, "this_year"))
            }
          >
            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
            Reset
          </Button>
          {onExport && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline">
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Export Report
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onExport("PDF")}>
                  Export as PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onExport("Excel")}>
                  Export as Excel (.xls)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => onExport("CSV")}>
                  Export as CSV
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SelectInput
          label="Date Range"
          value={filters.preset}
          onChange={(e) =>
            handlePresetChange(e.target.value as DateRangePreset)
          }
          options={DATE_PRESETS}
        />

        {filters.preset === "custom" && (
          <>
            <DatePickerInput
              label="From Date"
              value={filters.startDate}
              onChange={(e) =>
                onChange({ ...filters, startDate: e.target.value })
              }
            />
            <DatePickerInput
              label="To Date"
              value={filters.endDate}
              onChange={(e) =>
                onChange({ ...filters, endDate: e.target.value })
              }
            />
          </>
        )}

        {showEmployee && (
          <SelectInput
            label="Employee"
            value={filters.employeeId}
            onChange={(e) =>
              onChange({ ...filters, employeeId: e.target.value })
            }
            options={[
              { value: "", label: "All Employees" },
              ...staff.map((s) => ({
                value: s.id,
                label: `${s.name} (${s.role})`,
              })),
            ]}
          />
        )}

        {showDepartment && (
          <TextInput
            label="Department / Role Filter"
            value={filters.department}
            placeholder="e.g. Engineering, Growth"
            onChange={(e) =>
              onChange({ ...filters, department: e.target.value })
            }
          />
        )}

        {showClient && (
          <SelectInput
            label="Client"
            value={filters.clientId}
            onChange={(e) =>
              onChange({ ...filters, clientId: e.target.value })
            }
            options={[
              { value: "", label: "All Clients" },
              ...clients.map((c) => ({
                value: c.id,
                label: c.clientName,
              })),
            ]}
          />
        )}

        {showProject && (
          <SelectInput
            label="Project"
            value={filters.projectId}
            onChange={(e) =>
              onChange({ ...filters, projectId: e.target.value })
            }
            options={[
              { value: "", label: "All Projects" },
              ...projects.map((p) => ({
                value: p.id,
                label: `${p.projectCode} — ${p.projectName}`,
              })),
            ]}
          />
        )}

        {showService && (
          <SelectInput
            label="Service"
            value={filters.serviceId}
            onChange={(e) =>
              onChange({ ...filters, serviceId: e.target.value })
            }
            options={[
              { value: "", label: "All Services" },
              ...services.map((s) => ({
                value: s.id,
                label: s.serviceName,
              })),
            ]}
          />
        )}

        {showLeadSource && (
          <SelectInput
            label="Lead Source"
            value={filters.leadSourceId}
            onChange={(e) =>
              onChange({ ...filters, leadSourceId: e.target.value })
            }
            options={[
              { value: "", label: "All Lead Sources" },
              ...sources.map((s) => ({
                value: s.id,
                label: s.name,
              })),
            ]}
          />
        )}

        {showPipeline && (
          <SelectInput
            label="CRM Pipeline"
            value={filters.pipelineId}
            onChange={(e) =>
              onChange({ ...filters, pipelineId: e.target.value })
            }
            options={[
              { value: "", label: "All Pipelines" },
              ...pipelines.map((p) => ({
                value: p.id,
                label: p.name,
              })),
            ]}
          />
        )}

        {showStatus && statusOptions.length > 0 && (
          <SelectInput
            label="Status"
            value={filters.status}
            onChange={(e) =>
              onChange({ ...filters, status: e.target.value })
            }
            options={[
              { value: "", label: "All Statuses" },
              ...statusOptions.map((st) => ({ value: st, label: st })),
            ]}
          />
        )}
      </div>
    </div>
  )
}
