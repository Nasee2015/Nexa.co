import * as React from "react";
import { Download, FileSpreadsheet, Lock, ShieldAlert, Upload, Users } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  ConfirmationAlert,
  DataTable,
  ErrorMessage,
  ProgressIndicator,
  Select,
  StatusBadge,
  SuccessMessage,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  type DataTableColumn,
} from "@/components";
import { toast } from "@/hooks";
import { executeWaytoneBatchImport } from "@/services";
import { CUSTOM_SOURCE_VALUE, LeadSourceSelectField } from "./LeadSourceSelectField";
import type {
  CrmAdmissionPhoneReference,
  CrmBatchImportResult,
  CrmEmployeeOption,
  CrmEvaluatedImportRow,
  CrmImportColumnMapping,
  CrmLeadRecord,
  CrmLeadSource,
  CrmMappableFieldKey,
  CrmRoleKey,
  StaffAccountRecord,
} from "@/types";
import {
  autoSuggestColumnMapping,
  buildImportErrorCsv,
  buildLeadImportTemplateCsv,
  buildLeadImportTemplateXlsx,
  collectAdmissionPhoneReferences,
  CRM_IMPORT_TARGET_FIELDS,
  CRM_TEMPLATE_HEADERS,
  CRM_TEMPLATE_SAMPLE_ILLUSTRATION,
  evaluateImportRows,
  hasCrmPermission,
  normalizeErrorMessage,
  parseSpreadsheetFile,
  resolveDefaultDirectContactSourceValue,
} from "@/utils";

export interface LeadBulkImportWizardProps {
  companyId: string | null;
  isAuthenticated?: boolean;
  roleKey: CrmRoleKey;
  existingLeads: readonly CrmLeadRecord[];
  existingAdmissionPhones?: readonly CrmAdmissionPhoneReference[];
  sources: readonly CrmLeadSource[];
  employees: readonly CrmEmployeeOption[];
  staffDirectory?: readonly StaffAccountRecord[];
  courses: readonly string[];
  onImportCompleted: () => void;
}

type ImportStep = 1 | 2 | 3 | 4;

const STEP_LABELS: Array<{ step: ImportStep; label: string }> = [
  { step: 1, label: "Step 1: Upload Excel / CSV" },
  { step: 2, label: "Step 2: Preview Records" },
  { step: 3, label: "Step 3: Validate & Review Duplicates" },
  { step: 4, label: "Step 4: Confirm & Import" },
];

