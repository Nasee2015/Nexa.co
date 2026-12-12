import * as React from "react"
import { Link, useOutletContext } from "react-router-dom"
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Play } from "lucide-react"
import { PageHeading, StatusBadge } from "@/components/common"
import { CheckboxInput, SelectInput } from "@/components/forms"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useDataOps } from "@/hooks/use-data-ops"
import { useToast } from "@/hooks/use-toast"
import { getCompanyShortCode } from "@/modules/finance/utils/formatters"
import {
  ENTITY_IMPORT_SCHEMAS,
  parseCsvText,
  parseXlsxBuffer,
  suggestColumnMapping,
} from "@/services/data-ops"
import type {
  ImportEntityType,
  ImportFileFormat,
  ImportJobRecord,
  ValidatedImportRow,
} from "@/types/data-ops"
import { DataOpsSubNav } from "../components/DataOpsSubNav"

const SAMPLE_CSVS: Record<ImportEntityType, string> = {
  crm_leads:
    "Lead Name,Email,Phone,Priority,Notes\nOrbit Fitness Studio,hello@orbitfit.example,+1 415 555 0199,High,Inbound Meta campaign\n,invalid-email,+1 415 555 0100,Medium,Missing lead name test",
  contacts:
    "Contact Name,Phone,Email,Contact Type,Address\nSarah Jenkins,+1 415 555 0244,sarah@example.com,Decision Maker,San Francisco",
  clients:
    "Client Name,Contact Person,Phone,Email,Business Category\nBrightPath Learning,Amit Verma,+91 98200 12345,amit@brightpath.example,Education",
  employees:
    "Employee Code,Full Name,Role / Designation,Email\nEMP-901,Nadia Kapoor,Media Buyer,nadia@company.example",
  services:
    "Service Name,Default Price,Pricing Type,Description\nYouTube Shorts Editing,750,Monthly,8 vertical edited shorts monthly",
  projects:
    "Project Name,Client Name,Budget,Start Date,End Date\nSpring Enrollment Push,BrightPath Learning,4500,2026-12-15,2027-02-15",
  tasks:
    "Task Title,Project Code,Deadline (YYYY-MM-DD),Priority,Description\nFinalize Q1 Creative Hooks,PRJ-301,2026-12-22,High,Deliver 6 video hooks",
  income_records:
    "Amount,Received Date,Reference No,Notes\n1800,2026-12-12,WIRE-7712,Imported milestone deposit",
  expense_records:
    "Title,Vendor Name,Amount,Expense Date,Notes\nAdobe Creative Cloud Seats,Adobe Inc,240,2026-12-10,Monthly studio license",
}

