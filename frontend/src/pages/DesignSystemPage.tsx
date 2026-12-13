import * as React from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import {
  AdvancedFilterPanel,
  ApprovalConfirmationDialog,
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CategoryFilter,
  CheckboxField,
  ConfirmationAlert,
  DataTable,
  DateFilter,
  DatePickerField,
  DateRangePickerField,
  DeleteConfirmationDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmailInputField,
  EmptyState,
  ErrorMessage,
  ErrorState,
  FileUpload,
  FormSection,
  LoadingState,
  MultiSelectField,
  NumberInputField,
  PageHeader,
  PhoneInputField,
  PriorityBadge,
  ProgressIndicator,
  RadioGroupField,
  RecordFormModal,
  ResetFiltersButton,
  SelectField,
  StatusBadge,
  StatusFilter,
  SuccessMessage,
  SwitchField,
  TableSearch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TextareaField,
  TextInputField,
  Tooltip,
  ViewDetailsModal,
  type DataTableColumn,
  type DataTableRowAction,
  type DateRangeValue,
  type SelectedUploadFile,
} from "@/components";
import { toast } from "@/hooks";
import {
  formatCurrencyINR,
  formatDate,
  formatPhoneNumber,
  validateDateRange,
  validateEmail,
  validateNumberRange,
  validatePhone,
  validateRecordFields,
  validateRequired,
} from "@/utils";

interface FixtureRecord {
  id: string;
  code: string;
  title: string;
  category: "Primitives" | "Forms" | "Modals" | "Data";
  status: "active" | "pending" | "in_progress" | "overdue";
  priority: "low" | "medium" | "high" | "urgent";
  amountInr: number;
  updatedAt: string;
  protectedRecord?: boolean;
}

const CONTROLLED_TEST_FIXTURES: FixtureRecord[] = [
  { id: "fx-01", code: "UI-01", title: "DataTable Matrix", category: "Data", status: "active", priority: "high", amountInr: 12500, updatedAt: "2026-12-01" },
  { id: "fx-02", code: "UI-02", title: "Validation Form Spec", category: "Forms", status: "in_progress", priority: "medium", amountInr: 4500, updatedAt: "2026-12-03" },
  { id: "fx-03", code: "UI-03", title: "Protected Ledger Fixture", category: "Modals", status: "pending", priority: "urgent", amountInr: 25000, updatedAt: "2026-12-05", protectedRecord: true },
  { id: "fx-04", code: "UI-04", title: "Status Badge Spec", category: "Primitives", status: "active", priority: "low", amountInr: 1200, updatedAt: "2026-12-07" },
  { id: "fx-05", code: "UI-05", title: "Multi-Select Filter", category: "Forms", status: "overdue", priority: "high", amountInr: 8900, updatedAt: "2026-12-09" },
  { id: "fx-06", code: "UI-06", title: "Upload Zone Validator", category: "Forms", status: "active", priority: "medium", amountInr: 3200, updatedAt: "2026-12-10" },
  { id: "fx-07", code: "UI-07", title: "Approval Dialog Flow", category: "Modals", status: "pending", priority: "high", amountInr: 15000, updatedAt: "2026-12-12" },
];

interface SampleFormState {
  title: string;
  email: string;
  phone: string;
  amount: string;
  date: string;
  dateRange: DateRangeValue;
  category: string;
  tags: string[];
  mode: string;
  notes: string;
  accepted: boolean;
  active: boolean;
}

const INITIAL_FORM_STATE: SampleFormState = {
  title: "",
  email: "",
  phone: "",
  amount: "",
  date: "",
  dateRange: { startDate: "", endDate: "" },
  category: "",
  tags: [],
  mode: "standard",
  notes: "",
  accepted: true,
  active: false,
};

