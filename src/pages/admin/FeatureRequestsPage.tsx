import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  CheckCircle2,
  Eye,
  FilePlus2,
  Lock,
  Plus,
  Send,
  ShieldCheck,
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
import {
  DataTable,
  type DataTableAction,
  type DataTableColumn,
} from "@/components/data-table"
import {
  FilterDropdown,
  PageHeading,
  StatusBadge,
} from "@/components/common"
import { DetailsDialog, FormDialog } from "@/components/dialogs"
import { SelectInput, TextareaInput, TextInput } from "@/components/forms"
import {
  FEATURE_REQUEST_STATUSES,
  FEATURE_REQUEST_TYPES,
} from "@/config/modules"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useAuth } from "@/hooks/use-auth"
import { useModules } from "@/hooks/use-modules"
import { useToast } from "@/hooks/use-toast"
import type {
  FeatureRequestRecord,
  FeatureRequestStatus,
  FeatureRequestType,
} from "@/types/modules"

function getStatusBadgeVariant(status: FeatureRequestStatus) {
  switch (status) {
    case "Released":
    case "Approved":
      return "success" as const
    case "Under Review":
    case "In Development":
    case "Testing":
      return "info" as const
    case "More Information Required":
      return "warning" as const
    case "Rejected":
      return "destructive" as const
    case "Submitted":
    default:
      return "secondary" as const
  }
}

