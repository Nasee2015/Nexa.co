import * as React from "react"
import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom"
import {
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Edit,
  Plus,
  ShieldAlert,
  Trash2,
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
import { EmptyState, PageHeading, StatusBadge } from "@/components/common"
import {
  DatePickerInput,
  NumberInput,
  SelectInput,
  TextInput,
} from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { useToast } from "@/hooks/use-toast"
import { getAllowedNextProjectStatuses } from "@/services/delivery"
import { cn } from "@/lib/utils"
import type { ProjectServiceStatus, ProjectStatus } from "@/types/delivery"
import { ProjectFormDialog } from "./ProjectFormDialog"

type ProjectDetailTab = "overview" | "services" | "timeline"

const PROJECT_SERVICE_STATUSES: ProjectServiceStatus[] = [
  "Planned",
  "Active",
  "Paused",
  "Completed",
  "Cancelled",
]

function mapProjectStatusTone(status: ProjectStatus) {
  switch (status) {
    case "Active":
      return "active"
    case "Completed":
      return "approved"
    case "Planned":
      return "onboarding"
    case "On Hold":
      return "pending"
    case "Cancelled":
      return "rejected"
    default:
      return "draft"
  }
}

export const ProjectDetailsPage: React.FC = () => {
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff } = useCrm()
  const {
    clients,
    projects,
    services,
    projectServices,
    projectHistory,
    transitionProjectStatus,
    assignProjectManager,
    addProjectService,
    updateProjectService,
    removeProjectService,
  } = useDelivery()
  const { success, error: toastError } = useToast()

  const [activeTab, setActiveTab] = React.useState<ProjectDetailTab>("overview")
  const [isEditOpen, setIsEditOpen] = React.useState(false)

  // Add Project Service inline state
  const companyActiveServices = React.useMemo(
    () =>
      services.filter((s) => s.companyId === activeCompany.id && s.isActive),
    [services, activeCompany.id]
  )
  const [selectedServiceIdState, setSelectedServiceIdState] = React.useState("")
  const selectedServiceId = companyActiveServices.some(
    (s) => s.id === selectedServiceIdState
  )
    ? selectedServiceIdState
    : (companyActiveServices[0]?.id ?? "")
  const selectedServiceObj = companyActiveServices.find(
    (s) => s.id === selectedServiceId
  )
  const [customPriceInput, setCustomPriceInput] = React.useState("")
  const [serviceStartDate, setServiceStartDate] = React.useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [serviceEndDate, setServiceEndDate] = React.useState("")
  const [serviceNotes, setServiceNotes] = React.useState("")

  // Company isolation check
  const project = projects.find(
    (p) => p.id === projectId && p.companyId === activeCompany.id
  )

  if (!project) {
    return (
      <div className="space-y-6 pb-12">
        <PageHeading
          title="Project Details"
          breadcrumbs={[
            { label: "Projects", href: "/projects" },
            { label: "Unavailable" },
          ]}
        />
        <Card>
          <CardContent className="py-12">
            <EmptyState
              icon={ShieldAlert}
              title="Project unavailable in active company"
              description={`This project either does not exist or belongs to a company other than ${activeCompany.name}.`}
              actionLabel="Return to Projects"
              onAction={() => navigate("/projects")}
            />
          </CardContent>
        </Card>
      </div>
    )
  }

  const client = clients.find(
    (c) => c.id === project.clientId && c.companyId === activeCompany.id
  )
  const companyStaff = staff.filter(
    (m) => m.companyId === activeCompany.id && m.isActiveMember
  )
  const currentManager = companyStaff.find((m) => m.id === project.managerId)
  const attachedServices = projectServices.filter(
    (ps) => ps.companyId === activeCompany.id && ps.projectId === project.id
  )
  const historyEvents = projectHistory.filter(
    (h) => h.companyId === activeCompany.id && h.projectId === project.id
  )
  const allowedNextStatuses = getAllowedNextProjectStatuses(project.status)
  const agreedServicesTotal = attachedServices.reduce(
    (sum, ps) => sum + ps.agreedPrice,
    0
  )

  const handleTransition = (nextStatus: ProjectStatus) => {
    try {
      transitionProjectStatus(activeCompany.id, project.id, nextStatus)
      success(
        "Project Status Updated",
        `${project.projectCode} transitioned to ${nextStatus}.`
      )
    } catch (err) {
      toastError(
        "Transition Blocked",
        err instanceof Error ? err.message : "Invalid status transition."
      )
    }
  }

  const handleManagerChange = (nextMgrId: string) => {
    try {
      assignProjectManager(
        activeCompany.id,
        project.id,
        nextMgrId || null,
        nextMgrId ? "Reassigned from Project Details" : "Manager unassigned"
      )
      success("Project Manager Updated", "Manager assignment saved to history.")
    } catch (err) {
      toastError(
        "Assignment Failed",
        err instanceof Error ? err.message : "Unable to assign manager."
      )
    }
  }

  const handleAddService = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedServiceObj) return
    const agreed =
      customPriceInput.trim() !== ""
        ? Number.parseFloat(customPriceInput)
        : selectedServiceObj.defaultPrice
    if (Number.isNaN(agreed) || agreed < 0) {
      toastError("Invalid Price", "Agreed price must be non-negative.")
      return
    }
    if (serviceStartDate && serviceEndDate && serviceEndDate < serviceStartDate) {
      toastError("Invalid Dates", "End date cannot precede start date.")
      return
    }

    try {
      addProjectService({
        companyId: activeCompany.id,
        projectId: project.id,
        serviceId: selectedServiceObj.id,
        agreedPrice: agreed,
        startDate: serviceStartDate || project.startDate,
        endDate: serviceEndDate || project.endDate,
        status: "Planned",
        notes: serviceNotes,
      })
      setCustomPriceInput("")
      setServiceNotes("")
      success(
        "Service Attached",
        `${selectedServiceObj.serviceName} added with agreed price $${agreed.toLocaleString()}.`
      )
    } catch (err) {
      toastError(
        "Unable to Add Service",
        err instanceof Error ? err.message : "Failed to attach service."
      )
    }
  }

  const workflowStages = [
    { label: "Client Created", reached: Boolean(client) },
    { label: "Project Created", reached: true },
    { label: "Services Added", reached: attachedServices.length > 0 },
    { label: "Manager Assigned", reached: Boolean(project.managerId) },
    {
      label: "Project Active",
      reached: project.status === "Active" || project.status === "Completed",
    },
    { label: "Project Completed", reached: project.status === "Completed" },
  ]

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title={`${project.projectCode} — ${project.projectName}`}
        description={
          client
            ? `Client: ${client.clientName} • Priority: ${project.priority}`
            : "Project workspace"
        }
        breadcrumbs={[
          { label: "Projects", href: "/projects" },
          { label: project.projectCode },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status={mapProjectStatusTone(project.status)}
              label={project.status}
            />
            {allowedNextStatuses.map((nextSt) => (
              <Button
                key={nextSt}
                type="button"
                size="sm"
                variant={nextSt === "Cancelled" ? "outline" : "default"}
                onClick={() => handleTransition(nextSt)}
              >
                Move to {nextSt}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsEditOpen(true)}
            >
              <Edit className="mr-1.5 h-4 w-4" />
              Edit
            </Button>
          </div>
        }
      />

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Project Detail Views"
        className="flex items-center gap-1.5 overflow-x-auto border-b border-border pb-2"
      >
        {[
          { id: "overview" as const, label: "Project Overview" },
          {
            id: "services" as const,
            label: `Project Services (${attachedServices.length})`,
          },
          {
            id: "timeline" as const,
            label: `Project Timeline (${historyEvents.length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
              activeTab === tab.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Workflow Stepper */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Delivery Workflow State</CardTitle>
              <CardDescription>
                Controlled status progression and delivery checkpoints
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {workflowStages.map((step, idx) => (
                  <React.Fragment key={step.label}>
                    <div
                      className={cn(
                        "flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium",
                        step.reached
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : "border-border bg-muted/30 text-muted-foreground"
                      )}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{step.label}</span>
                    </div>
                    {idx < workflowStages.length - 1 && (
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Project Overview</CardTitle>
                <CardDescription>
                  Scope, schedule, budget, and client account link
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-md border border-border p-3">
                    <p className="text-muted-foreground mb-1 flex items-center gap-1.5">
                      <DollarSign className="h-3.5 w-3.5" />
                      Allocated Budget
                    </p>
                    <p className="text-lg font-bold text-foreground">
                      ${project.budget.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-md border border-border p-3">
                    <p className="text-muted-foreground mb-1 flex items-center gap-1.5">
                      <Briefcase className="h-3.5 w-3.5" />
                      Agreed Services Value
                    </p>
                    <p className="text-lg font-bold text-foreground">
                      ${agreedServicesTotal.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-md border border-border p-3">
                    <p className="text-muted-foreground mb-1 flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      Schedule Window
                    </p>
                    <p className="font-semibold text-foreground">
                      {project.startDate || "TBD"} →{" "}
                      {project.endDate || "Ongoing"}
                    </p>
                  </div>
                  <div className="rounded-md border border-border p-3">
                    <p className="text-muted-foreground mb-1">Client Account</p>
                    {client ? (
                      <Link
                        to={`/clients/${client.id}`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {client.clientName}
                      </Link>
                    ) : (
                      <span>Unknown</span>
                    )}
                  </div>
                </div>

                <div className="rounded-md border border-border p-3">
                  <p className="font-semibold text-foreground mb-1">
                    Project Scope
                  </p>
                  <p className="text-muted-foreground">
                    {project.description || "No project scope notes."}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Project Manager Assignment Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <UserCheck className="h-4 w-4 text-primary" />
                  <span>Project Manager Assignment</span>
                </CardTitle>
                <CardDescription>
                  Must hold active membership in {activeCompany.name}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-md bg-muted/40 p-3 text-xs">
                  <p className="text-muted-foreground">Current Manager</p>
                  <p className="font-semibold text-foreground text-sm mt-0.5">
                    {currentManager ? currentManager.name : "Unassigned"}
                  </p>
                  {currentManager && (
                    <p className="text-muted-foreground">
                      {currentManager.role}
                    </p>
                  )}
                </div>

                <SelectInput
                  label="Assign / Reassign Manager"
                  value={project.managerId ?? ""}
                  onChange={(e) => handleManagerChange(e.target.value)}
                  placeholder="Unassigned"
                  options={companyStaff.map((m) => ({
                    label: `${m.name} (${m.role})`,
                    value: m.id,
                  }))}
                />
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {activeTab === "services" && (
        <div className="space-y-6">
          {/* Add Service to Project */}
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">
                Attach Service from Company Library
              </CardTitle>
              <CardDescription>
                Agreed price defaults to the current catalog rate and stays
                preserved even if the catalog price changes later.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleAddService}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end"
              >
                <div className="lg:col-span-2">
                  <SelectInput
                    label="Service"
                    value={selectedServiceId}
                    onChange={(e) => {
                      setSelectedServiceIdState(e.target.value)
                      setCustomPriceInput("")
                    }}
                    options={companyActiveServices.map((s) => ({
                      label: `${s.serviceName} ($${s.defaultPrice} • ${s.pricingType})`,
                      value: s.id,
                    }))}
                  />
                </div>
                <NumberInput
                  label="Agreed Price (USD)"
                  min="0"
                  step="0.01"
                  placeholder={
                    selectedServiceObj
                      ? String(selectedServiceObj.defaultPrice)
                      : "0"
                  }
                  value={customPriceInput}
                  onChange={(e) => setCustomPriceInput(e.target.value)}
                />
                <DatePickerInput
                  label="Start Date"
                  value={serviceStartDate}
                  onChange={(e) => setServiceStartDate(e.target.value)}
                />
                <DatePickerInput
                  label="End Date"
                  value={serviceEndDate}
                  onChange={(e) => setServiceEndDate(e.target.value)}
                />
                <TextInput
                  label="Deliverable Note"
                  placeholder="Optional scope..."
                  value={serviceNotes}
                  onChange={(e) => setServiceNotes(e.target.value)}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!selectedServiceObj}
                  className="gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Service</span>
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Attached Project Services */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Project Services Scope ({attachedServices.length})
              </CardTitle>
              <CardDescription>
                Total agreed commitment: ${agreedServicesTotal.toLocaleString()}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {attachedServices.length === 0 ? (
                <EmptyState
                  icon={Briefcase}
                  title="No services attached yet"
                  description="Use the form above to add services from your company service library."
                />
              ) : (
                attachedServices.map((ps) => {
                  const catalogSrv = services.find((s) => s.id === ps.serviceId)
                  const priceDiffers =
                    catalogSrv && catalogSrv.defaultPrice !== ps.agreedPrice

                  return (
                    <div
                      key={ps.id}
                      className="flex flex-col justify-between gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">
                            {catalogSrv?.serviceName ?? "Service"}
                          </span>
                          <Badge variant="outline" className="text-[10px]">
                            {ps.pricingTypeSnapshot}
                          </Badge>
                          {priceDiffers && (
                            <Badge variant="info" className="text-[10px]">
                              Catalog now ${catalogSrv.defaultPrice} • Snapshot
                              preserved
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {ps.startDate || "Open"} → {ps.endDate || "Ongoing"}
                          {ps.notes ? ` • ${ps.notes}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="w-28">
                          <NumberInput
                            aria-label="Agreed price"
                            min="0"
                            step="10"
                            value={String(ps.agreedPrice)}
                            onChange={(e) => {
                              const nextVal = Number.parseFloat(e.target.value)
                              if (!Number.isNaN(nextVal)) {
                                updateProjectService(activeCompany.id, ps.id, {
                                  agreedPrice: nextVal,
                                })
                              }
                            }}
                          />
                        </div>
                        <div className="w-32">
                          <SelectInput
                            aria-label="Service status"
                            value={ps.status}
                            onChange={(e) =>
                              updateProjectService(activeCompany.id, ps.id, {
                                status: e.target.value as ProjectServiceStatus,
                              })
                            }
                            options={PROJECT_SERVICE_STATUSES.map((st) => ({
                              label: st,
                              value: st,
                            }))}
                          />
                        </div>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          aria-label="Remove service"
                          onClick={() => {
                            removeProjectService(activeCompany.id, ps.id)
                            success(
                              "Service Removed",
                              `${catalogSrv?.serviceName ?? "Service"} detached from project.`
                            )
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      </div>
                    </div>
                  )
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === "timeline" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Project Timeline & History
            </CardTitle>
            <CardDescription>
              Chronological audit log of project creation, services added,
              manager assignments, and controlled status transitions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border border-border bg-muted/20 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-primary" />
                <span>
                  Schedule Window:{" "}
                  <strong>{project.startDate || "Not set"}</strong> to{" "}
                  <strong>{project.endDate || "Open"}</strong>
                </span>
              </div>
              <Badge variant="secondary">{project.status}</Badge>
            </div>

            {historyEvents.length === 0 ? (
              <EmptyState
                icon={Clock}
                title="No history recorded yet"
                description="Status updates, service additions, and manager changes appear here automatically."
              />
            ) : (
              <div className="space-y-3 border-l-2 border-border pl-4 ml-2">
                {historyEvents.map((ev) => (
                  <div key={ev.id} className="relative space-y-1 text-xs">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-primary" />
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="text-[10px]">
                        {ev.eventType.replace("_", " ")}
                      </Badge>
                      <span className="font-semibold text-foreground">
                        {ev.changedBy}
                      </span>
                      <span className="text-muted-foreground">
                        {new Date(ev.changedAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-muted-foreground">{ev.notes}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <ProjectFormDialog
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        companyCode={activeCompany.code}
        editingProject={project}
      />
    </div>
  )
}
