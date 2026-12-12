import * as React from "react"
import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom"
import {
  Briefcase,
  Building2,
  Calendar,
  Edit,
  FolderKanban,
  Mail,
  MapPin,
  Phone,
  Plus,
  ShieldAlert,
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
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useCrm } from "@/hooks/use-crm"
import { useDelivery } from "@/hooks/use-delivery"
import { cn } from "@/lib/utils"
import type { ClientStatus } from "@/types/delivery"
import { ClientFormDialog } from "./ClientFormDialog"
import { ProjectFormDialog } from "../projects/ProjectFormDialog"

type ClientTab = "overview" | "projects" | "services"

function mapClientStatusTone(status: ClientStatus) {
  switch (status) {
    case "Active":
      return "active"
    case "Onboarding":
      return "onboarding"
    case "On Hold":
      return "pending"
    case "Inactive":
      return "inactive"
    default:
      return "draft"
  }
}

export const ClientDetailsPage: React.FC = () => {
  const { clientId } = useParams<{ clientId: string }>()
  const navigate = useNavigate()
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { staff, contacts } = useCrm()
  const { clients, projects, projectServices, services } = useDelivery()

  const [activeTab, setActiveTab] = React.useState<ClientTab>("overview")
  const [isEditOpen, setIsEditOpen] = React.useState(false)
  const [isCreateProjectOpen, setIsCreateProjectOpen] = React.useState(false)

  // Company isolation check: client must belong to activeCompany
  const client = clients.find(
    (c) => c.id === clientId && c.companyId === activeCompany.id
  )

  if (!client) {
    return (
      <div className="space-y-6 pb-12">
        <PageHeading
          title="Client Details"
          breadcrumbs={[
            { label: "Clients", href: "/clients" },
            { label: "Not Found" },
          ]}
        />
        <Card>
          <CardContent className="py-12">
            <EmptyState
              icon={ShieldAlert}
              title="Client unavailable in active company"
              description={`This client record either does not exist or belongs to another company than ${activeCompany.name}.`}
              actionLabel="Return to Clients"
              onAction={() => navigate("/clients")}
            />
          </CardContent>
        </Card>
      </div>
    )
  }

  const accountManager = staff.find((m) => m.id === client.assignedManagerId)
  const linkedContact = contacts.find((c) => c.id === client.contactId)
  const clientProjects = projects.filter(
    (p) => p.companyId === activeCompany.id && p.clientId === client.id
  )
  const clientProjectIds = new Set(clientProjects.map((p) => p.id))
  const clientServices = projectServices.filter(
    (ps) =>
      ps.companyId === activeCompany.id && clientProjectIds.has(ps.projectId)
  )
  const totalContractedBudget = clientProjects.reduce(
    (sum, p) => sum + p.budget,
    0
  )

  return (
    <div className="space-y-6 pb-12">
      <PageHeading
        title={client.clientName}
        description={`${client.businessCategory || "Client Account"} • Joined ${client.joiningDate}`}
        breadcrumbs={[
          { label: "Clients", href: "/clients" },
          { label: client.clientName },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsEditOpen(true)}
            >
              <Edit className="mr-1.5 h-4 w-4" />
              Edit Client
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsCreateProjectOpen(true)}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Create Project
            </Button>
          </div>
        }
      />

      {/* Sub-Tabs */}
      <div
        role="tablist"
        aria-label="Client Detail Sections"
        className="flex items-center gap-1.5 border-b border-border pb-2"
      >
        {[
          { id: "overview" as const, label: "Overview" },
          {
            id: "projects" as const,
            label: `Client Projects (${clientProjects.length})`,
          },
          {
            id: "services" as const,
            label: `Client Services (${clientServices.length})`,
          },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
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
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base">Account Profile</CardTitle>
                  <CardDescription>
                    Company-isolated client profile & contact links
                  </CardDescription>
                </div>
                <StatusBadge
                  status={mapClientStatusTone(client.status)}
                  label={client.status}
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                <div className="flex items-start gap-2.5 rounded-md border border-border p-3">
                  <UserCheck className="h-4 w-4 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-muted-foreground">Primary Contact</p>
                    <p className="font-semibold text-foreground">
                      {client.contactPerson || "Not specified"}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-md border border-border p-3">
                  <Building2 className="h-4 w-4 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-muted-foreground">Account Manager</p>
                    <p className="font-semibold text-foreground">
                      {accountManager ? accountManager.name : "Unassigned"}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-md border border-border p-3">
                  <Mail className="h-4 w-4 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-muted-foreground">Email</p>
                    <p className="font-semibold text-foreground">
                      {client.email || "—"}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-md border border-border p-3">
                  <Phone className="h-4 w-4 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-muted-foreground">Phone</p>
                    <p className="font-semibold text-foreground">
                      {client.phone || "—"}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-md border border-border p-3 sm:col-span-2">
                  <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-muted-foreground">Address</p>
                    <p className="font-semibold text-foreground">
                      {client.address || "No billing address recorded"}
                    </p>
                  </div>
                </div>
              </div>

              {linkedContact && (
                <div className="rounded-md bg-muted/40 p-3 text-xs">
                  <span className="font-semibold">Shared CRM Contact:</span>{" "}
                  {linkedContact.contactName} ({linkedContact.contactType})
                </div>
              )}

              {client.convertedFromLeadId && (
                <div className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  CRM Conversion Preserved: Originated from lead ID{" "}
                  <span className="font-mono font-semibold">
                    {client.convertedFromLeadId}
                  </span>
                  . Duplicate client creation from this lead is blocked.
                </div>
              )}

              <div className="rounded-md border border-border p-3 text-xs">
                <p className="font-semibold text-foreground mb-1">Notes</p>
                <p className="text-muted-foreground">
                  {client.notes || "No account notes."}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Engagement Summary</CardTitle>
              <CardDescription>Multi-project commercial view</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between rounded-md border border-border p-3">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <FolderKanban className="h-4 w-4 text-primary" />
                  Projects Count
                </span>
                <span className="text-base font-bold">
                  {clientProjects.length}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-border p-3">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Briefcase className="h-4 w-4 text-violet-500" />
                  Subscribed Services
                </span>
                <span className="text-base font-bold">
                  {clientServices.length}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-border p-3">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-emerald-500" />
                  Total Project Budgets
                </span>
                <span className="text-base font-bold">
                  ${totalContractedBudget.toLocaleString()}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === "projects" && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Client Projects</CardTitle>
              <CardDescription>
                Multiple projects scoped exclusively under {client.clientName}
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsCreateProjectOpen(true)}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              New Project
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {clientProjects.length === 0 ? (
              <EmptyState
                icon={FolderKanban}
                title="No projects yet"
                description="Create the first delivery project for this client."
                actionLabel="Create Project"
                onAction={() => setIsCreateProjectOpen(true)}
              />
            ) : (
              clientProjects.map((proj) => {
                const pm = staff.find((m) => m.id === proj.managerId)
                const srvCount = projectServices.filter(
                  (ps) => ps.projectId === proj.id
                ).length
                return (
                  <div
                    key={proj.id}
                    className="flex flex-col justify-between gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {proj.projectCode}
                        </Badge>
                        <Link
                          to={`/projects/${proj.id}`}
                          className="text-sm font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {proj.projectName}
                        </Link>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        PM: {pm?.name ?? "Unassigned"} • {proj.startDate} to{" "}
                        {proj.endDate || "Open"} • {srvCount} services • Budget
                        ${proj.budget.toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{proj.status}</Badge>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/projects/${proj.id}`)}
                      >
                        Manage
                      </Button>
                    </div>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === "services" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Subscribed Client Services
            </CardTitle>
            <CardDescription>
              Agreed prices snapshotted across {client.clientName}&apos;s
              projects
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {clientServices.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No project services attached"
                description="Add services from the company catalog inside any of this client's projects."
              />
            ) : (
              clientServices.map((ps) => {
                const srv = services.find((s) => s.id === ps.serviceId)
                const proj = clientProjects.find((p) => p.id === ps.projectId)
                return (
                  <div
                    key={ps.id}
                    className="flex flex-col justify-between gap-2 rounded-lg border border-border p-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div>
                      <p className="font-semibold text-foreground">
                        {srv?.serviceName ?? "Service"}
                      </p>
                      <p className="text-muted-foreground">
                        Project:{" "}
                        <Link
                          to={`/projects/${ps.projectId}`}
                          className="text-primary hover:underline"
                        >
                          {proj?.projectName ?? ps.projectId}
                        </Link>{" "}
                        • {ps.startDate} to {ps.endDate || "Ongoing"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{ps.pricingTypeSnapshot}</Badge>
                      <span className="font-semibold text-foreground">
                        ${ps.agreedPrice.toLocaleString()}
                      </span>
                      <Badge variant="secondary">{ps.status}</Badge>
                    </div>
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>
      )}

      <ClientFormDialog
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        editingClient={client}
      />

      <ProjectFormDialog
        open={isCreateProjectOpen}
        onOpenChange={setIsCreateProjectOpen}
        companyId={activeCompany.id}
        companyName={activeCompany.name}
        companyCode={activeCompany.code}
        presetClientId={client.id}
      />
    </div>
  )
}
