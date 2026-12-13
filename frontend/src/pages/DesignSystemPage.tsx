import * as React from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmationDialog,
  DataTable,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  FilterPanel,
  Input,
  Label,
  LoadingState,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTrigger,
  PageHeader,
  Pagination,
  RadioGroup,
  RadioGroupItem,
  SearchInput,
  Select,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Tooltip,
  type DataTableColumn,
} from "@/components";
import { toast } from "@/hooks";

interface ComponentCatalogEntry {
  id: string;
  name: string;
  category: "Primitives" | "Forms" | "Overlay" | "Data & Feedback";
  accessibility: string;
  status: "Ready";
}

const UI_COMPONENT_CATALOG: ComponentCatalogEntry[] = [
  { id: "ui-01", name: "Button", category: "Primitives", accessibility: "Keyboard + ARIA", status: "Ready" },
  { id: "ui-02", name: "Input", category: "Forms", accessibility: "Label association", status: "Ready" },
  { id: "ui-03", name: "Textarea", category: "Forms", accessibility: "Resize + focus ring", status: "Ready" },
  { id: "ui-04", name: "Select", category: "Forms", accessibility: "Native keyboard nav", status: "Ready" },
  { id: "ui-05", name: "Checkbox", category: "Forms", accessibility: "Indeterminate state", status: "Ready" },
  { id: "ui-06", name: "RadioGroup", category: "Forms", accessibility: "Radiogroup role", status: "Ready" },
  { id: "ui-07", name: "Switch", category: "Forms", accessibility: "Switch aria-checked", status: "Ready" },
  { id: "ui-08", name: "Modal / Dialog", category: "Overlay", accessibility: "Focus trap + Esc", status: "Ready" },
  { id: "ui-09", name: "ConfirmationDialog", category: "Overlay", accessibility: "Confirm / Cancel focus", status: "Ready" },
  { id: "ui-10", name: "DropdownMenu", category: "Overlay", accessibility: "Radix arrow nav", status: "Ready" },
  { id: "ui-11", name: "Tabs", category: "Primitives", accessibility: "Tablist / Tabpanel", status: "Ready" },
  { id: "ui-12", name: "DataTable", category: "Data & Feedback", accessibility: "Sortable + responsive", status: "Ready" },
  { id: "ui-13", name: "FilterPanel", category: "Data & Feedback", accessibility: "Grid responsive", status: "Ready" },
  { id: "ui-14", name: "Pagination", category: "Data & Feedback", accessibility: "Disabled boundaries", status: "Ready" },
];

const SELECT_OPTIONS = [
  { value: "primitives", label: "Primitives" },
  { value: "forms", label: "Forms" },
  { value: "overlay", label: "Overlay" },
  { value: "data", label: "Data & Feedback" },
];

