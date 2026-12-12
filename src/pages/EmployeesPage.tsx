import * as React from "react"
import { useOutletContext } from "react-router-dom"
import {
  Building2,
  Download,
  Edit,
  Eye,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DataTable, type DataTableAction, type DataTableColumn } from "@/components/data-table"
import {
  FilterDropdown,
  PageHeading,
  StatusBadge,
  type FilterOption,
} from "@/components/common"
import {
  DeleteConfirmDialog,
  DetailsDialog,
  FormDialog,
} from "@/components/dialogs"
import {
  CheckboxInput,
  DatePickerInput,
  EmailInput,
  FileUpload,
  NumberInput,
  PhoneInput,
  RadioGroupInput,
  SelectInput,
  TextareaInput,
  TextInput,
  type UploadedFilePreview,
} from "@/components/forms"
import {
  demoEmployees,
  EMPLOYEE_DEPARTMENTS,
  EMPLOYEE_STATUSES,
  EMPLOYMENT_TYPES,
} from "@/config/employees"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useToast } from "@/hooks/use-toast"
import type { EmployeeRecord, EmployeeStatus, EmploymentType } from "@/types"

interface EmployeeFormValues {
  fullName: string
  email: string
  phone: string
  department: string
  jobTitle: string
  location: string
  status: EmployeeStatus
  employmentType: EmploymentType
  joinDate: string
  annualSalary: string
  remoteEligible: boolean
  notes: string
  documents: UploadedFilePreview[]
}

type EmployeeFormErrors = Partial<Record<keyof EmployeeFormValues, string>>

const EMPTY_FORM: EmployeeFormValues = {
  fullName: "",
  email: "",
  phone: "",
  department: "",
  jobTitle: "",
  location: "",
  status: "Active",
  employmentType: "Full-Time",
  joinDate: "2026-12-03",
  annualSalary: "",
  remoteEligible: true,
  notes: "",
  documents: [],
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
}

function mapStatusToTone(status: EmployeeStatus): string {
  switch (status) {
    case "Active":
      return "active"
    case "On Leave":
      return "on_leave"
    case "Onboarding":
      return "onboarding"
    case "Inactive":
      return "inactive"
  }
}

