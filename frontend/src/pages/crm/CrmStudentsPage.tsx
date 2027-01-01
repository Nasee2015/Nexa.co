import * as React from "react";
import {
  CheckCircle2,
  Download,
  GraduationCap,
  Receipt,
  ShieldCheck,
  Upload,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  ErrorState,
  LoadingState,
  SearchInput,
  type DataTableColumn,
} from "@/components";
import { toast, useCrmWorkspace } from "@/hooks";
import {
  AdmissionInvoiceModal,
  BulkAdmissionUploadModal,
  CrmHeaderBar,
} from "@/modules/crm";
import { fetchCrmAdmissionRecords, fetchCurrentInstituteStudents } from "@/services";
import type {
  CrmAdmissionRecord,
  CrmCurrentStudentRecord,
  CrmUnifiedStudentEntry,
} from "@/types";
import {
  buildCsvDocument,
  buildUnifiedStudentDirectory,
  collectAdmissionPhoneReferences,
  formatCurrencyINR,
  formatDate,
  formatPhoneNumber,
  type AdmissionInvoiceData,
} from "@/utils";

type StudentsTabKey =
  | "all"
  | "new_admission"
  | "already_admission"
  | "current_students";

export const CrmStudentsPage: React.FC = () => {
  const { workspace, isLoading, error, refresh } = useCrmWorkspace();
  const [activeTab, setActiveTab] = React.useState<StudentsTabKey>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [currentStudents, setCurrentStudents] = React.useState<CrmCurrentStudentRecord[]>([]);
  const [admissionRecords, setAdmissionRecords] = React.useState<CrmAdmissionRecord[]>([]);
  const [extrasNonce, setExtrasNonce] = React.useState(0);
  const [isBulkUploadOpen, setIsBulkUploadOpen] = React.useState(false);
  const [selectedInvoice, setSelectedInvoice] = React.useState<AdmissionInvoiceData | null>(null);

  React.useEffect(() => {
    if (!workspace.companyId) return;
    let active = true;
    void Promise.all([
      fetchCurrentInstituteStudents(workspace.companyId),
      fetchCrmAdmissionRecords(workspace.companyId, workspace.employees),
    ]).then(([students, admissions]) => {
      if (!active) return;
      setCurrentStudents(students);
      setAdmissionRecords(admissions);
    });
    return () => {
      active = false;
    };
  }, [extrasNonce, workspace.companyId, workspace.employees]);

  const handleRefreshAll = () => {
    refresh();
    setExtrasNonce((prev) => prev + 1);
  };

  const unifiedStudents = React.useMemo(
    () =>
      buildUnifiedStudentDirectory({
        leads: workspace.leads,
        admissionRecords,
        currentStudents,
      }),
    [admissionRecords, currentStudents, workspace.leads],
  );

  const existingAdmissionPhones = React.useMemo(
    () =>
      collectAdmissionPhoneReferences({
        leads: workspace.leads,
        currentStudents,
        admissionRecords,
      }),
    [admissionRecords, currentStudents, workspace.leads],
  );

  const newAdmissionStudents = React.useMemo(
    () => unifiedStudents.filter((s) => s.kind === "new_admission"),
    [unifiedStudents],
  );

  const alreadyAdmissionStudents = React.useMemo(
    () =>
      unifiedStudents.filter(
        (s) => s.kind === "already_admission" || s.kind === "current_student",
      ),
    [unifiedStudents],
  );

  const currentStudentsDataList = React.useMemo(
    () => unifiedStudents.filter((s) => s.kind === "current_student"),
    [unifiedStudents],
  );

  const totalFeesCollected = React.useMemo(
    () => newAdmissionStudents.reduce((sum, s) => sum + s.feesPaid, 0),
    [newAdmissionStudents],
  );

  const protectedUniquePhoneCount = React.useMemo(() => {
    const unique = new Set(
      existingAdmissionPhones.map((ref) => ref.phone).filter(Boolean),
    );
    return unique.size;
  }, [existingAdmissionPhones]);

  const tabStudents = React.useMemo(() => {
    if (activeTab === "new_admission") return newAdmissionStudents;
    if (activeTab === "already_admission") return alreadyAdmissionStudents;
    if (activeTab === "current_students") return currentStudentsDataList;
    return unifiedStudents;
  }, [
    activeTab,
    alreadyAdmissionStudents,
    currentStudentsDataList,
    newAdmissionStudents,
    unifiedStudents,
  ]);

  const filteredStudents = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tabStudents;
    return tabStudents.filter((item) =>
      [
        item.studentName,
        item.parentName,
        item.phone,
        item.normalizedPhone,
        item.courseOrClass,
        item.counsellorName,
        item.notes,
        item.invoiceNumber ?? "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [searchQuery, tabStudents]);

  const handleExportStudentsCsv = () => {
    const headers = [
      "Category",
      "Student Name",
      "Parent Name",
      "Phone Number",
      "Course / Class",
      "Date",
      "Counsellor / Source",
      "Package Amount",
      "Discount Amount",
      "Fees Paid",
      "Balance Amount",
      "Invoice No",
      "Notes",
    ];
    const rows = filteredStudents.map((s) => [
      s.kind === "new_admission"
        ? "New Admission Won"
        : s.kind === "already_admission"
          ? "Already Admission Done"
          : "Current Student",
      s.studentName,
      s.parentName,
      s.phone,
      s.courseOrClass,
      s.admissionDate,
      s.counsellorName,
      s.kind === "new_admission" ? String(s.packageAmount) : "",
      s.kind === "new_admission" ? String(s.discountAmount) : "",
      s.kind === "new_admission" ? String(s.feesPaid) : "",
      s.kind === "new_admission" ? String(s.balanceAmount) : "",
      s.invoiceNumber ?? "",
      s.notes,
    ]);
    const csv = buildCsvDocument(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `waytone-students-${activeTab}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filteredStudents.length} student record(s) to CSV`);
  };

  const handleOpenInvoice = (entry: CrmUnifiedStudentEntry) => {
    setSelectedInvoice({
      invoiceNumber: entry.invoiceNumber || `WTN-${entry.leadId?.slice(0, 6).toUpperCase() || "ADM"}`,
      admissionId: entry.admissionId,
      studentName: entry.studentName,
      phoneNumber: entry.phone,
      parentName: entry.parentName || undefined,
      packageName: entry.courseOrClass || "Course Admission",
      packageAmount: entry.packageAmount,
      discountAmount: entry.discountAmount,
      netPayableAmount: Math.max(0, entry.packageAmount - entry.discountAmount),
      feesPaid: entry.feesPaid,
      balanceAmount: entry.balanceAmount,
      paymentDate: entry.admissionDate,
      paymentMode: entry.paymentMode || "Cash",
      notes: entry.notes || undefined,
      counsellorName: entry.counsellorName || undefined,
    });
  };

  const columns: DataTableColumn<CrmUnifiedStudentEntry>[] = [
    {
      key: "student",
      header: "Student & Parent",
      cell: (row) => (
        <div>
          <p className="font-semibold text-foreground">{row.studentName}</p>
          {row.parentName && row.parentName !== row.studentName ? (
            <p className="text-xs text-muted-foreground">Parent: {row.parentName}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "phone",
      header: "Phone Number",
      cell: (row) => (
        <span className="font-mono text-xs font-medium text-foreground">
          {formatPhoneNumber(row.phone) || row.phone || "—"}
        </span>
      ),
    },
    {
      key: "category",
      header: "Student Type",
      cell: (row) => {
        if (row.kind === "new_admission") {
          return (
            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[11px]">
              New Admission Won
            </Badge>
          );
        }
        if (row.kind === "already_admission") {
          return (
            <Badge className="bg-teal-50 text-teal-700 border-teal-200 text-[11px]">
              Already Admission Done
            </Badge>
          );
        }
        return (
          <Badge className="bg-blue-50 text-primary border-primary/25 text-[11px]">
            Current Student
          </Badge>
        );
      },
    },
    {
      key: "courseOrClass",
      header: "Course / Class",
      cell: (row) => (
        <span className="text-xs text-foreground">{row.courseOrClass || "—"}</span>
      ),
    },
    {
      key: "counsellor",
      header: "Counsellor / Date",
      cell: (row) => (
        <div className="text-xs">
          <p className="font-medium text-foreground">{row.counsellorName || "—"}</p>
          <p className="text-muted-foreground">
            {row.admissionDate ? formatDate(row.admissionDate) : "—"}
          </p>
        </div>
      ),
    },
    {
      key: "feesAndActions",
      header: "Fee Details / Action",
      cell: (row) => {
        if (row.kind !== "new_admission") {
          return (
            <div className="flex flex-col gap-0.5 text-xs">
              <span className="inline-flex items-center gap-1 font-medium text-primary">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Auto-Blocked on New Lead Upload
              </span>
              {row.notes ? (
                <span className="max-w-[220px] truncate text-[11px] text-muted-foreground">
                  {row.notes}
                </span>
              ) : null}
            </div>
          );
        }

        if (!row.admissionId) {
          return (
            <span className="text-xs text-muted-foreground">
              Admission Won (Fee receipt pending)
            </span>
          );
        }

        return (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <p className="font-semibold text-emerald-700">
                Paid: {formatCurrencyINR(row.feesPaid)}
              </p>
              <p className="text-[11px] text-muted-foreground">
                Pkg: {formatCurrencyINR(row.packageAmount)}
                {row.discountAmount > 0 ? ` · Disc: ${formatCurrencyINR(row.discountAmount)}` : ""}
                {row.balanceAmount > 0 ? ` · Bal: ${formatCurrencyINR(row.balanceAmount)}` : ""}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1 text-[11px]"
              onClick={() => handleOpenInvoice(row)}
            >
              <Receipt className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Get Invoice
            </Button>
          </div>
        );
      },
    },
  ];

  const isInitialLoading =
    isLoading && unifiedStudents.length === 0 && !workspace.schemaReady;

  return (
    <div className="space-y-6">
      <CrmHeaderBar
        title="Students"
        description="View Already Admission Done students, New Admission Won students, and Current Students Data with bulk upload verification."
        breadcrumbLabel="Students"
        workspace={workspace}
        extraActions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportStudentsCsv}
              className="gap-1.5"
              disabled={filteredStudents.length === 0}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setIsBulkUploadOpen(true)}
              className="gap-1.5"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Upload Bulk Admission
            </Button>
          </>
        }
      />

      {error ? <ErrorState description={error} onRetry={handleRefreshAll} /> : null}
      {isInitialLoading ? <LoadingState label="Loading students directory..." rows={5} /> : null}

      {!isInitialLoading && !error ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card
              className={
                activeTab === "all"
                  ? "cursor-pointer border-primary bg-blue-50/40"
                  : "cursor-pointer hover:border-primary/40"
              }
              onClick={() => setActiveTab("all")}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">All Students</p>
                  <GraduationCap className="h-4 w-4 text-primary" aria-hidden="true" />
                </div>
                <p className="mt-1 text-2xl font-bold text-foreground">{unifiedStudents.length}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  New + Already + Current Students
                </p>
              </CardContent>
            </Card>

            <Card
              className={
                activeTab === "new_admission"
                  ? "cursor-pointer border-primary bg-blue-50/40"
                  : "cursor-pointer hover:border-primary/40"
              }
              onClick={() => setActiveTab("new_admission")}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">New Admission Won</p>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                </div>
                <p className="mt-1 text-2xl font-bold text-emerald-700">
                  {newAdmissionStudents.length}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Paid: {formatCurrencyINR(totalFeesCollected)}
                </p>
              </CardContent>
            </Card>

            <Card
              className={
                activeTab === "already_admission"
                  ? "cursor-pointer border-primary bg-blue-50/40"
                  : "cursor-pointer hover:border-primary/40"
              }
              onClick={() => setActiveTab("already_admission")}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">
                    Already Admission Students
                  </p>
                  <UserCheck className="h-4 w-4 text-teal-600" aria-hidden="true" />
                </div>
                <p className="mt-1 text-2xl font-bold text-teal-700">
                  {alreadyAdmissionStudents.length}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Excluded from counsellor calling &amp; targets
                </p>
              </CardContent>
            </Card>

            <Card
              className={
                activeTab === "current_students"
                  ? "cursor-pointer border-primary bg-blue-50/40"
                  : "cursor-pointer hover:border-primary/40"
              }
              onClick={() => setActiveTab("current_students")}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">
                    Current Students Data
                  </p>
                  <Users className="h-4 w-4 text-primary" aria-hidden="true" />
                </div>
                <p className="mt-1 text-2xl font-bold text-primary">
                  {currentStudentsDataList.length}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {protectedUniquePhoneCount} verified number(s) protected on new lead upload
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="border-b border-border/80 pb-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <CardTitle className="text-base">
                    {activeTab === "all"
                      ? "Complete Students Directory"
                      : activeTab === "new_admission"
                        ? "New Admission Won Students"
                        : activeTab === "already_admission"
                          ? "Already Admission Students"
                          : "Current Students Data"}
                  </CardTitle>
                  <CardDescription>
                    {activeTab === "current_students"
                      ? "Institute current batch students added via Upload Bulk Admission. Verified phone numbers are automatically flagged and skipped as duplicates during new lead uploads."
                      : "Unified student admissions directory separating New Admission Won from Already Admission Done and Current Students Data."}
                  </CardDescription>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={activeTab === "all" ? "default" : "outline"}
                    onClick={() => setActiveTab("all")}
                  >
                    All ({unifiedStudents.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeTab === "new_admission" ? "default" : "outline"}
                    onClick={() => setActiveTab("new_admission")}
                  >
                    New Admission Won ({newAdmissionStudents.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeTab === "already_admission" ? "default" : "outline"}
                    onClick={() => setActiveTab("already_admission")}
                  >
                    Already Admission ({alreadyAdmissionStudents.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={activeTab === "current_students" ? "default" : "outline"}
                    onClick={() => setActiveTab("current_students")}
                  >
                    Current Students Data ({currentStudentsDataList.length})
                  </Button>
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <SearchInput
                  value={searchQuery}
                  onValueChange={setSearchQuery}
                  placeholder="Search student name, parent, phone number, course, or invoice..."
                  containerClassName="sm:max-w-sm"
                />
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Badge className="gap-1 bg-primary/10 text-primary border-primary/20">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {protectedUniquePhoneCount} Admitted Phones Verified
                  </Badge>
                </div>
              </div>
            </CardHeader>

            <CardContent className="pt-4">
              <DataTable
                data={filteredStudents}
                columns={columns}
                getRowKey={(row) => row.key}
                pageSize={12}
                emptyTitle="No Student Records Found"
                emptyDescription={
                  activeTab === "current_students"
                    ? "Use 'Upload Bulk Admission' above to upload Current Students Data (.xlsx or .csv) and block duplicate numbers in future new lead uploads."
                    : "No students match the selected category or search query."
                }
              />
            </CardContent>
          </Card>
        </>
      ) : null}

      <BulkAdmissionUploadModal
        open={isBulkUploadOpen}
        onOpenChange={setIsBulkUploadOpen}
        companyId={workspace.companyId}
        existingLeads={workspace.leads}
        existingAdmissionPhones={existingAdmissionPhones}
        onUploadCompleted={handleRefreshAll}
      />

      <AdmissionInvoiceModal
        invoice={selectedInvoice}
        onOpenChange={(open) => {
          if (!open) setSelectedInvoice(null);
        }}
      />
    </div>
  );
};