export const ImportCentrePage: React.FC = () => {
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { validateImportRows, executeImportJob } = useDataOps()
  const { success, info, error: toastError } = useToast()

  const [entityType, setEntityType] =
    React.useState<ImportEntityType>("crm_leads")
  const [fileName, setFileName] = React.useState("")
  const [fileFormat, setFileFormat] = React.useState<ImportFileFormat>("CSV")
  const [headers, setHeaders] = React.useState<string[]>([])
  const [rawRows, setRawRows] = React.useState<Array<Record<string, string>>>(
    []
  )
  const [mapping, setMapping] = React.useState<Record<string, string>>({})
  const [validated, setValidated] = React.useState<ValidatedImportRow[] | null>(
    null
  )
  const [includeDuplicates, setIncludeDuplicates] = React.useState(false)
  const [rollbackOnFailure, setRollbackOnFailure] = React.useState(false)
  const [progress, setProgress] = React.useState(0)
  const [completedJob, setCompletedJob] =
    React.useState<ImportJobRecord | null>(null)

  const schema = ENTITY_IMPORT_SCHEMAS[entityType]

  const applyParsed = (
    name: string,
    format: ImportFileFormat,
    parsedHeaders: string[],
    parsedRows: Array<Record<string, string>>,
    targetEntity: ImportEntityType
  ) => {
    setFileName(name)
    setFileFormat(format)
    setHeaders(parsedHeaders)
    setRawRows(parsedRows)
    setMapping(suggestColumnMapping(parsedHeaders, targetEntity))
    setValidated(null)
    setCompletedJob(null)
    setProgress(0)
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const lower = file.name.toLowerCase()
      if (lower.endsWith(".csv")) {
        const text = await file.text()
        const parsed = parseCsvText(text)
        applyParsed(
          file.name,
          "CSV",
          parsed.headers,
          parsed.rows,
          entityType
        )
      } else if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
        const buf = await file.arrayBuffer()
        const parsed = await parseXlsxBuffer(buf)
        applyParsed(
          file.name,
          "XLSX",
          parsed.headers,
          parsed.rows,
          entityType
        )
      } else {
        toastError("Unsupported file", "Please upload a .csv or .xlsx file.")
      }
    } catch (err) {
      toastError(
        "File parse failed",
        err instanceof Error ? err.message : "Could not parse spreadsheet"
      )
    }
  }

  const handleLoadSample = () => {
    const parsed = parseCsvText(SAMPLE_CSVS[entityType])
    applyParsed(
      `${entityType}-sample.csv`,
      "CSV",
      parsed.headers,
      parsed.rows,
      entityType
    )
    info(
      "Sample spreadsheet loaded",
      `Parsed ${parsed.rows.length} row(s) for ${schema.label}.`
    )
  }

  const handleValidate = () => {
    if (rawRows.length === 0) {
      toastError("No rows loaded", "Upload a CSV/XLSX file or load sample data.")
      return
    }
    const res = validateImportRows(
      activeCompany.id,
      entityType,
      rawRows,
      mapping
    )
    setValidated(res)
  }

  const handleConfirmImport = () => {
    const rowsToRun =
      validated ??
      validateImportRows(activeCompany.id, entityType, rawRows, mapping)
    setProgress(60)
    const job = executeImportJob({
      companyId: activeCompany.id,
      companyCode: getCompanyShortCode(activeCompany.code),
      entityType,
      fileName: fileName || `${entityType}.csv`,
      fileFormat,
      mapping,
      validatedRows: rowsToRun,
      includeDuplicates,
      rollbackOnFailure,
    })
    setProgress(100)
    setCompletedJob(job)
    if (job.status === "Rolled Back") {
      toastError(
        "Import rolled back",
        `Strict rollback prevented partial commit (${job.failedRecords} invalid row(s)). Inspect Import Error Report.`
      )
    } else {
      success(
        `Import ${job.status}`,
        `Imported ${job.successfulRecords} record(s); flagged ${job.failedRecords} invalid and ${job.duplicateRecords} duplicate row(s).`
      )
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Bulk Data Import Centre"
        description={`Upload CSV or XLSX spreadsheets for ${activeCompany.name}, map columns, detect company-scoped duplicates, validate required fields, and import safely.`}
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Import Centre" },
        ]}
      />

      <DataOpsSubNav />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">
              1. Select Module & Upload CSV/XLSX
            </CardTitle>
            <CardDescription>
              Company scope: <strong>{activeCompany.name}</strong>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <SelectInput
              label="Target ERP Entity"
              value={entityType}
              onChange={(e) => {
                const nextEntity = e.target.value as ImportEntityType
                setEntityType(nextEntity)
                if (headers.length > 0) {
                  setMapping(suggestColumnMapping(headers, nextEntity))
                }
                setValidated(null)
              }}
              options={Object.entries(ENTITY_IMPORT_SCHEMAS).map(
                ([key, val]) => ({
                  value: key,
                  label: val.label,
                })
              )}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="bulk-import-file"
                className="text-xs font-medium text-foreground"
              >
                Upload CSV or XLSX File
              </label>
              <input
                id="bulk-import-file"
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleFileChange}
                className="block w-full rounded-md border border-border bg-background px-3 py-2 text-xs file:mr-3 file:rounded file:border-0 file:bg-primary/10 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-primary"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={handleLoadSample}
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4" />
              Load Sample {schema.label} Dataset
            </Button>

            <div className="space-y-2 border-t border-border pt-3">
              <CheckboxInput
                label="Import matching duplicate rows instead of holding for review"
                checked={includeDuplicates}
                onChange={(e) => setIncludeDuplicates(e.target.checked)}
              />
              <CheckboxInput
                label="Strict atomic rollback if any validation error occurs"
                checked={rollbackOnFailure}
                onChange={(e) => setRollbackOnFailure(e.target.checked)}
              />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">
              2. Map Spreadsheet Columns & Preview ({rawRows.length} rows)
            </CardTitle>
            <CardDescription>
              {fileName
                ? `Loaded "${fileName}" (${fileFormat})`
                : "Upload a spreadsheet or load sample data to begin column mapping."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {headers.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No spreadsheet parsed yet.
              </p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  {schema.fields.map((field) => (
                    <SelectInput
                      key={field.key}
                      label={`${field.label}${field.required ? " *" : ""}`}
                      value={mapping[field.key] ?? ""}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      options={[
                        { value: "", label: "— Unmapped —" },
                        ...headers.map((h) => ({ value: h, label: h })),
                      ]}
                    />
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleValidate}
                  >
                    3. Validate & Check Duplicates
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleConfirmImport}
                  >
                    <Play className="mr-1.5 h-3.5 w-3.5" />
                    4. Confirm & Process Import
                  </Button>
                </div>

                {progress > 0 && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                )}

                {validated && (
                  <div className="space-y-2 rounded-lg border border-border p-3 text-xs">
                    <div className="font-semibold">
                      Validation & Duplicate Preview
                    </div>
                    {validated.map((vr) => (
                      <div
                        key={vr.rowNumber}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5"
                      >
                        <span>
                          Row #{vr.rowNumber}:{" "}
                          <strong>
                            {Object.values(vr.mapped).filter(Boolean).slice(0, 2).join(" · ") || "Blank"}
                          </strong>
                        </span>
                        {!vr.isValid ? (
                          <StatusBadge
                            status="Error"
                            variant="destructive"
                            label={vr.errorMessage ?? "Invalid"}
                          />
                        ) : vr.isDuplicate ? (
                          <StatusBadge
                            status="Duplicate"
                            variant="warning"
                            label={vr.duplicateMatchLabel ?? "Possible Duplicate"}
                          />
                        ) : (
                          <StatusBadge
                            status="Ready"
                            variant="success"
                            label="Ready to Import"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {completedJob && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-3 text-xs">
                    <div className="flex items-center gap-2">
                      {completedJob.status === "Rolled Back" ? (
                        <AlertTriangle className="h-4 w-4 text-rose-600" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      )}
                      <span>
                        Job <strong>{completedJob.status}</strong>: Total{" "}
                        {completedJob.totalRecords} · Succeeded{" "}
                        {completedJob.successfulRecords} · Failed{" "}
                        {completedJob.failedRecords} · Duplicates{" "}
                        {completedJob.duplicateRecords}
                      </span>
                    </div>
                    {(completedJob.failedRecords > 0 ||
                      completedJob.duplicateRecords > 0) && (
                      <Button size="sm" variant="outline" asChild>
                        <Link to="/data/import-errors">View Error Report</Link>
                      </Button>
                    )}
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