export const LeadBulkImportWizard: React.FC<LeadBulkImportWizardProps> = ({
  companyId,
  isAuthenticated = false,
  roleKey,
  existingLeads,
  existingAdmissionPhones,
  sources,
  employees,
  staffDirectory,
  courses,
  onImportCompleted,
}) => {
  const canImport = hasCrmPermission(roleKey, "import_leads") || !isAuthenticated;

  const [step, setStep] = React.useState<ImportStep>(1);
  const [fileName, setFileName] = React.useState("");
  const [fileType, setFileType] = React.useState<"csv" | "xlsx">("xlsx");
  const [idempotencyKey, setIdempotencyKey] = React.useState("");
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [rawRows, setRawRows] = React.useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = React.useState<CrmImportColumnMapping>({});
  const [showMappingEditor, setShowMappingEditor] = React.useState(false);
  const [defaultSourceId, setDefaultSourceId] = React.useState("");
  const [defaultCustomSourceName, setDefaultCustomSourceName] = React.useState("");
  const defaultDirectSource = React.useMemo(
    () => resolveDefaultDirectContactSourceValue(sources),
    [sources],
  );
  const effectiveDefaultSourceId = defaultSourceId || defaultDirectSource;
  const [grabAccessMode, setGrabAccessMode] = React.useState<"all" | "selected">("all");
  const [allowedGrabCounsellorIds, setAllowedGrabCounsellorIds] = React.useState<string[]>([]);
  const [evaluatedRows, setEvaluatedRows] = React.useState<CrmEvaluatedImportRow[]>([]);
  const [importResult, setImportResult] = React.useState<CrmBatchImportResult | null>(null);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [isImporting, setIsImporting] = React.useState(false);

  const counsellorChoices = React.useMemo(() => {
    if (staffDirectory && staffDirectory.length > 0) {
      return staffDirectory
        .filter((s) => s.accountStatus === "active" && s.role === "academic_counsellor")
        .map((s) => ({ userId: s.userId, fullName: s.fullName }))
        .sort((a, b) => a.fullName.localeCompare(b.fullName));
    }
    return employees
      .filter((e) => !e.designation.toLowerCase().includes("mentor"))
      .map((e) => ({ userId: e.userId, fullName: e.fullName }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [employees, staffDirectory]);

  const toggleAllowedCounsellor = (userId: string) => {
    setAllowedGrabCounsellorIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const resetWizard = () => {
    setStep(1);
    setFileName("");
    setIdempotencyKey("");
    setHeaders([]);
    setRawRows([]);
    setMapping({});
    setShowMappingEditor(false);
    setDefaultSourceId("");
    setDefaultCustomSourceName("");
    setGrabAccessMode("all");
    setAllowedGrabCounsellorIds([]);
    setEvaluatedRows([]);
    setImportResult(null);
    setParseError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDownloadBlankTemplate = () => {
    const bytes = buildLeadImportTemplateXlsx({ includeSampleRow: false });
    const arrayBuffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(arrayBuffer).set(bytes);
    const blob = new Blob([arrayBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "waytone-crm-blank-lead-template.xlsx";
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded blank Waytone CRM Excel template");
  };

  const handleDownloadSampleCsv = () => {
    const csv = buildLeadImportTemplateCsv({ includeSampleRow: true });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "waytone-crm-sample-leads.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded Waytone CRM sample CSV template");
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    setParseError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setParseError(
          "Uploaded file has no data rows. Blank templates must include at least one row with a Phone Number.",
        );
        return;
      }
      setFileName(file.name);
      setFileType(parsed.fileType);
      setIdempotencyKey(parsed.idempotencyKey);
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setMapping(autoSuggestColumnMapping(parsed.headers));
      setEvaluatedRows([]);
      setImportResult(null);
      setStep(2);
    } catch (err) {
      setParseError(normalizeErrorMessage(err, "Unable to parse uploaded spreadsheet."));
    }
  };

  const runValidation = () => {
    const phoneMapped = Object.values(mapping).includes("primaryPhone");
    if (!phoneMapped) {
      setParseError(
        "Map at least one column to Phone Number (the only mandatory field) before validating.",
      );
      return;
    }
    setParseError(null);
    const resolvedAdmissionRefs =
      existingAdmissionPhones && existingAdmissionPhones.length > 0
        ? existingAdmissionPhones
        : collectAdmissionPhoneReferences({ leads: existingLeads });
    const evaluated = evaluateImportRows({
      rows: rawRows,
      mapping,
      existingLeads,
      existingAdmissionPhones: resolvedAdmissionRefs,
      knownCourses: courses,
      knownEmployees: employees,
    });
    setEvaluatedRows(evaluated);
    setStep(3);
  };

  const toggleDuplicateDecision = (rowNumber: number) => {
    setEvaluatedRows((prev) =>
      prev.map((row) =>
        row.rowNumber === rowNumber
          ? {
              ...row,
              duplicateResolution:
                row.duplicateResolution === "skip"
                  ? "import_as_new_enquiry"
                  : "skip",
            }
          : row,
      ),
    );
  };

  const setAllDuplicateDecisions = (
    decision: "import_as_new_enquiry" | "skip",
  ) => {
    setEvaluatedRows((prev) =>
      prev.map((row) =>
        row.bucket === "duplicate" ? { ...row, duplicateResolution: decision } : row,
      ),
    );
  };

  const totalRecords = evaluatedRows.length;
  const validRowsList = evaluatedRows.filter((r) => r.bucket === "new");
  const duplicateRowsList = evaluatedRows.filter((r) => r.bucket === "duplicate");
  const alreadyAdmittedDuplicateCount = duplicateRowsList.filter((r) =>
    r.existingDuplicateMatches.some(
      (m) => m.matchSource === "already_admission" || m.matchSource === "current_student",
    ),
  ).length;
  const invalidRowsList = evaluatedRows.filter((r) => r.bucket === "invalid");
  const confirmedDuplicateImports = duplicateRowsList.filter(
    (r) => r.duplicateResolution === "import_as_new_enquiry",
  ).length;
  const readyToImportCount = validRowsList.length + confirmedDuplicateImports;

  const handleConfirmImport = async () => {
    if (isImporting) return;
    if (!companyId) {
      setParseError(
        "Live Supabase authentication and company workspace are required before importing records into the database.",
      );
      return;
    }
    if (effectiveDefaultSourceId === CUSTOM_SOURCE_VALUE && !defaultCustomSourceName.trim()) {
      setParseError("Please enter the custom Lead Source name or choose another source option.");
      return;
    }
    if (grabAccessMode === "selected" && allowedGrabCounsellorIds.length === 0) {
      setParseError(
        "Please select at least one Academic Counsellor for Grab Data access, or switch to All Academic Counsellors.",
      );
      return;
    }
    setIsImporting(true);
    setParseError(null);
    try {
      const result = await executeWaytoneBatchImport({
        companyId,
        roleKey,
        fileName,
        fileType,
        idempotencyKey,
        mapping,
        rows: evaluatedRows,
        sources,
        employees,
        defaultSourceId: effectiveDefaultSourceId,
        defaultCustomSourceName,
        allowedGrabCounsellorIds:
          grabAccessMode === "selected" ? allowedGrabCounsellorIds : [],
      });
      setImportResult(result);
      if (result.duplicateRetryBlocked) {
        toast.info(
          "This file was already imported; duplicate file retry was safely prevented.",
        );
      } else {
        toast.success(`Bulk import complete: ${result.importedCount} leads saved`);
        onImportCompleted();
      }
    } catch (err) {
      setParseError(normalizeErrorMessage(err, "Batch import failed."));
    } finally {
      setIsImporting(false);
    }
  };

  const handleDownloadErrors = () => {
    const rowsForCsv =
      importResult && importResult.errorRows.length > 0
        ? importResult.errorRows
        : invalidRowsList.map((row) => ({
            rowNumber: row.rowNumber,
            reason: row.validationErrors.join(" "),
            raw: row.raw,
          }));

    if (rowsForCsv.length === 0) {
      return;
    }

    const csv = buildImportErrorCsv(rowsForCsv);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${fileName.replace(/\.[^.]+$/, "") || "waytone-crm"}-error-report.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const previewRows = React.useMemo(
    () => rawRows.map((raw, index) => ({ rowNumber: index + 2, raw })),
    [rawRows],
  );

  const previewColumns: DataTableColumn<{ rowNumber: number; raw: Record<string, string> }>[] = [
    {
      key: "rowNumber",
      header: "Row #",
      cell: (item) => <span className="font-mono text-xs">{item.rowNumber}</span>,
    },
    ...headers.map((header) => ({
      key: header,
      header,
      cell: (item: { rowNumber: number; raw: Record<string, string> }) =>
        item.raw[header] || "—",
    })),
  ];

  const validationColumns: DataTableColumn<CrmEvaluatedImportRow>[] = [
    {
      key: "rowNumber",
      header: "Row #",
      cell: (row) => <span className="font-mono text-xs">{row.rowNumber}</span>,
    },
    {
      key: "phone",
      header: "Normalized Phone",
      cell: (row) => (
        <span className="font-mono text-xs text-foreground">
          {row.mapped.primaryPhone || "—"}
        </span>
      ),
    },
    {
      key: "parentName",
      header: "Parent Name",
      cell: (row) => row.mapped.parentName || "Optional",
    },
    {
      key: "studentName",
      header: "Student Name",
      cell: (row) => row.mapped.studentName || "Optional",
    },
    {
      key: "courseInterested",
      header: "Interested Course",
      cell: (row) => row.mapped.courseInterested || "Optional",
    },
    {
      key: "status",
      header: "Validation Status",
      cell: (row) => (
        <StatusBadge
          status={
            row.bucket === "new"
              ? "active"
              : row.bucket === "duplicate"
                ? "pending"
                : "error"
          }
          label={
            row.bucket === "new"
              ? "Valid"
              : row.bucket === "duplicate"
                ? "Duplicate"
                : "Invalid"
          }
        />
      ),
    },
    {
      key: "reason",
      header: "Details",
      cell: (row) => {
        if (row.bucket === "invalid") {
          return (
            <span className="text-xs font-medium text-destructive">
              Row {row.rowNumber}: {row.validationErrors.join(" ")}
            </span>
          );
        }
        if (row.bucket === "duplicate") {
          const firstMatch = row.existingDuplicateMatches[0];
          const isAdmissionMatch =
            firstMatch?.matchSource === "already_admission" ||
            firstMatch?.matchSource === "current_student";
          return (
            <div className="flex flex-wrap items-center gap-2">
              {isAdmissionMatch ? (
                <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
                  Already Admission
                </Badge>
              ) : null}
              <span className="text-xs text-muted-foreground">
                {row.inFileDuplicateOfRow
                  ? `Matches uploaded row #${row.inFileDuplicateOfRow}`
                  : isAdmissionMatch
                    ? `${firstMatch.matchReason} — "${firstMatch.leadName}"`
                    : `Matches existing lead "${firstMatch?.leadName ?? ""}"`}
              </span>
              <Button
                type="button"
                size="sm"
                variant={row.duplicateResolution === "import_as_new_enquiry" ? "default" : "outline"}
                onClick={() => toggleDuplicateDecision(row.rowNumber)}
                className="h-7 text-[11px]"
              >
                {row.duplicateResolution === "skip"
                  ? "Confirm Import"
                  : "Confirmed (Click to Skip)"}
              </Button>
            </div>
          );
        }
        return <span className="text-xs text-success">Ready to import</span>;
      },
    },
  ];

  if (!canImport) {
    return (
      <ConfirmationAlert
        tone="warning"
        title="Bulk Import Restricted"
        description="Bulk Excel/CSV lead imports require Company CEO, Super Admin, or CRM Manager permissions."
      />
    );
  }

  return (
    <Card className="border-border bg-card shadow-none">
      <CardHeader className="border-b border-border/80 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Waytone Bulk Lead Import</CardTitle>
            <CardDescription>
              Phone Number is the only required field; all other student and enquiry columns are optional.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadBlankTemplate}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Blank Excel Template (.xlsx)
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadSampleCsv}
              className="gap-1.5"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download Sample CSV (.csv)
            </Button>
            {step > 1 ? (
              <Button type="button" variant="outline" size="sm" onClick={resetWizard}>
                Start Over
              </Button>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {STEP_LABELS.map((item) => (
            <Badge
              key={item.step}
              variant={step === item.step ? "default" : step > item.step ? "info" : "outline"}
            >
              {item.label}
            </Badge>
          ))}
        </div>
        <ProgressIndicator value={(step / 4) * 100} className="mt-2" />
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {parseError ? <ErrorMessage message={parseError} /> : null}

        {/* STEP 1: Upload Excel / CSV + Template Format Illustration */}
        {step === 1 ? (
          <div className="space-y-5">
            <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-secondary/70 px-6 py-10 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card text-primary">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-base font-semibold text-foreground">
                Upload Excel (.xlsx) or CSV (.csv) File
              </h3>
              <p className="mt-1 max-w-lg text-xs text-muted-foreground">
                Only valid Indian mobile numbers (10 digits starting with 6–9, with optional +91 or 91 prefix) are mandatory.
              </p>
              <input
                ref={fileInputRef}
                id="crm-bulk-import-input"
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(event) => {
                  void handleFileChange(event.target.files?.[0]);
                }}
                className="sr-only"
              />
              <Button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-4 gap-1.5"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Select .xlsx or .csv File
              </Button>
            </div>

            <div className="space-y-2 rounded-lg border border-border bg-secondary/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-foreground">
                  Template Illustration (Reference Only — Download Blank Template Above)
                </p>
                <Badge variant="info">Phone Number Mandatory</Badge>
              </div>
              <div className="overflow-x-auto rounded-md border border-border bg-card">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {CRM_TEMPLATE_HEADERS.map((col, idx) => (
                        <TableHead key={col}>
                          {col}
                          {idx === 0 ? <span className="ml-1 text-destructive">*</span> : null}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      {CRM_TEMPLATE_SAMPLE_ILLUSTRATION.map((val, idx) => (
                        <TableCell key={idx} className="text-xs text-muted-foreground">
                          {val}
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableBody>
                </Table>
              </div>
            </div>
          </div>
        ) : null}

        {/* STEP 2: Preview Uploaded Records (+ optional Column Mapping adjustment) */}
        {step === 2 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/60 px-4 py-3 text-sm">
              <span>
                Uploaded <strong>{fileName}</strong> · <strong>{rawRows.length}</strong> records detected
              </span>
              <div className="flex items-center gap-2">
                <Badge variant="info">{fileType.toUpperCase()}</Badge>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowMappingEditor((prev) => !prev)}
                >
                  {showMappingEditor ? "Hide Column Mapping" : "Adjust Column Mapping"}
                </Button>
              </div>
            </div>

            {showMappingEditor ? (
              <div className="grid gap-3 rounded-lg border border-border bg-secondary/40 p-4 md:grid-cols-2">
                {headers.map((header) => (
                  <div
                    key={header}
                    className="flex items-center justify-between gap-3 rounded-md border border-border bg-card p-2.5"
                  >
                    <span className="truncate text-xs font-medium text-foreground">{header}</span>
                    <Select
                      aria-label={`Map column ${header}`}
                      value={mapping[header] ?? ""}
                      onChange={(event) =>
                        setMapping((prev) => ({
                          ...prev,
                          [header]: event.target.value as CrmMappableFieldKey | "",
                        }))
                      }
                      options={[
                        { value: "", label: "Ignore Column" },
                        ...CRM_IMPORT_TARGET_FIELDS.map((field) => ({
                          value: field.key,
                          label: field.required ? `${field.label} *` : field.label,
                        })),
                      ]}
                      className="w-48 shrink-0"
                    />
                  </div>
                ))}
              </div>
            ) : null}

            <DataTable
              data={previewRows}
              columns={previewColumns}
              getRowKey={(item) => String(item.rowNumber)}
              pageSize={6}
            />

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button type="button" onClick={runValidation}>
                Validate Records
              </Button>
            </div>
          </div>
        ) : null}

        {/* STEP 3: Validate Records & Review Duplicates */}
        {step === 3 ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <Card>
                <CardContent className="p-3.5">
                  <p className="text-xs text-muted-foreground">Total Records</p>
                  <p className="text-2xl font-bold text-foreground">{totalRecords}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <p className="text-xs text-muted-foreground">Valid Records</p>
                  <p className="text-2xl font-bold text-success">{validRowsList.length}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <p className="text-xs text-muted-foreground">Invalid Records</p>
                  <p className="text-2xl font-bold text-destructive">{invalidRowsList.length}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <p className="text-xs text-muted-foreground">Duplicate Records</p>
                  <p className="text-2xl font-bold text-warning">{duplicateRowsList.length}</p>
                </CardContent>
              </Card>
              <Card className="col-span-2 sm:col-span-1 border-primary/30 bg-secondary/60">
                <CardContent className="p-3.5">
                  <p className="text-xs font-medium text-primary">Ready to Import</p>
                  <p className="text-2xl font-bold text-primary">{readyToImportCount}</p>
                </CardContent>
              </Card>
            </div>

            {duplicateRowsList.length > 0 ? (
              <div className="flex flex-col gap-3 rounded-lg border border-warning/30 bg-warning/10 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-foreground">
                    {duplicateRowsList.length} Duplicate Phone Record(s) Detected
                    {alreadyAdmittedDuplicateCount > 0
                      ? ` (${alreadyAdmittedDuplicateCount} Already Admission / Current Student)`
                      : ""}
                  </p>
                  <p className="text-muted-foreground">
                    Matching numbers from existing leads and Already Admission / Current Students are flagged and removed/skipped by default so admitted students are not called again.
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setAllDuplicateDecisions("skip")}
                  >
                    Skip All Duplicates
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setAllDuplicateDecisions("import_as_new_enquiry")}
                  >
                    Confirm All Duplicates
                  </Button>
                </div>
              </div>
            ) : null}

            <DataTable
              data={evaluatedRows}
              columns={validationColumns}
              getRowKey={(row) => String(row.rowNumber)}
              pageSize={8}
            />

            <div className="flex flex-wrap justify-between gap-2">
              {invalidRowsList.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDownloadErrors}
                  className="gap-1.5"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download Invalid Rows CSV
                </Button>
              ) : (
                <div />
              )}

              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={() => setStep(2)}>
                  Back to Preview
                </Button>
                <Button type="button" onClick={() => setStep(4)}>
                  Continue to Confirm & Import ({readyToImportCount})
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {/* STEP 4: Confirm & Import + Final Results */}
        {step === 4 ? (
          <div className="space-y-4">
            {!importResult ? (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <Card>
                    <CardContent className="p-3.5">
                      <p className="text-xs text-muted-foreground">Total Records</p>
                      <p className="text-xl font-bold text-foreground">{totalRecords}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-3.5">
                      <p className="text-xs text-muted-foreground">Valid Records</p>
                      <p className="text-xl font-bold text-success">{validRowsList.length}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-3.5">
                      <p className="text-xs text-muted-foreground">Invalid Records</p>
                      <p className="text-xl font-bold text-destructive">{invalidRowsList.length}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-3.5">
                      <p className="text-xs text-muted-foreground">Duplicate Records</p>
                      <p className="text-xl font-bold text-warning">{duplicateRowsList.length}</p>
                    </CardContent>
                  </Card>
                  <Card className="col-span-2 sm:col-span-1 border-primary/30 bg-secondary/60">
                    <CardContent className="p-3.5">
                      <p className="text-xs font-medium text-primary">Ready to Import</p>
                      <p className="text-xl font-bold text-primary">{readyToImportCount}</p>
                    </CardContent>
                  </Card>
                </div>

                <Card>
                  <CardContent className="space-y-3 p-4">
                    <LeadSourceSelectField
                      id="bulk-import-default-source"
                      label="Default Lead Source for Imported Batch (Optional)"
                      companyId={companyId}
                      value={effectiveDefaultSourceId}
                      customSourceName={defaultCustomSourceName}
                      sources={sources}
                      onSourceChange={setDefaultSourceId}
                      onCustomSourceNameChange={setDefaultCustomSourceName}
                      placeholder="Use spreadsheet Lead Source column or pick fallback..."
                    />
                    <p className="text-xs text-muted-foreground">
                      Spreadsheet rows with their own Lead Source keep or create that source automatically; Lead Cost is not collected during import.
                    </p>

                    <div className="space-y-2.5 border-t border-border pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                            <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                            Grab Data Access Control
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Choose whether all Academic Counsellors can grab these leads or restrict them to selected counsellors. You can also lock sources or update permissions anytime under CRM → Data Sources.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setGrabAccessMode("all")}
                            className={
                              grabAccessMode === "all"
                                ? "inline-flex items-center gap-1 rounded-md border border-primary bg-primary px-2.5 py-1 text-xs font-semibold text-white"
                                : "inline-flex items-center gap-1 rounded-md border border-border bg-white px-2.5 py-1 text-xs font-medium text-foreground hover:bg-secondary/60"
                            }
                          >
                            <Users className="h-3.5 w-3.5" aria-hidden="true" />
                            All Academic Counsellors
                          </button>
                          <button
                            type="button"
                            onClick={() => setGrabAccessMode("selected")}
                            className={
                              grabAccessMode === "selected"
                                ? "inline-flex items-center gap-1 rounded-md border border-primary bg-primary px-2.5 py-1 text-xs font-semibold text-white"
                                : "inline-flex items-center gap-1 rounded-md border border-border bg-white px-2.5 py-1 text-xs font-medium text-foreground hover:bg-secondary/60"
                            }
                          >
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            Selected Counsellors Only
                          </button>
                        </div>
                      </div>

                      {grabAccessMode === "selected" ? (
                        <div className="rounded-lg border border-primary/25 bg-blue-50/40 p-3">
                          {counsellorChoices.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                              No active Academic Counsellors found in directory.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {counsellorChoices.map((c) => {
                                const checked = allowedGrabCounsellorIds.includes(c.userId);
                                return (
                                  <label
                                    key={c.userId}
                                    className={
                                      checked
                                        ? "inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-primary bg-white px-2.5 py-1 text-xs font-semibold text-primary shadow-2xs"
                                        : "inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-white px-2.5 py-1 text-xs font-medium text-foreground hover:bg-secondary/60"
                                    }
                                  >
                                    <Checkbox
                                      checked={checked}
                                      onCheckedChange={() => toggleAllowedCounsellor(c.userId)}
                                    />
                                    <span>{c.fullName}</span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                          <p className="mt-2 text-[11px] font-medium text-primary">
                            {allowedGrabCounsellorIds.length > 0
                              ? `${allowedGrabCounsellorIds.length} counsellor(s) granted access · Other counsellors will see this batch Locked (🔒).`
                              : "Select at least 1 Academic Counsellor above to grant grab access."}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>

                <ConfirmationAlert
                  tone="info"
                  title="Default Settings Applied on Import"
                  description="All imported leads default to Stage/Status: New Enquiry, Assign Staff: Unassigned, Created Date: Current Date, preserving optional fields and normalized phone numbers."
                />

                {!companyId ? (
                  <ConfirmationAlert
                    tone="warning"
                    title="Live Database Session Required"
                    description="Authenticate with an authorized Supabase CRM account after deploying migrations to persist imported leads."
                  />
                ) : null}

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setStep(3)}>
                    Back to Validation
                  </Button>
                  <Button
                    type="button"
                    disabled={isImporting || readyToImportCount === 0}
                    onClick={() => {
                      void handleConfirmImport();
                    }}
                  >
                    {isImporting
                      ? "Processing Batches..."
                      : `Confirm & Import ${readyToImportCount} Leads`}
                  </Button>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                {importResult.duplicateRetryBlocked ? (
                  <ConfirmationAlert
                    tone="warning"
                    title="Duplicate Import Retry Prevented"
                    description="This exact file was already imported under this idempotency key."
                    action={<ShieldAlert className="h-4 w-4 text-warning" />}
                  />
                ) : (
                  <SuccessMessage
                    title="Bulk Lead Import Finished"
                    message={`Batch job ${importResult.jobId ?? ""} processed ${importResult.totalRows} total records cleanly.`}
                  />
                )}

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <Card>
                    <CardContent className="p-3.5">
                      <p className="text-xs text-muted-foreground">Successfully Imported</p>
                      <p className="text-2xl font-bold text-success">{importResult.importedCount}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-3.5">
                      <p className="text-xs text-muted-foreground">Skipped</p>
                      <p className="text-2xl font-bold text-foreground">{importResult.skippedCount}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-3.5">
                      <p className="text-xs text-muted-foreground">Failed</p>
                      <p className="text-2xl font-bold text-destructive">{importResult.failedCount}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="p-3.5">
                      <p className="text-xs text-muted-foreground">Duplicate Records</p>
                      <p className="text-2xl font-bold text-warning">{importResult.duplicateCount}</p>
                    </CardContent>
                  </Card>
                </div>

                {importResult.errorRows.length > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleDownloadErrors}
                    className="gap-1.5"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download Error Report CSV ({importResult.errorRows.length} rows)
                  </Button>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};