export const FeatureRequestsPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { hasRole } = useAuth()
  const {
    modules,
    featureRequests,
    isModuleEnabled,
    submitFeatureRequest,
    updateFeatureRequestStatus,
  } = useModules()
  const { success, error: toastError } = useToast()

  const isSuperAdmin = hasRole(["Super Admin"])

  // Filter & table state
  const [searchQuery, setSearchQuery] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState<string[]>([])
  const [selectedRequest, setSelectedRequest] =
    React.useState<FeatureRequestRecord | null>(null)
  const [reviewNotesInput, setReviewNotesInput] = React.useState("")
  const [reviewStatusInput, setReviewStatusInput] =
    React.useState<FeatureRequestStatus>("Under Review")

  // Submit dialog state
  const [isSubmitOpen, setIsSubmitOpen] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [requestType, setRequestType] =
    React.useState<FeatureRequestType>("New Feature")
  const [description, setDescription] = React.useState("")
  const [reason, setReason] = React.useState("")
  const [expectedWorkflow, setExpectedWorkflow] = React.useState("")
  const [formErrors, setFormErrors] = React.useState<{
    title?: string
    description?: string
    reason?: string
    expectedWorkflow?: string
  }>({})

  const companyRequests = React.useMemo(
    () =>
      featureRequests.filter((req) => req.companyId === activeCompany.id),
    [featureRequests, activeCompany.id]
  )

  const filteredRequests = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return companyRequests.filter((req) => {
      const matchesQuery =
        !q ||
        req.title.toLowerCase().includes(q) ||
        req.description.toLowerCase().includes(q) ||
        req.requestType.toLowerCase().includes(q)

      const matchesStatus =
        statusFilter.length === 0 || statusFilter.includes(req.status)

      return matchesQuery && matchesStatus
    })
  }, [companyRequests, searchQuery, statusFilter])

  const enabledModulesForCompany = React.useMemo(
    () => modules.filter((m) => isModuleEnabled(activeCompany.id, m.moduleKey)),
    [modules, activeCompany.id, isModuleEnabled]
  )

  const validateForm = (): boolean => {
    const next: typeof formErrors = {}
    if (!title.trim() || title.trim().length < 4) {
      next.title = "Request title is required (at least 4 characters)."
    }
    if (!description.trim() || description.trim().length < 10) {
      next.description = "Provide a detailed description (at least 10 characters)."
    }
    if (!reason.trim()) {
      next.reason = "Business reason is required."
    }
    if (!expectedWorkflow.trim()) {
      next.expectedWorkflow = "Describe the expected workflow."
    }
    setFormErrors(next)
    return Object.keys(next).length === 0
  }

  const handleCreateSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!validateForm()) {
      toastError(
        "Validation failed",
        "Complete all required request fields before submitting."
      )
      return
    }

    try {
      const created = submitFeatureRequest({
        companyId: activeCompany.id,
        title,
        requestType,
        description,
        reason,
        expectedWorkflow,
      })
      setIsSubmitOpen(false)
      setTitle("")
      setDescription("")
      setReason("")
      setExpectedWorkflow("")
      setFormErrors({})
      success(
        "Feature Request Submitted",
        `Request "${created.title}" queued for Super Admin review.`
      )
    } catch (err) {
      toastError(
        "Submission failed",
        err instanceof Error ? err.message : "Unable to submit request."
      )
    }
  }

  const openDetails = (record: FeatureRequestRecord) => {
    setSelectedRequest(record)
    setReviewStatusInput(record.status)
    setReviewNotesInput(record.reviewNotes ?? "")
  }

  const handleReviewUpdate = () => {
    if (!selectedRequest) return
    try {
      updateFeatureRequestStatus(
        selectedRequest.id,
        reviewStatusInput,
        reviewNotesInput
      )
      setSelectedRequest((prev) =>
        prev
          ? {
              ...prev,
              status: reviewStatusInput,
              reviewNotes: reviewNotesInput,
            }
          : null
      )
      success(
        "Request Status Updated",
        `"${selectedRequest.title}" marked as ${reviewStatusInput}.`
      )
    } catch (err) {
      toastError(
        "Review Denied",
        err instanceof Error ? err.message : "Unable to update status."
      )
    }
  }

  const columns: DataTableColumn<FeatureRequestRecord>[] = [
    {
      id: "title",
      header: "Request",
      accessorKey: "title",
      sortable: true,
      cell: (row) => (
        <div className="space-y-0.5">
          <div className="font-semibold text-foreground">{row.title}</div>
          <div className="text-[11px] text-muted-foreground line-clamp-1 max-w-md">
            {row.description}
          </div>
        </div>
      ),
    },
    {
      id: "requestType",
      header: "Type",
      accessorKey: "requestType",
      sortable: true,
      cell: (row) => (
        <Badge variant="outline" className="text-[11px]">
          {row.requestType}
        </Badge>
      ),
    },
    {
      id: "requestedByName",
      header: "Requested By",
      accessorKey: "requestedByName",
      sortable: true,
      headerClassName: "hidden md:table-cell",
      className: "hidden md:table-cell text-muted-foreground",
    },
    {
      id: "status",
      header: "Status",
      accessorKey: "status",
      sortable: true,
      cell: (row) => (
        <Badge variant={getStatusBadgeVariant(row.status)}>
          {row.status}
        </Badge>
      ),
    },
  ]

  const actions: DataTableAction<FeatureRequestRecord>[] = [
    {
      label: "View Request Details",
      icon: Eye,
      onClick: openDetails,
    },
  ]

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title="Modules & Feature Requests"
        description={`View modules authorized for ${activeCompany.name} (${activeCompany.code}) and submit requests for new modules, features, or modifications.`}
        breadcrumbs={[
          { label: "Administration", href: "/settings" },
          { label: "Feature Requests" },
        ]}
        badge={
          <Badge variant="outline" className="border-primary/40 text-primary">
            Company Admin Portal
          </Badge>
        }
        actions={
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              setFormErrors({})
              setIsSubmitOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            <span>New Request</span>
          </Button>
        }
      />

      {/* Authorized Modules for Active Company (Read-Only) */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Authorized Modules for {activeCompany.name}
              </CardTitle>
              <CardDescription>
                {enabledModulesForCompany.length} of {modules.length} catalog modules are currently enabled by Super Admin.
              </CardDescription>
            </div>
            <Badge variant="secondary" className="gap-1 w-fit text-[11px]">
              <Lock className="h-3 w-3" />
              Read-Only Authorization
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {modules.map((mod) => {
              const enabled = isModuleEnabled(activeCompany.id, mod.moduleKey)
              return (
                <StatusBadge
                  key={mod.id}
                  status={enabled ? "active" : "inactive"}
                  label={mod.name}
                />
              )
            })}
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Company Admins cannot self-enable disabled modules. Submit a{" "}
            <strong className="text-foreground">New Module</strong> request below to ask Platform Super Admin for activation.
          </p>
        </CardContent>
      </Card>

      {/* Request History & Status Tracking */}
      <DataTable
        data={filteredRequests}
        columns={columns}
        getRowId={(r) => r.id}
        searchable
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search requests..."
        toolbarFilters={
          <FilterDropdown
            label="Status"
            multiple
            options={FEATURE_REQUEST_STATUSES.map((st) => ({
              label: st,
              value: st,
              count: companyRequests.filter((r) => r.status === st).length,
            }))}
            selectedValues={statusFilter}
            onSelectionChange={setStatusFilter}
          />
        }
        actions={actions}
        onRowClick={openDetails}
        paginated
        pageSize={5}
        pageSizeOptions={[5, 10]}
        emptyTitle="No feature requests yet"
        emptyDescription={`No module or feature requests have been submitted for ${activeCompany.name}.`}
        emptyActionLabel="Submit First Request"
        onEmptyAction={() => setIsSubmitOpen(true)}
      />

      {/* Submit Feature Request Dialog */}
      <FormDialog
        open={isSubmitOpen}
        onOpenChange={setIsSubmitOpen}
        title="Submit Module / Feature Request"
        description={`Request scoped to ${activeCompany.name} (${activeCompany.code}).`}
        submitLabel="Submit Request"
        onSubmit={handleCreateSubmit}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextInput
            label="Request Title"
            required
            placeholder="e.g., Automated Multi-Currency Invoice Approval"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value)
              if (formErrors.title) setFormErrors((p) => ({ ...p, title: undefined }))
            }}
            error={formErrors.title}
          />

          <SelectInput
            label="Request Type"
            required
            value={requestType}
            onChange={(e) =>
              setRequestType(e.target.value as FeatureRequestType)
            }
            options={FEATURE_REQUEST_TYPES.map((t) => ({ label: t, value: t }))}
          />
        </div>

        <TextareaInput
          label="Detailed Description"
          required
          placeholder="Describe the module, feature, or modification needed..."
          value={description}
          onChange={(e) => {
            setDescription(e.target.value)
            if (formErrors.description) {
              setFormErrors((p) => ({ ...p, description: undefined }))
            }
          }}
          error={formErrors.description}
        />

        <TextareaInput
          label="Business Reason & Impact"
          required
          placeholder="Explain why your company requires this capability..."
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            if (formErrors.reason) setFormErrors((p) => ({ ...p, reason: undefined }))
          }}
          error={formErrors.reason}
        />

        <TextareaInput
          label="Expected Workflow"
          required
          placeholder="Step-by-step description of how users will interact with it..."
          value={expectedWorkflow}
          onChange={(e) => {
            setExpectedWorkflow(e.target.value)
            if (formErrors.expectedWorkflow) {
              setFormErrors((p) => ({ ...p, expectedWorkflow: undefined }))
            }
          }}
          error={formErrors.expectedWorkflow}
        />
      </FormDialog>

      {/* Request Details & Super Admin Review Dialog */}
      <DetailsDialog
        open={Boolean(selectedRequest)}
        onOpenChange={(open) => {
          if (!open) setSelectedRequest(null)
        }}
        title={selectedRequest?.title ?? ""}
        subtitle={
          selectedRequest
            ? `${selectedRequest.requestType} • Requested by ${selectedRequest.requestedByName}`
            : undefined
        }
        avatar={
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <FilePlus2 className="h-5 w-5" />
          </div>
        }
        badge={
          selectedRequest && (
            <Badge variant={getStatusBadgeVariant(selectedRequest.status)}>
              {selectedRequest.status}
            </Badge>
          )
        }
        fields={
          selectedRequest
            ? [
                { label: "Request Type", value: selectedRequest.requestType },
                { label: "Company Scope", value: `${activeCompany.name} (${activeCompany.code})` },
                {
                  label: "Description",
                  value: selectedRequest.description,
                  fullWidth: true,
                },
                {
                  label: "Business Reason",
                  value: selectedRequest.reason,
                  fullWidth: true,
                },
                {
                  label: "Expected Workflow",
                  value: selectedRequest.expectedWorkflow,
                  fullWidth: true,
                },
                {
                  label: "Review Notes",
                  value:
                    selectedRequest.reviewNotes ??
                    "Awaiting Super Admin evaluation.",
                  fullWidth: true,
                },
              ]
            : []
        }
      >
        {isSuperAdmin && selectedRequest && (
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <ShieldCheck className="h-4 w-4" />
              Super Admin Review Controls
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SelectInput
                label="Update Status"
                value={reviewStatusInput}
                onChange={(e) =>
                  setReviewStatusInput(e.target.value as FeatureRequestStatus)
                }
                options={FEATURE_REQUEST_STATUSES.map((st) => ({
                  label: st,
                  value: st,
                }))}
              />
              <TextInput
                label="Review Notes"
                placeholder="Add reviewer notes..."
                value={reviewNotesInput}
                onChange={(e) => setReviewNotesInput(e.target.value)}
              />
            </div>
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={handleReviewUpdate}
            >
              <Send className="h-3.5 w-3.5" />
              Update Request Status
            </Button>
          </div>
        )}
      </DetailsDialog>
    </div>
  )
}
