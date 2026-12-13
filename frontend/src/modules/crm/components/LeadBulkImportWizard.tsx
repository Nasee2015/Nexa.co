import * as React from "react";
import { Download, FileSpreadsheet, ShieldAlert, Upload } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmationAlert,
  DataTable,
  ErrorMessage,
  ProgressIndicator,
  Select,
  StatusBadge,
  SuccessMessage,
  type DataTableColumn,
} from "@/components";
import { toast } from "@/hooks";
import { executeWaytoneBatchImport } from "@/services";
import type {
  CrmBatchImportResult,
  CrmEmployeeOption,
  CrmEvaluatedImportRow,
  CrmImportColumnMapping,
  CrmLeadRecord,
  CrmLeadSource,
  CrmMappableFieldKey,
  CrmRoleKey,
} from "@/types";
import {
  autoSuggestColumnMapping,
  buildImportErrorCsv,
  CRM_IMPORT_TARGET_FIELDS,
  evaluateImportRows,
  hasCrmPermission,
  normalizeErrorMessage,
  parseSpreadsheetFile,
} from "@/utils";

export interface LeadBulkImportWizardProps {
  companyId: string | null;
  roleKey: CrmRoleKey;
  existingLeads: readonly CrmLeadRecord[];
  sources: readonly CrmLeadSource[];
  employees: readonly CrmEmployeeOption[];
  courses: readonly string[];
  onImportCompleted: () => void;
}

type ImportStep = 1 | 2 | 3 | 4 | 5 | 6;

const STEP_LABELS: Array<{ step: ImportStep; label: string }> = [
  { step: 1, label: "1. Upload File" },
  { step: 2, label: "2. Column Mapping" },
  { step: 3, label: "3. Data Validation" },
  { step: 4, label: "4. Duplicate Review" },
  { step: 5, label: "5. Confirm Import" },
  { step: 6, label: "6. Results" },
];