export const DesignSystemPage: React.FC = () => {
  const [textValue, setTextValue] = React.useState("");
  const [textareaValue, setTextareaValue] = React.useState("");
  const [selectedOption, setSelectedOption] = React.useState("primitives");
  const [checkboxChecked, setCheckboxChecked] = React.useState(true);
  const [radioValue, setRadioValue] = React.useState("light");
  const [switchEnabled, setSwitchEnabled] = React.useState(false);

  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);

  const [searchQuery, setSearchQuery] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState("all");
  const [currentPage, setCurrentPage] = React.useState(1);
  const [previewState, setPreviewState] = React.useState<"data" | "loading" | "empty" | "error">("data");

  const pageSize = 5;

  const filteredCatalog = React.useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    return UI_COMPONENT_CATALOG.filter((entry) => {
      const matchesQuery =
        !normalizedQuery ||
        entry.name.toLowerCase().includes(normalizedQuery) ||
        entry.category.toLowerCase().includes(normalizedQuery);
      const matchesCategory = categoryFilter === "all" || entry.category === categoryFilter;
      return matchesQuery && matchesCategory;
    });
  }, [categoryFilter, searchQuery]);

  const activeFilterCount = (searchQuery.trim() ? 1 : 0) + (categoryFilter !== "all" ? 1 : 0);

  const paginatedCatalog = React.useMemo(() => {
    if (previewState === "empty") {
      return [];
    }
    const start = (currentPage - 1) * pageSize;
    return filteredCatalog.slice(start, start + pageSize);
  }, [currentPage, filteredCatalog, previewState]);

  const columns = React.useMemo<DataTableColumn<ComponentCatalogEntry>[]>(
    () => [
      {
        key: "name",
        header: "Component",
        sortable: true,
        sortValue: (row) => row.name,
        cell: (row) => <span className="font-medium text-foreground">{row.name}</span>,
      },
      {
        key: "category",
        header: "Group",
        sortable: true,
        sortValue: (row) => row.category,
        cell: (row) => <Badge variant="secondary">{row.category}</Badge>,
      },
      {
        key: "accessibility",
        header: "Accessibility",
        cell: (row) => <span className="text-muted-foreground">{row.accessibility}</span>,
      },
      {
        key: "status",
        header: "Status",
        cell: (row) => <Badge variant="success">{row.status}</Badge>,
      },
    ],
    [],
  );

  const resetFilters = () => {
    setSearchQuery("");
    setCategoryFilter("all");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="UI Design System & Component Gallery"
        description="Interactive verification suite for Step 15.2 reusable components with zero business demo data."
        breadcrumbs={[{ label: "Waytone ERP", href: "/" }, { label: "UI Design System" }]}
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => toast.success("Waytone UI design system notification verified")}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Trigger Toast
          </Button>
        }
      />

      <Tabs defaultValue="primitives">
        <TabsList>
          <TabsTrigger value="primitives">Primitives & Actions</TabsTrigger>
          <TabsTrigger value="forms">Forms & Overlays</TabsTrigger>
          <TabsTrigger value="data">Data Table & States</TabsTrigger>
        </TabsList>

        <TabsContent value="primitives" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Buttons, Badges & Tooltips</CardTitle>
                <CardDescription>Primary blue (#2563EB) with crisp white (#FFFFFF) and slate (#1E293B) contrast.</CardDescription>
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
                  <Badge>Default</Badge>
                  <Badge variant="secondary">Secondary</Badge>
                  <Badge variant="outline">Outline</Badge>
                  <Badge variant="success">Success</Badge>
                  <Badge variant="warning">Warning</Badge>
                  <Badge variant="info">Info</Badge>
                  <Badge variant="destructive">Error</Badge>
                </div>
                <div className="flex items-center gap-3 pt-1">
                  <Tooltip content="Compact avatar component" side="top">
                    <Avatar size="sm">
                      <AvatarFallback>WT</AvatarFallback>
                    </Avatar>
                  </Tooltip>
                  <Tooltip content="Standard avatar component" side="right">
                    <Avatar size="md">
                      <AvatarFallback>UI</AvatarFallback>
                    </Avatar>
                  </Tooltip>
                  <Avatar size="lg">
                    <AvatarFallback>DS</AvatarFallback>
                  </Avatar>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Dropdown Menu & Toast Feedback</CardTitle>
                <CardDescription>Consistent menu interactions and non-blocking notifications.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="outline">
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                        Open Menu
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuLabel>UI Actions</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onSelect={() => toast.info("Standard info toast emitted")}>
                        Emit Info Toast
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => toast.success("Success toast emitted")}>
                        Emit Success Toast
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => toast.error("Error toast emitted")}>
                        Emit Error Toast
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <LoadingState label="Skeleton preview" rows={2} />
                  <EmptyState
                    title="Empty Component Slot"
                    description="Reusable empty boundary for zero-record views."
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="forms" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Form Controls</CardTitle>
                <CardDescription>Inputs, selects, checkboxes, radios, and switches.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="ui-text-input">Text Input</Label>
                  <Input
                    id="ui-text-input"
                    value={textValue}
                    onChange={(e) => setTextValue(e.target.value)}
                    placeholder="Enter UI sample text..."
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ui-select-input">Select Control</Label>
                  <Select
                    id="ui-select-input"
                    value={selectedOption}
                    onChange={(e) => setSelectedOption(e.target.value)}
                    options={SELECT_OPTIONS}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ui-textarea-input">Textarea</Label>
                  <Textarea
                    id="ui-textarea-input"
                    value={textareaValue}
                    onChange={(e) => setTextareaValue(e.target.value)}
                    placeholder="Enter layout notes..."
                    rows={3}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Toggles & Overlays</CardTitle>
                <CardDescription>Accessible selection controls and modal confirmations.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <div className="flex items-center gap-2.5">
                    <Checkbox
                      id="ui-checkbox-toggle"
                      checked={checkboxChecked}
                      onCheckedChange={(checked) => setCheckboxChecked(checked === true)}
                    />
                    <Label htmlFor="ui-checkbox-toggle">Checkbox control</Label>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <Label htmlFor="ui-switch-toggle">Switch</Label>
                    <Switch
                      id="ui-switch-toggle"
                      checked={switchEnabled}
                      onCheckedChange={setSwitchEnabled}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Radio Group</Label>
                  <RadioGroup
                    value={radioValue}
                    onValueChange={setRadioValue}
                    className="flex flex-wrap gap-4"
                  >
                    <div className="flex items-center gap-2">
                      <RadioGroupItem value="light" id="radio-light" />
                      <Label htmlFor="radio-light">Light Token</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <RadioGroupItem value="dark" id="radio-dark" />
                      <Label htmlFor="radio-dark">Dark Token</Label>
                    </div>
                  </RadioGroup>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <Modal open={isModalOpen} onOpenChange={setIsModalOpen}>
                    <ModalTrigger asChild>
                      <Button type="button" variant="outline">
                        Open Modal
                      </Button>
                    </ModalTrigger>
                    <ModalContent>
                      <ModalHeader>
                        <ModalTitle>Reusable Modal Surface</ModalTitle>
                        <ModalDescription>
                          Demonstrates standard header, body, and footer alignment across viewports.
                        </ModalDescription>
                      </ModalHeader>
                      <ModalFooter>
                        <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
                          Close
                        </Button>
                      </ModalFooter>
                    </ModalContent>
                  </Modal>

                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setIsConfirmOpen(true)}
                  >
                    Open Confirmation Dialog
                  </Button>

                  <ConfirmationDialog
                    open={isConfirmOpen}
                    onOpenChange={setIsConfirmOpen}
                    title="Confirm UI Action"
                    description="Confirmation dialog handles destructive or high-impact user prompts."
                    confirmLabel="Acknowledge"
                    variant="destructive"
                    onConfirm={() => toast.success("Confirmation acknowledged")}
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="data" className="space-y-4">
          <FilterPanel activeFilterCount={activeFilterCount} onReset={resetFilters}>
            <div className="sm:col-span-2">
              <Label htmlFor="catalog-search" className="sr-only">
                Search components
              </Label>
              <SearchInput
                id="catalog-search"
                value={searchQuery}
                onValueChange={(value) => {
                  setSearchQuery(value);
                  setCurrentPage(1);
                }}
                placeholder="Search UI primitives..."
              />
            </div>

            <div>
              <Label htmlFor="catalog-category" className="sr-only">
                Filter by category
              </Label>
              <Select
                id="catalog-category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setCurrentPage(1);
                }}
                options={[
                  { value: "all", label: "All Categories" },
                  { value: "Primitives", label: "Primitives" },
                  { value: "Forms", label: "Forms" },
                  { value: "Overlay", label: "Overlay" },
                  { value: "Data & Feedback", label: "Data & Feedback" },
                ]}
              />
            </div>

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
          </FilterPanel>

          <DataTable
            data={paginatedCatalog}
            columns={columns}
            getRowKey={(row) => row.id}
            isLoading={previewState === "loading"}
            errorMessage={
              previewState === "error"
                ? "Simulated error banner preview for DataTable verification."
                : null
            }
            onRetry={() => setPreviewState("data")}
            emptyTitle="No UI entries shown"
            emptyDescription="Switch state back to Data or reset filters to inspect the catalog."
          />

          <Pagination
            currentPage={currentPage}
            totalItems={previewState === "empty" ? 0 : filteredCatalog.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
          />

          <ErrorState
            title="Standalone ErrorState Component"
            description="Standard error feedback block available for async screens."
            onRetry={() => toast.info("Retry handler invoked")}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
};