export const DesignSystemPage: React.FC = () => {
  const [formState, setFormState] = React.useState<SampleFormState>(INITIAL_FORM_STATE);
  const [formErrors, setFormErrors] = React.useState<Record<string, string | null>>({});
  const [formValidatedOk, setFormValidatedOk] = React.useState(false);
  const [uploadFile, setUploadFile] = React.useState<SelectedUploadFile | null>(null);

  // Modal & dialog showcase state
  const [recordModalMode, setRecordModalMode] = React.useState<"add" | "edit" | null>(null);
  const [modalTitleInput, setModalTitleInput] = React.useState("");
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [viewRecord, setViewRecord] = React.useState<FixtureRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<FixtureRecord | null>(null);
  const [approvalTarget, setApprovalTarget] = React.useState<FixtureRecord | null>(null);

  // Table & filter state
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [dateFilter, setDateFilter] = React.useState("");
  const [selectedRowKeys, setSelectedRowKeys] = React.useState<string[]>([]);
  const [previewState, setPreviewState] = React.useState<"data" | "loading" | "empty" | "error">("data");

  const filteredFixtures = React.useMemo(() => {
    if (previewState === "empty") {
      return [];
    }
    const q = searchQuery.trim().toLowerCase();
    return CONTROLLED_TEST_FIXTURES.filter((row) => {
      const matchesQuery =
        !q || row.title.toLowerCase().includes(q) || row.code.toLowerCase().includes(q);
      const matchesStatus = statusFilter === "all" || row.status === statusFilter;
      const matchesCategory = categoryFilter === "all" || row.category === categoryFilter;
      const matchesDate = !dateFilter || row.updatedAt >= dateFilter;
      return matchesQuery && matchesStatus && matchesCategory && matchesDate;
    });
  }, [categoryFilter, dateFilter, previewState, searchQuery, statusFilter]);

  const activeFilterCount =
    (searchQuery.trim() ? 1 : 0) +
    (statusFilter !== "all" ? 1 : 0) +
    (categoryFilter !== "all" ? 1 : 0) +
    (dateFilter ? 1 : 0);

  const resetFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setCategoryFilter("all");
    setDateFilter("");
  };

  const handleValidateForm = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fieldErrors = validateRecordFields(
      {
        title: formState.title,
        email: formState.email,
        phone: formState.phone,
        amount: formState.amount,
        category: formState.category,
      },
      {
        title: [validateRequired("Title")],
        email: [validateRequired("Email"), validateEmail("Email")],
        phone: [validateRequired("Phone number"), validatePhone("Phone number")],
        amount: [validateNumberRange("Amount", { min: 1, max: 1000000 })],
        category: [validateRequired("Category")],
      },
    );
    const rangeError = validateDateRange(
      formState.dateRange.startDate,
      formState.dateRange.endDate,
    );

    const nextErrors: Record<string, string | null> = {
      ...fieldErrors,
      dateRange: rangeError,
    };
    setFormErrors(nextErrors);

    const hasError = Object.values(nextErrors).some(Boolean);
    setFormValidatedOk(!hasError);
    if (!hasError) {
      toast.success("Form fields validated cleanly");
    } else {
      toast.error("Please resolve highlighted field validation errors");
    }
  };

  const columns = React.useMemo<DataTableColumn<FixtureRecord>[]>(
    () => [
      {
        key: "code",
        header: "Code",
        sortable: true,
        sortValue: (row) => row.code,
        cell: (row) => <span className="font-mono text-xs text-muted-foreground">{row.code}</span>,
      },
      {
        key: "title",
        header: "Fixture Title",
        sortable: true,
        sortValue: (row) => row.title,
        cell: (row) => <span className="font-medium text-foreground">{row.title}</span>,
        hideable: false,
      },
      {
        key: "category",
        header: "Category",
        sortable: true,
        sortValue: (row) => row.category,
        cell: (row) => <Badge variant="secondary">{row.category}</Badge>,
      },
      {
        key: "status",
        header: "Status",
        sortable: true,
        sortValue: (row) => row.status,
        cell: (row) => <StatusBadge status={row.status} />,
      },
      {
        key: "priority",
        header: "Priority",
        cell: (row) => <PriorityBadge priority={row.priority} />,
      },
      {
        key: "amountInr",
        header: "Amount",
        sortable: true,
        sortValue: (row) => row.amountInr,
        cell: (row) => <span className="font-medium">{formatCurrencyINR(row.amountInr)}</span>,
      },
      {
        key: "updatedAt",
        header: "Date",
        sortable: true,
        sortValue: (row) => row.updatedAt,
        cell: (row) => <span className="text-muted-foreground">{formatDate(row.updatedAt)}</span>,
      },
    ],
    [],
  );

  const rowActions = React.useCallback(
    (row: FixtureRecord): DataTableRowAction<FixtureRecord>[] => [
      { label: "View Details", onClick: (item) => setViewRecord(item) },
      {
        label: "Edit Fixture",
        onClick: (item) => {
          setModalTitleInput(item.title);
          setModalError(null);
          setRecordModalMode("edit");
        },
      },
      { label: "Approve", onClick: (item) => setApprovalTarget(item) },
      {
        label: row.protectedRecord ? "Delete (Protected)" : "Delete",
        destructive: true,
        onClick: (item) => setDeleteTarget(item),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="UI Design System & Data Component Lab"
        description="Step 15.4 interactive verification suite using controlled test fixtures cleanly isolated from production modules."
        breadcrumbs={[{ label: "Waytone ERP", href: "/" }, { label: "UI Design System" }]}
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => toast.success("Waytone Minimal White & Blue notification emitted")}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Trigger Toast
          </Button>
        }
      />

      <Tabs defaultValue="primitives">
        <TabsList>
          <TabsTrigger value="primitives">Primitives & Feedback</TabsTrigger>
          <TabsTrigger value="forms">Forms & Upload</TabsTrigger>
          <TabsTrigger value="modals">Modals & Dialogs</TabsTrigger>
          <TabsTrigger value="tables">DataTable & Filters</TabsTrigger>
        </TabsList>

        <TabsContent value="primitives" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Buttons, Badges & Status System</CardTitle>
                <CardDescription>
                  Primary blue (#2563EB) with crisp white (#FFFFFF) and slate (#1E293B) contrast.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button type="button">Primary</Button>
                  <Button type="button" variant="secondary">Secondary</Button>
                  <Button type="button" variant="outline">Outline</Button>
                  <Button type="button" variant="ghost">Ghost</Button>
                  <Button type="button" variant="destructive">Destructive</Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status="active" />
                  <StatusBadge status="in_progress" />
                  <StatusBadge status="pending" />
                  <StatusBadge status="overdue" />
                  <PriorityBadge priority="low" />
                  <PriorityBadge priority="high" />
                  <PriorityBadge priority="urgent" />
                </div>
                <ProgressIndicator value={68} label="Verification Suite Coverage" />
                <div className="flex items-center gap-3 pt-1">
                  <Tooltip content="Compact avatar" side="top">
                    <Avatar size="sm">
                      <AvatarFallback>WT</AvatarFallback>
                    </Avatar>
                  </Tooltip>
                  <Tooltip content="Standard avatar" side="right">
                    <Avatar size="md">
                      <AvatarFallback>UI</AvatarFallback>
                    </Avatar>
                  </Tooltip>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Alerts, Messages & Dropdown Actions</CardTitle>
                <CardDescription>Standardized success, warning, error, and info banners.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <SuccessMessage message="Validation pipeline ready for modular integration." />
                <ErrorMessage message="Sample field error feedback using semantic #DC2626 token." />
                <ConfirmationAlert
                  tone="info"
                  title="Controlled Environment"
                  description={`Formatted helpers preview: ${formatCurrencyINR(24500)} · ${formatPhoneNumber("9876543210")}`}
                />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="sm">
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      Toast Menu
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuLabel>Emit Notifications</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => toast.info("Info notification")}>
                      Info Toast
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => toast.success("Success notification")}>
                      Success Toast
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => toast.error("Error notification")}>
                      Error Toast
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="forms" className="space-y-4">
          <form onSubmit={handleValidateForm} noValidate className="space-y-4">
            {formValidatedOk ? (
              <SuccessMessage message="All required inputs and ranges passed validation checks." />
            ) : null}

            <FormSection
              title="Standardized Form Controls"
              description="Required field markers, responsive 2-column layout, and inline validation feedback."
              columns={2}
            >
              <TextInputField
                id="fx-title"
                label="Record Title"
                required
                value={formState.title}
                onChange={(val) => setFormState((prev) => ({ ...prev, title: val }))}
                error={formErrors.title}
                placeholder="Enter fixture label..."
              />
              <EmailInputField
                id="fx-email"
                label="Email Address"
                required
                value={formState.email}
                onChange={(val) => setFormState((prev) => ({ ...prev, email: val }))}
                error={formErrors.email}
              />
              <PhoneInputField
                id="fx-phone"
                label="Contact Phone"
                required
                value={formState.phone}
                onChange={(val) => setFormState((prev) => ({ ...prev, phone: val }))}
                error={formErrors.phone}
              />
              <NumberInputField
                id="fx-amount"
                label="Numeric Value (INR)"
                min={1}
                value={formState.amount}
                onChange={(val) => setFormState((prev) => ({ ...prev, amount: val }))}
                error={formErrors.amount}
                placeholder="0"
              />
              <DatePickerField
                id="fx-date"
                label="Single Date"
                value={formState.date}
                onChange={(val) => setFormState((prev) => ({ ...prev, date: val }))}
              />
              <DateRangePickerField
                id="fx-range"
                label="Effective Date Range"
                value={formState.dateRange}
                onChange={(val) => setFormState((prev) => ({ ...prev, dateRange: val }))}
                error={formErrors.dateRange}
              />
              <SelectField
                id="fx-category"
                label="Category Select"
                required
                value={formState.category}
                onChange={(val) => setFormState((prev) => ({ ...prev, category: val }))}
                error={formErrors.category}
                options={[
                  { value: "primitives", label: "Primitives" },
                  { value: "forms", label: "Forms" },
                  { value: "tables", label: "Tables" },
                ]}
              />
              <MultiSelectField
                id="fx-tags"
                label="Multi-Select Tags"
                value={formState.tags}
                onChange={(val) => setFormState((prev) => ({ ...prev, tags: val }))}
                options={[
                  { value: "validated", label: "Validated" },
                  { value: "accessible", label: "Accessible" },
                  { value: "responsive", label: "Responsive" },
                ]}
              />
              <TextareaField
                id="fx-notes"
                label="Remarks"
                value={formState.notes}
                onChange={(val) => setFormState((prev) => ({ ...prev, notes: val }))}
                className="sm:col-span-2"
                placeholder="Optional field notes..."
              />
              <RadioGroupField
                id="fx-mode"
                label="Selection Mode"
                value={formState.mode}
                onChange={(val) => setFormState((prev) => ({ ...prev, mode: val }))}
                options={[
                  { value: "standard", label: "Standard" },
                  { value: "strict", label: "Strict" },
                ]}
              />
              <div className="space-y-3">
                <CheckboxField
                  id="fx-checkbox"
                  label="Confirm structural rules"
                  value={formState.accepted}
                  onChange={(val) => setFormState((prev) => ({ ...prev, accepted: val }))}
                />
                <SwitchField
                  id="fx-switch"
                  label="Toggle Switch Control"
                  value={formState.active}
                  onChange={(val) => setFormState((prev) => ({ ...prev, active: val }))}
                />
              </div>
              <FileUpload
                id="fx-upload"
                label="Reusable File Upload (Client Validation Only)"
                value={uploadFile}
                onChange={setUploadFile}
                progress={uploadFile ? 100 : null}
                className="sm:col-span-2"
              />
            </FormSection>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFormState(INITIAL_FORM_STATE);
                  setFormErrors({});
                  setFormValidatedOk(false);
                }}
              >
                Reset Form
              </Button>
              <Button type="submit">Validate Form</Button>
            </div>
          </form>
        </TabsContent>

        <TabsContent value="modals" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Modal & Confirmation Dialog Suite</CardTitle>
              <CardDescription>
                Add/Edit modals, View Details, Approval confirmation, and Protected Delete enforcement.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                onClick={() => {
                  setModalTitleInput("");
                  setModalError(null);
                  setRecordModalMode("add");
                }}
              >
                Open Add Record Modal
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setModalTitleInput("Existing Fixture Entry");
                  setModalError(null);
                  setRecordModalMode("edit");
                }}
              >
                Open Edit Record Modal
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setViewRecord(CONTROLLED_TEST_FIXTURES[0])}
              >
                Open View Details Modal
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setApprovalTarget(CONTROLLED_TEST_FIXTURES[6])}
              >
                Open Approval Dialog
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => setDeleteTarget(CONTROLLED_TEST_FIXTURES[0])}
              >
                Open Standard Delete Dialog
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteTarget(CONTROLLED_TEST_FIXTURES[2])}
              >
                Open Protected Delete Guard
              </Button>
            </CardContent>
          </Card>

          <RecordFormModal
            open={recordModalMode !== null}
            onOpenChange={(open) => {
              if (!open) {
                setRecordModalMode(null);
              }
            }}
            mode={recordModalMode ?? "add"}
            description="Prevents duplicate submissions and validates inputs before saving."
            errorMessage={modalError}
            onSubmit={() => {
              if (!modalTitleInput.trim()) {
                setModalError("Title is required before saving.");
                return;
              }
              setModalError(null);
              setRecordModalMode(null);
              toast.success("Record modal submitted cleanly");
            }}
          >
            <TextInputField
              id="modal-title-input"
              label="Fixture Name"
              required
              value={modalTitleInput}
              onChange={setModalTitleInput}
              placeholder="Enter label..."
            />
          </RecordFormModal>

          <ViewDetailsModal
            open={viewRecord !== null}
            onOpenChange={(open) => {
              if (!open) {
                setViewRecord(null);
              }
            }}
            title={viewRecord?.title ?? "Record Details"}
            description="Read-only standardized detail view layout."
            fields={
              viewRecord
                ? [
                    { label: "Fixture Code", value: viewRecord.code },
                    { label: "Category", value: viewRecord.category },
                    { label: "Status", value: <StatusBadge status={viewRecord.status} /> },
                    { label: "Amount (INR)", value: formatCurrencyINR(viewRecord.amountInr) },
                    { label: "Updated", value: formatDate(viewRecord.updatedAt), fullWidth: true },
                  ]
                : []
            }
          />

          <ApprovalConfirmationDialog
            open={approvalTarget !== null}
            onOpenChange={(open) => {
              if (!open) {
                setApprovalTarget(null);
              }
            }}
            title={`Approve ${approvalTarget?.title ?? "Item"}`}
            description="Captures optional reviewer notes prior to approval."
            onApprove={(notes) => {
              setApprovalTarget(null);
              toast.success(notes ? `Approved with note: ${notes}` : "Item approved cleanly");
            }}
          />

          <DeleteConfirmationDialog
            open={deleteTarget !== null}
            onOpenChange={(open) => {
              if (!open) {
                setDeleteTarget(null);
              }
            }}
            itemName={deleteTarget?.title ?? "Record"}
            isProtectedRecord={Boolean(deleteTarget?.protectedRecord)}
            onConfirmDelete={() => {
              const name = deleteTarget?.title ?? "Record";
              setDeleteTarget(null);
              toast.success(`Fixture action acknowledged for ${name}`);
            }}
          />
        </TabsContent>

        <TabsContent value="tables" className="space-y-4">
          <AdvancedFilterPanel activeFilterCount={activeFilterCount} onReset={resetFilters}>
            <div className="space-y-1 sm:col-span-2 lg:col-span-1">
              <span className="text-xs font-medium text-muted-foreground">Table Search</span>
              <TableSearch
                id="fixture-search"
                value={searchQuery}
                onValueChange={setSearchQuery}
                placeholder="Search fixtures..."
              />
            </div>

            <StatusFilter
              id="fixture-status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "active", label: "Active" },
                { value: "in_progress", label: "In Progress" },
                { value: "pending", label: "Pending" },
                { value: "overdue", label: "Overdue" },
              ]}
            />

            <CategoryFilter
              id="fixture-category"
              value={categoryFilter}
              onChange={setCategoryFilter}
              options={[
                { value: "Primitives", label: "Primitives" },
                { value: "Forms", label: "Forms" },
                { value: "Modals", label: "Modals" },
                { value: "Data", label: "Data" },
              ]}
            />

            <DateFilter
              id="fixture-date"
              label="Updated From"
              value={dateFilter}
              onChange={setDateFilter}
            />
          </AdvancedFilterPanel>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["data", "loading", "empty", "error"] as const).map((mode) => (
                <Button
                  key={mode}
                  type="button"
                  size="sm"
                  variant={previewState === mode ? "default" : "outline"}
                  onClick={() => setPreviewState(mode)}
                >
                  {mode}
                </Button>
              ))}
            </div>
            <ResetFiltersButton onReset={resetFilters} disabled={activeFilterCount === 0} />
          </div>

          <DataTable
            data={filteredFixtures}
            columns={columns}
            getRowKey={(row) => row.id}
            selectable
            selectedRowKeys={selectedRowKeys}
            onSelectedRowKeysChange={setSelectedRowKeys}
            columnVisibilityToggle
            rowActions={rowActions}
            pageSize={5}
            isLoading={previewState === "loading"}
            errorMessage={
              previewState === "error"
                ? "Simulated error state verification banner."
                : null
            }
            onRetry={() => setPreviewState("data")}
            emptyTitle="No test fixtures shown"
            emptyDescription="Switch state back to Data or reset filters to view controlled fixtures."
          />

          <div className="grid gap-4 md:grid-cols-2">
            <LoadingState label="Skeleton preview" rows={2} />
            <EmptyState
              title="Empty State Component"
              description="Reusable boundary displayed across zero-record ERP views."
            />
          </div>
          <ErrorState
            title="Standalone ErrorState Component"
            description="Consistent retry banner for async module loaders."
            onRetry={() => toast.info("Retry handler invoked")}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
};