export const LeadBulkImportWizard: React.FC<LeadBulkImportWizardProps> = ({
  companyId,
  roleKey,
  existingLeads,
  sources,
  employees,
  courses,
  onImportCompleted,
}) => {
  const canImport = hasCrmPermission(roleKey, "import_leads");

  const [step, setStep] = React.useState<ImportStep>(1);
  const [fileName, setFileName] = React.useState("");
  const [fileType, setFileType] = React.useState<"csv" | "xlsx">("csv");
  const [idempotencyKey, setIdempotencyKey] = React.useState("");
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [rawRows, setRawRows] = React.useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = React.useState<CrmImportColumnMapping>({});
  const [evaluatedRows, setEvaluatedRows] = React.useState<CrmEvaluatedImportRow[]>([]);
  const [importResult, setImportResult] = React.useState<CrmBatchImportResult | null>(null);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [isImporting, setIsImporting] = React.useState(false);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const resetWizard = () => {
    setStep(1);
    setFileName("");
    setIdempotencyKey("");
    setHeaders([]);
    setRawRows([]);
    setMapping({});
    setEvaluatedRows([]);
    setImportResult(null);
    setParseError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) {
      return;
    }
    setParseError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        setParseError("Uploaded file contains no data rows.");
        return;
      }
      setFileName(file.name);
      setFileType(parsed.fileType);
      setIdempotencyKey(parsed.idempotencyKey);
      setHeaders(parsed.headers);
      setRawRows(parsed.rows);
      setMapping(autoSuggestColumnMapping(parsed.headers));
      setStep(2);
    } catch (err) {
      setParseError(normalizeErrorMessage(err, "Unable to parse uploaded spreadsheet."));
    }
  };

  const runValidationAndDuplicates = () => {
    const evaluated = evaluateImportRows({
      rows: rawRows,
      mapping,
      existingLeads,
      knownCourses: courses,
      knownEmployees: employees,
    });
    setEvaluatedRows(evaluated);
    setStep(3);
  };

  const toggleDuplicateResolution = (rowNumber: number) => {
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

  const newRowsCount = evaluatedRows.filter((r) => r.bucket === "new").length;
  const duplicateRowsList = evaluatedRows.filter((r) => r.bucket === "duplicate");
  const invalidRowsList = evaluatedRows.filter((r) => r.bucket === "invalid");
  const confirmedDuplicateImports = duplicateRowsList.filter(
    (r) => r.duplicateResolution === "import_as_new_enquiry",
  ).length;

  const handleConfirmImport = async () => {
    if (isImporting) return;
    if (!companyId) {
      setParseError(
        "Live Supabase workspace is required before saving imported rows.",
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
      });
      setImportResult(result);
      setStep(6);
      if (result.duplicateRetryBlocked) {
        toast.info("Identical import already completed; retry duplicate blocked safely");
      } else {
        toast.success(`Import complete: ${result.importedCount} leads created`);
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
    anchor.download = `${fileName.replace(/\.[^.]+$/, "") || "crm-import"}-errors.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const reviewColumns: DataTableColumn<CrmEvaluatedImportRow>[] = [
    {
      key: "rowNumber",
      header: "Row",
      cell: (row) => <span className="font-mono text-xs">#{row.rowNumber}</span>,
    },
    {
      key: "parentName",
      header: "Parent",
      cell: (row) => row.mapped.parentName || "—",
    },
    {
      key: "primaryPhone",
      header: "Phone",
      cell: (row) => row.mapped.primaryPhone || "—",
    },
    {
      key: "studentName",
      header: "Student",
      cell: (row) => row.mapped.studentName || "—",
    },
    {
      key: "courseInterested",
      header: "Course",
      cell: (row) => row.mapped.courseInterested || "—",
    },
    {
      key: "bucket",
      header: "Classification",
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
              ? "New Record"
              : row.bucket === "duplicate"
                ? "Possible Duplicate"
                : "Invalid"
          }
        />
      ),
    },
    {
      key: "details",
      header: "Notes / Decision",
      cell: (row) => {
        if (row.bucket === "invalid") {
          return (
            <span className="text-xs text-destructive">
              {row.validationErrors.join(" ")}
            </span>
          );
        }
        if (row.bucket === "duplicate") {
          return (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {row.inFileDuplicateOfRow
                  ? `Matches file row #${row.inFileDuplicateOfRow}`
                  : `Matches ${row.existingDuplicateMatches[0]?.leadName ?? "existing lead"}`}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => toggleDuplicateResolution(row.rowNumber)}
                className="h-7 text-[11px]"
              >
                {row.duplicateResolution === "skip"
                  ? "Include Anyway"
                  : "Will Import"}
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
        description="Bulk CSV and Excel lead imports require Company CEO, Super Admin, or CRM Manager permissions."
      />
    );
  }

  return (
    <Card className="border-border bg-card shadow-none">
      <CardHeader className="border-b border-border/80 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Bulk Lead Upload Wizard</CardTitle>
            <CardDescription>
              Supports .xlsx and .csv files with column mapping, duplicate detection, and retry protection.
            </CardDescription>
          </div>
          {step > 1 ? (
            <Button type="button" variant="outline" size="sm" onClick={resetWizard}>
              Start New Import
            </Button>
          ) : null}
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
        <ProgressIndicator value={(step / 6) * 100} className="mt-2" />
      </CardHeader>

      <CardContent className="space-y-4 pt-5">
        {parseError ? <ErrorMessage message={parseError} /> : null}

        {step === 1 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-secondary/60 px-6 py-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-card text-primary">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-foreground">
              Select Excel (.xlsx) or CSV (.csv) File
            </h3>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              Expected columns include Parent Name, Primary Phone, Student Name, Class / Grade, Course Interested, and Lead Source.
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
              Choose Spreadsheet File
            </Button>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/60 px-4 py-3 text-sm">
              <span>
                Loaded <strong>{fileName}</strong> ({rawRows.length} rows)
              </span>
              <Badge variant="info">{fileType.toUpperCase()}</Badge>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              {headers.map((header) => (
                <div
                  key={header}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{header}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      Sample: {rawRows[0]?.[header] || "—"}
                    </p>
                  </div>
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
                    className="w-52 shrink-0"
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button type="button" onClick={runValidationAndDuplicates}>
                Validate & Check Duplicates
              </Button>
            </div>
          </div>
        ) : null}

        {(step === 3 || step === 4) ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Card>
                <CardContent className="p-3.5">
                  <p className="text-xs text-muted-foreground">New Valid Records</p>
                  <p className="text-2xl font-bold text-success">{newRowsCount}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <p className="text-xs text-muted-foreground">Possible Duplicates</p>
                  <p className="text-2xl font-bold text-warning">{duplicateRowsList.length}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3.5">
                  <p className="text-xs text-muted-foreground">Invalid Records</p>
                  <p className="text-2xl font-bold text-destructive">{invalidRowsList.length}</p>
                </CardContent>
              </Card>
            </div>

            <DataTable
              data={
                step === 4 && duplicateRowsList.length > 0
                  ? duplicateRowsList
                  : evaluatedRows
              }
              columns={reviewColumns}
              getRowKey={(row) => String(row.rowNumber)}
              pageSize={6}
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
                  Download Validation Errors CSV
                </Button>
              ) : (
                <div />
              )}

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(step === 4 ? 3 : 2)}
                >
                  Back
                </Button>
                {step === 3 ? (
                  <Button type="button" onClick={() => setStep(4)}>
                    Review Duplicates ({duplicateRowsList.length})
                  </Button>
                ) : (
                  <Button type="button" onClick={() => setStep(5)}>
                    Proceed to Import Summary
                  </Button>
                )}
              </div>
            </div>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <ConfirmationAlert
              tone="info"
              title="Final Import Confirmation"
              description={`File "${fileName}" will be processed in batches. New records: ${newRowsCount}, Confirmed duplicates to import: ${confirmedDuplicateImports}, Skipped duplicates: ${duplicateRowsList.length - confirmedDuplicateImports}, Invalid rows skipped: ${invalidRowsList.length}.`}
            />
            {!companyId ? (
              <ConfirmationAlert
                tone="warning"
                title="Database Session Required"
                description="Sign in with an active Supabase CRM account after running CRM migrations to commit this batch into PostgreSQL."
              />
            ) : null}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setStep(4)}>
                Back to Duplicate Review
              </Button>
              <Button
                type="button"
                disabled={isImporting || (newRowsCount + confirmedDuplicateImports === 0)}
                onClick={() => {
                  void handleConfirmImport();
                }}
              >
                {isImporting ? "Importing Batches..." : "Confirm & Start Import"}
              </Button>
            </div>
          </div>
        ) : null}

        {step === 6 && importResult ? (
          <div className="space-y-4">
            {importResult.duplicateRetryBlocked ? (
              <ConfirmationAlert
                tone="warning"
                title="Duplicate Retry Protected"
                description="This exact file has already been imported under this idempotency key."
                action={<ShieldAlert className="h-4 w-4 text-warning" />}
              />
            ) : (
              <SuccessMessage
                title="Bulk Lead Import Completed"
                message={`Job ${importResult.jobId ?? ""} finished processing ${importResult.totalRows} rows.`}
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
                  <p className="text-xs text-muted-foreground">Duplicates</p>
                  <p className="text-2xl font-bold text-warning">{importResult.duplicateCount}</p>
                </CardContent>
              </Card>
            </div>

            {importResult.errorRows.length > 0 ? (
              <Button type="button" variant="outline" onClick={handleDownloadErrors} className="gap-1.5">
                <Download className="h-4 w-4" aria-hidden="true" />
                Download Error Report CSV
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
};