export const EmployeesPage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { success, info, warning, error: toastError } = useToast()

  // Search & Filter states
  const [searchQuery, setSearchQuery] = React.useState("")
  const [selectedDepartments, setSelectedDepartments] = React.useState<string[]>([])
  const [selectedStatuses, setSelectedStatuses] = React.useState<string[]>([])
  const [selectedIds, setSelectedIds] = React.useState<string[]>([])

  // Simulated loading state for UI demonstration
  const [isSimulatedLoading, setIsSimulatedLoading] = React.useState(false)

  // Dialog states
  const [viewEmployee, setViewEmployee] = React.useState<EmployeeRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<EmployeeRecord | null>(null)

  const [isFormOpen, setIsFormOpen] = React.useState(false)
  const [editingEmployee, setEditingEmployee] = React.useState<EmployeeRecord | null>(
    null
  )
  const [formValues, setFormValues] = React.useState<EmployeeFormValues>(EMPTY_FORM)
  const [formErrors, setFormErrors] = React.useState<EmployeeFormErrors>({})

  // Filter options with live counts
  const departmentOptions: FilterOption[] = React.useMemo(
    () =>
      EMPLOYEE_DEPARTMENTS.map((dept) => ({
        label: dept,
        value: dept,
        count: demoEmployees.filter((e) => e.department === dept).length,
      })),
    []
  )

  const statusOptions: FilterOption[] = React.useMemo(
    () =>
      EMPLOYEE_STATUSES.map((st) => ({
        label: st,
        value: st,
        count: demoEmployees.filter((e) => e.status === st).length,
      })),
    []
  )

  // Filtered employees (by name, department, status)
  const filteredEmployees = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return demoEmployees.filter((emp) => {
      const matchesName =
        !q || emp.fullName.toLowerCase().includes(q)
      const matchesDept =
        selectedDepartments.length === 0 ||
        selectedDepartments.includes(emp.department)
      const matchesStatus =
        selectedStatuses.length === 0 || selectedStatuses.includes(emp.status)
      return matchesName && matchesDept && matchesStatus
    })
  }, [searchQuery, selectedDepartments, selectedStatuses])

  // KPI summary calculations
  const activeCount = demoEmployees.filter((e) => e.status === "Active").length
  const leaveOrOnboardingCount = demoEmployees.filter(
    (e) => e.status === "On Leave" || e.status === "Onboarding"
  ).length

  const resetFilters = () => {
    setSearchQuery("")
    setSelectedDepartments([])
    setSelectedStatuses([])
    info("Filters reset", "Showing all demo employees.")
  }

  const triggerLoadingPreview = () => {
    setIsSimulatedLoading(true)
    setTimeout(() => {
      setIsSimulatedLoading(false)
      info("Directory synced", "Demo employee records refreshed.")
    }, 800)
  }

  // Open Add Dialog
  const openAddDialog = () => {
    setEditingEmployee(null)
    setFormValues(EMPTY_FORM)
    setFormErrors({})
    setIsFormOpen(true)
  }

  // Open Edit Dialog
  const openEditDialog = (employee: EmployeeRecord) => {
    setEditingEmployee(employee)
    setFormValues({
      fullName: employee.fullName,
      email: employee.email,
      phone: employee.phone,
      department: employee.department,
      jobTitle: employee.jobTitle,
      location: employee.location,
      status: employee.status,
      employmentType: employee.employmentType,
      joinDate: employee.joinDate,
      annualSalary: String(employee.annualSalary),
      remoteEligible: employee.remoteEligible,
      notes: employee.notes ?? "",
      documents: [],
    })
    setFormErrors({})
    setIsFormOpen(true)
  }

  // Validate form inputs
  const validateForm = (values: EmployeeFormValues): EmployeeFormErrors => {
    const errors: EmployeeFormErrors = {}
    if (!values.fullName.trim() || values.fullName.trim().length < 2) {
      errors.fullName = "Full name is required (at least 2 characters)."
    }
    if (!values.email.trim()) {
      errors.email = "Work email address is required."
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
      errors.email = "Enter a valid email address (e.g., name@company.com)."
    }
    if (!values.phone.trim() || values.phone.replace(/\D/g, "").length < 7) {
      errors.phone = "Enter a valid contact phone number (at least 7 digits)."
    }
    if (!values.department) {
      errors.department = "Please select a department."
    }
    if (!values.jobTitle.trim()) {
      errors.jobTitle = "Job title is required."
    }
    if (!values.joinDate) {
      errors.joinDate = "Join date is required."
    }
    const salaryNum = Number(values.annualSalary)
    if (!values.annualSalary.trim() || Number.isNaN(salaryNum) || salaryNum <= 0) {
      errors.annualSalary = "Enter a valid annual compensation greater than 0."
    }
    return errors
  }

  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const errors = validateForm(formValues)
    setFormErrors(errors)

    if (Object.keys(errors).length > 0) {
      toastError(
        "Validation failed",
        "Please fix the highlighted fields before submitting."
      )
      return
    }

    setIsFormOpen(false)
    if (editingEmployee) {
      success(
        "Employee Updated (UI Demo Only)",
        `Validated updates for ${formValues.fullName} under ${activeCompany.code}. No database connected.`
      )
    } else {
      success(
        "Employee Added (UI Demo Only)",
        `Validated onboarding form for ${formValues.fullName} (${formValues.department}). No database connected.`
      )
    }
  }

  const updateField = <K extends keyof EmployeeFormValues>(
    field: K,
    value: EmployeeFormValues[K]
  ) => {
    setFormValues((prev) => ({ ...prev, [field]: value }))
    if (formErrors[field]) {
      setFormErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  // Table columns
  const columns: DataTableColumn<EmployeeRecord>[] = React.useMemo(
    () => [
      {
        id: "employeeCode",
        header: "Staff ID",
        accessorKey: "employeeCode",
        sortable: true,
        cell: (row) => (
          <span className="font-mono font-semibold text-foreground">
            {row.employeeCode}
          </span>
        ),
      },
      {
        id: "fullName",
        header: "Employee",
        accessorKey: "fullName",
        sortable: true,
        cell: (row) => (
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">
              {getInitials(row.fullName)}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-foreground truncate">
                {row.fullName}
              </div>
              <div className="text-[11px] text-muted-foreground truncate">
                {row.email}
              </div>
            </div>
          </div>
        ),
      },
      {
        id: "department",
        header: "Department",
        accessorKey: "department",
        sortable: true,
        cell: (row) => (
          <div>
            <div className="font-medium text-foreground">{row.department}</div>
            <div className="text-[11px] text-muted-foreground truncate max-w-[180px]">
              {row.jobTitle}
            </div>
          </div>
        ),
      },
      {
        id: "location",
        header: "Location",
        accessorKey: "location",
        sortable: true,
        headerClassName: "hidden md:table-cell",
        className: "hidden md:table-cell text-muted-foreground",
      },
      {
        id: "joinDate",
        header: "Join Date",
        accessorKey: "joinDate",
        sortable: true,
        headerClassName: "hidden lg:table-cell",
        className: "hidden lg:table-cell font-mono text-muted-foreground",
      },
      {
        id: "status",
        header: "Status",
        accessorKey: "status",
        sortable: true,
        cell: (row) => (
          <StatusBadge
            status={mapStatusToTone(row.status)}
            label={row.status}
          />
        ),
      },
    ],
    []
  )

  // Row actions
  const rowActions: DataTableAction<EmployeeRecord>[] = React.useMemo(
    () => [
      {
        label: "View Details",
        icon: Eye,
        onClick: (row) => setViewEmployee(row),
      },
      {
        label: "Edit Employee",
        icon: Edit,
        onClick: (row) => openEditDialog(row),
      },
      {
        label: "Delete Employee",
        icon: Trash2,
        variant: "destructive",
        separatorBefore: true,
        onClick: (row) => setDeleteTarget(row),
      },
    ],
    []
  )

  return (
    <div className="space-y-6 pb-12">
      {/* 1. Page Heading with Breadcrumb */}
      <PageHeading
        title="Employee Directory"
        description={`Browse staff roster, filter by department or status, and inspect employee profiles for ${activeCompany.name} (${activeCompany.code}).`}
        breadcrumbs={[
          { label: "People & HR", href: "/hr" },
          { label: "Employees" },
        ]}
        badge={
          <Badge variant="outline" className="border-primary/40 text-primary">
            Demo Data Only
          </Badge>
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={triggerLoadingPreview}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  isSimulatedLoading ? "animate-spin" : ""
                }`}
              />
              <span>Refresh</span>
            </Button>
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={openAddDialog}
            >
              <Plus className="h-4 w-4" />
              <span>Add Employee</span>
            </Button>
          </>
        }
      />

      {/* 2. Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Demo Headcount
            </CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{demoEmployees.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Scoped to {activeCompany.code}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Active Staff
            </CardTitle>
            <UserCheck className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeCount}</div>
            <div className="mt-1">
              <StatusBadge status="active" label="Operational" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Leave & Onboarding
            </CardTitle>
            <Building2 className="h-4 w-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{leaveOrOnboardingCount}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Scheduled transitions
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Departments
            </CardTitle>
            <Building2 className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {EMPLOYEE_DEPARTMENTS.length}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Active functional units
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3. Reusable DataTable with Search, Filters, Sorting, Selection, Pagination */}
      <DataTable
        data={filteredEmployees}
        columns={columns}
        getRowId={(row) => row.id}
        searchable
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search by employee name..."
        toolbarFilters={
          <>
            <FilterDropdown
              label="Department"
              multiple
              options={departmentOptions}
              selectedValues={selectedDepartments}
              onSelectionChange={setSelectedDepartments}
            />
            <FilterDropdown
              label="Status"
              multiple
              options={statusOptions}
              selectedValues={selectedStatuses}
              onSelectionChange={setSelectedStatuses}
            />
            {(searchQuery ||
              selectedDepartments.length > 0 ||
              selectedStatuses.length > 0) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9 text-xs text-muted-foreground hover:text-foreground"
                onClick={resetFilters}
              >
                Clear filters
              </Button>
            )}
          </>
        }
        toolbarActions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 gap-1.5 text-xs"
            onClick={() =>
              info(
                "Export Preview",
                `Prepared ${filteredEmployees.length} demo employee rows for export.`
              )
            }
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </Button>
        }
        selectable
        selectedRowIds={selectedIds}
        onSelectionChange={setSelectedIds}
        bulkActions={(rows, clearSelection) => (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={() => {
                info(
                  "Bulk Action (UI Demo)",
                  `Selected ${rows.length} employee(s): ${rows
                    .map((r) => r.employeeCode)
                    .join(", ")}`
                )
                clearSelection()
              }}
            >
              Export Selected ({rows.length})
            </Button>
          </>
        )}
        actions={rowActions}
        onRowClick={(row) => setViewEmployee(row)}
        paginated
        pageSize={5}
        pageSizeOptions={[5, 8, 15]}
        defaultSort={{ columnId: "employeeCode", direction: "asc" }}
        isLoading={isSimulatedLoading}
        emptyTitle="No matching employees"
        emptyDescription="No demo employee records match your current name search or department/status filters."
        emptyActionLabel="Reset all filters"
        onEmptyAction={resetFilters}
      />

      {/* 4. View Employee Details Dialog */}
      <DetailsDialog
        open={Boolean(viewEmployee)}
        onOpenChange={(open) => {
          if (!open) setViewEmployee(null)
        }}
        title={viewEmployee?.fullName ?? ""}
        subtitle={
          viewEmployee
            ? `${viewEmployee.jobTitle} • ${viewEmployee.employeeCode}`
            : undefined
        }
        avatar={
          viewEmployee && (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary text-sm font-bold">
              {getInitials(viewEmployee.fullName)}
            </div>
          )
        }
        badge={
          viewEmployee && (
            <StatusBadge
              status={mapStatusToTone(viewEmployee.status)}
              label={viewEmployee.status}
            />
          )
        }
        fields={
          viewEmployee
            ? [
                {
                  label: "Department",
                  value: viewEmployee.department,
                },
                {
                  label: "Employment Type",
                  value: viewEmployee.employmentType,
                },
                {
                  label: "Work Email",
                  value: (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                      {viewEmployee.email}
                    </span>
                  ),
                },
                {
                  label: "Phone",
                  value: (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                      {viewEmployee.phone}
                    </span>
                  ),
                },
                {
                  label: "Office Location",
                  value: (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                      {viewEmployee.location}
                    </span>
                  ),
                },
                {
                  label: "Join Date",
                  value: viewEmployee.joinDate,
                },
                {
                  label: "Base Compensation (Demo)",
                  value: `${activeCompany.currency} ${viewEmployee.annualSalary.toLocaleString()} / yr`,
                },
                {
                  label: "Remote Work Eligibility",
                  value: viewEmployee.remoteEligible ? "Eligible" : "On-Site Only",
                },
                {
                  label: "HR Notes",
                  value: viewEmployee.notes ?? "No notes recorded.",
                  fullWidth: true,
                },
              ]
            : []
        }
        footerActions={
          viewEmployee && (
            <Button
              type="button"
              size="sm"
              className="gap-1.5"
              onClick={() => {
                const target = viewEmployee
                setViewEmployee(null)
                openEditDialog(target)
              }}
            >
              <Edit className="h-3.5 w-3.5" />
              Edit Employee
            </Button>
          )
        }
      />

      {/* 5. Add / Edit Employee Form Dialog (UI Only) */}
      <FormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        title={
          editingEmployee
            ? `Edit Employee: ${editingEmployee.fullName}`
            : "Add New Employee"
        }
        description={
          editingEmployee
            ? `Update profile details for ${editingEmployee.employeeCode} (UI demo only — changes are not persisted).`
            : `Create a new employee profile scoped to ${activeCompany.name} (UI demo only).`
        }
        submitLabel={editingEmployee ? "Save Changes (Demo)" : "Add Employee (Demo)"}
        onSubmit={handleFormSubmit}
        footerExtra={<span>* Required fields are validated client-side</span>}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextInput
            label="Full Name"
            required
            placeholder="e.g., Jordan Blake"
            value={formValues.fullName}
            onChange={(e) => updateField("fullName", e.target.value)}
            error={formErrors.fullName}
          />

          <TextInput
            label="Job Title"
            required
            placeholder="e.g., Senior Financial Analyst"
            value={formValues.jobTitle}
            onChange={(e) => updateField("jobTitle", e.target.value)}
            error={formErrors.jobTitle}
          />

          <EmailInput
            label="Work Email"
            required
            placeholder="jordan.blake@apexholdings.io"
            value={formValues.email}
            onChange={(e) => updateField("email", e.target.value)}
            error={formErrors.email}
          />

          <PhoneInput
            label="Phone Number"
            required
            placeholder="+1 (212) 555-0199"
            value={formValues.phone}
            onChange={(e) => updateField("phone", e.target.value)}
            error={formErrors.phone}
          />

          <SelectInput
            label="Department"
            required
            placeholder="Select a department"
            value={formValues.department}
            onChange={(e) => updateField("department", e.target.value)}
            error={formErrors.department}
            options={EMPLOYEE_DEPARTMENTS.map((dept) => ({
              label: dept,
              value: dept,
            }))}
          />

          <SelectInput
            label="Employment Status"
            required
            value={formValues.status}
            onChange={(e) =>
              updateField("status", e.target.value as EmployeeStatus)
            }
            options={EMPLOYEE_STATUSES.map((st) => ({
              label: st,
              value: st,
            }))}
          />

          <DatePickerInput
            label="Join Date"
            required
            clearable
            value={formValues.joinDate}
            onChange={(e) => updateField("joinDate", e.target.value)}
            onClear={() => updateField("joinDate", "")}
            error={formErrors.joinDate}
          />

          <NumberInput
            label={`Annual Compensation (${activeCompany.currency})`}
            required
            showIcon
            min={0}
            step={500}
            placeholder="e.g., 125000"
            value={formValues.annualSalary}
            onChange={(e) => updateField("annualSalary", e.target.value)}
            error={formErrors.annualSalary}
          />

          <TextInput
            label="Office Location"
            placeholder="e.g., London Hub"
            value={formValues.location}
            onChange={(e) => updateField("location", e.target.value)}
            containerClassName="sm:col-span-2"
          />
        </div>

        <RadioGroupInput
          label="Employment Type"
          orientation="horizontal"
          value={formValues.employmentType}
          onValueChange={(val) =>
            updateField("employmentType", val as EmploymentType)
          }
          options={EMPLOYMENT_TYPES.map((type) => ({
            label: type,
            value: type,
          }))}
        />

        <CheckboxInput
          label="Remote & Hybrid Work Eligible"
          description="Allows employee to log hybrid attendance and request remote work shifts."
          checked={formValues.remoteEligible}
          onCheckedChange={(checked) => updateField("remoteEligible", checked)}
        />

        <TextareaInput
          label="HR & Onboarding Notes"
          placeholder="Optional administrative remarks, reporting line, or compliance notes..."
          value={formValues.notes}
          onChange={(e) => updateField("notes", e.target.value)}
        />

        <FileUpload
          label="Onboarding Documents / Contract (UI Preview)"
          accept=".pdf,.docx,.png,.jpg"
          multiple
          maxSizeMb={5}
          files={formValues.documents}
          onFilesChange={(files) => updateField("documents", files)}
          helperText="Files stay strictly in browser memory for UI preview."
        />
      </FormDialog>

      {/* 6. Delete Confirmation Dialog (UI Only) */}
      <DeleteConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        entityLabel="employee"
        itemName={deleteTarget?.fullName}
        onConfirm={() => {
          const removedName = deleteTarget?.fullName
          setDeleteTarget(null)
          warning(
            "Delete Confirmed (UI Demo Only)",
            `Simulated removal of ${removedName}. Demo data remains unchanged.`
          )
        }}
      />
    </div>
  )
}
