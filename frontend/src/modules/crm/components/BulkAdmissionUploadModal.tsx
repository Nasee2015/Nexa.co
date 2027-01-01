import * as React from "react";
import { CheckCircle2, Download, FileSpreadsheet, ShieldCheck, Upload } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmationAlert,
  DataTable,
  ErrorMessage,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  StatusBadge,
  SuccessMessage,
  type DataTableColumn,
} from "@/components";
import { toast } from "@/hooks";
import {
  executeBulkCurrentStudentUpload,
  type BulkCurrentStudentUploadResult,
} from "@/services";
import type {
  CrmAdmissionPhoneReference,
  CrmEvaluatedAdmissionImportRow,
  CrmLeadRecord,
} from "@/types";
import {
  buildAdmissionImportTemplateCsv,
  buildAdmissionImportTemplateXlsx,
  evaluateAdmissionImportRows,
  normalizeErrorMessage,
  parseSpreadsheetFile,
} from "@/utils";

export interface BulkAdmissionUploadModalProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly companyId: string | null;
  readonly existingLeads: readonly CrmLeadRecord[];
  readonly existingAdmissionPhones: readonly CrmAdmissionPhoneReference[];
  readonly onUploadCompleted: () => void;
}

export const BulkAdmissionUploadModal: React.FC<BulkAdmissionUploadModalProps> = ({
  open,
  onOpenChange,
  companyId,
  existingLeads,
  existingAdmissionPhones,
  onUploadCompleted,
}) => {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = React.useState("");
  const [evaluatedRows, setEvaluatedRows] = React.useState<CrmEvaluatedAdmissionImportRow[]>([]);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [isUploading, setIsUploading] = React.useState(false);
  const [uploadResult, setUploadResult] = React.useState<BulkCurrentStudentUploadResult | null>(
    null,
  );

  const resetState = () => {
    setFileName("");
    setEvaluatedRows([]);
    setParseError(null);
    setUploadResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && !isUploading) {
      resetState();
    }
    onOpenChange(nextOpen);
  };

  const handleDownloadBlankXlsx = () => {
    const bytes = buildAdmissionImportTemplateXlsx({ includeSampleRow: false });
    const buf = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buf).set(bytes);
    const blob = new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "waytone-current-students-template.xlsx";
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded Bulk Admission Excel template (.xlsx)");
  };

  const handleDownloadSampleCsv = () => {
    const csv = buildAdmissionImportTemplateCsv({ includeSampleRow: true });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "waytone-current-students-sample.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Downloaded Bulk Admission sample CSV");
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    setParseError(null);
    setUploadResult(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.rows.length === 0) {
        setParseError("Uploaded file contains no student rows. Add at least one Phone Number.");
        return;
      }
      const evaluated = evaluateAdmissionImportRows({
        rows: parsed.rows,
        existingAdmissionPhones,
      });
      setFileName(file.name);
      setEvaluatedRows(evaluated);
    } catch (err) {
      setParseError(normalizeErrorMessage(err, "Unable to parse uploaded spreadsheet."));
    }
  };

  const validRows = evaluatedRows.filter((r) => r.bucket === "new");
  const duplicateRows = evaluatedRows.filter((r) => r.bucket === "duplicate");
  const invalidRows = evaluatedRows.filter((r) => r.bucket === "invalid");

  const handleConfirmUpload = async () => {
    if (isUploading || validRows.length === 0) return;
    if (!companyId) {
      setParseError("Active CRM workspace is required before saving Current Students.");
      return;
    }
    setIsUploading(true);
    setParseError(null);
    try {
      const result = await executeBulkCurrentStudentUpload({
        companyId,
        rows: evaluatedRows,
        existingLeads,
      });
      setUploadResult(result);
      toast.success(
        `Saved ${result.importedCount} Current Student(s) (${result.skippedDuplicateCount} duplicate skipped)`,
      );
      onUploadCompleted();
    } catch (err) {
      setParseError(normalizeErrorMessage(err, "Bulk Current Students upload failed."));
    } finally {
      setIsUploading(false);
    }
  };

  const previewColumns: DataTableColumn<CrmEvaluatedAdmissionImportRow>[] = [
    {
      key: "rowNumber",
      header: "Row #",
      cell: (row) => <span className="font-mono text-xs">{row.rowNumber}</span>,
    },
    {
      key: "phone",
      header: "Phone Number",
      cell: (row) => <span className="font-mono text-xs font-medium">{row.phone || "—"}</span>,
    },
    {
      key: "studentName",
      header: "Student Name",
      cell: (row) => row.studentName || "—",
    },
    {
      key: "courseOrBatch",
      header: "Course / Class",
      cell: (row) =>
        [row.courseOrBatch, row.gradeClass].filter(Boolean).join(" · ") || "—",
    },
    {
      key: "status",
      header: "Check",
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
              ? "Verified"
              : row.bucket === "duplicate"
                ? "Duplicate"
                : "Invalid"
          }
        />
      ),
    },
    {
      key: "details",
      header: "Verification Details",
      cell: (row) => {
        if (row.bucket === "invalid") {
          return (
            <span className="text-xs font-medium text-destructive">
              {row.validationErrors.join(" ")}
            </span>
          );
        }
        if (row.bucket === "duplicate") {
          return (
            <span className="text-xs text-muted-foreground">{row.duplicateReason}</span>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Ready to save &amp; protect from new lead imports
          </span>
        );
      },
    },
  ];

  return (
    <Modal open={open} onOpenChange={handleClose}>
      <ModalContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-primary" aria-hidden="true" />
            Upload Bulk Admission / Current Students
          </ModalTitle>
          <ModalDescription>
            Upload Excel (.xlsx) or CSV (.csv) of Current Students / Already Admitted students. All uploaded phone numbers are automatically checked and removed as duplicates whenever new leads are imported.
          </ModalDescription>
        </ModalHeader>

        <div className="space-y-4">
          {parseError ? <ErrorMessage message={parseError} /> : null}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 p-3">
            <div className="space-y-0.5 text-xs">
              <p className="font-semibold text-foreground">Download Bulk Admission Template</p>
              <p className="text-muted-foreground">
                Required column: Phone Number · Optional: Student Name, Parent Name, Course / Batch, Student Class, Fees Paid, Notes
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadBlankXlsx}
                className="gap-1.5"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Excel Template (.xlsx)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadSampleCsv}
                className="gap-1.5"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Sample CSV
              </Button>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-primary/40 bg-blue-50/30 p-6 text-center">
            <Upload className="mb-2 h-7 w-7 text-primary" aria-hidden="true" />
            <p className="text-sm font-semibold text-foreground">
              {fileName ? `Selected: ${fileName}` : "Choose Current Students Excel (.xlsx) or CSV (.csv)"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Numbers matching existing Already Admission / New Admission Won / Current Students are skipped automatically.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv"
              className="hidden"
              onChange={(event) => {
                void handleFileSelected(event.target.files?.[0]);
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3 gap-1.5"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              {fileName ? "Choose Another File" : "Browse Spreadsheet File"}
            </Button>
          </div>

          {uploadResult ? (
            <SuccessMessage
              title="Bulk Current Students Saved"
              message={`${uploadResult.importedCount} current student(s) added · ${uploadResult.skippedDuplicateCount} already-admitted duplicate(s) skipped · ${uploadResult.syncedExistingLeadCount} existing open lead(s) synced to Already Admission Done.`}
            />
          ) : null}

          {evaluatedRows.length > 0 && !uploadResult ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <Card>
                  <CardContent className="p-3">
                    <p className="text-[11px] text-muted-foreground">Total Rows</p>
                    <p className="text-xl font-bold text-foreground">{evaluatedRows.length}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3">
                    <p className="text-[11px] text-muted-foreground">Verified New</p>
                    <p className="text-xl font-bold text-emerald-600">{validRows.length}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3">
                    <p className="text-[11px] text-muted-foreground">Duplicates (Skipped)</p>
                    <p className="text-xl font-bold text-amber-600">{duplicateRows.length}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3">
                    <p className="text-[11px] text-muted-foreground">Invalid Phone</p>
                    <p className="text-xl font-bold text-destructive">{invalidRows.length}</p>
                  </CardContent>
                </Card>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge className="gap-1 bg-primary/10 text-primary border-primary/20">
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  Duplicate Guard Active
                </Badge>
                <span>
                  Verified numbers will be stored in Current Students Data and auto-excluded during new lead uploads.
                </span>
              </div>

              <DataTable
                data={evaluatedRows}
                columns={previewColumns}
                getRowKey={(row) => String(row.rowNumber)}
                pageSize={6}
              />
            </div>
          ) : null}

          {!companyId ? (
            <ConfirmationAlert
              tone="warning"
              title="Authenticated Workspace Required"
              description="Sign in with a live CEO or Marketing Head session to save Bulk Current Students."
            />
          ) : null}
        </div>

        <ModalFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleClose(false)}
            disabled={isUploading}
          >
            {uploadResult ? "Done" : "Cancel"}
          </Button>
          {!uploadResult ? (
            <Button
              type="button"
              disabled={isUploading || validRows.length === 0 || !companyId}
              onClick={() => {
                void handleConfirmUpload();
              }}
            >
              {isUploading
                ? "Uploading Current Students..."
                : `Upload ${validRows.length} Verified Student(s)`}
            </Button>
          ) : null}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};
