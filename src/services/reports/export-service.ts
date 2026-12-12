import { openPrintableDocumentPdf } from "@/services/finance"
import type { AuthUserProfile } from "@/types/auth"

export function checkReportExportPermission(
  user: AuthUserProfile | null,
  reportKey: string
): { allowed: boolean; reason?: string } {
  if (!user) {
    return { allowed: false, reason: "Sign in required to export reports." }
  }
  if (user.role === "Super Admin" || user.role === "Administrator") {
    return { allowed: true }
  }
  if (user.role === "Finance Manager") {
    return { allowed: true }
  }
  if (user.role === "HR Manager") {
    if (
      reportKey.startsWith("hr") ||
      reportKey.startsWith("performance") ||
      reportKey === "ceo_overview"
    ) {
      return { allowed: true }
    }
    return {
      allowed: false,
      reason: "HR Managers cannot export restricted financial ledgers.",
    }
  }
  return {
    allowed: false,
    reason: `Role "${user.role}" lacks report export permissions.`,
  }
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "")
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function buildCsvContent(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): string {
  const headerLine = headers.map(escapeCsvCell).join(",")
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(","))
  return `\uFEFF${[headerLine, ...dataLines].join("\r\n")}`
}

function escapeXml(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

export function buildExcelSpreadsheetXml(
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): string {
  const cleanSheet = escapeXml(sheetName.slice(0, 31) || "Report")
  const headerCells = headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join("")
  const dataRows = rows
    .map((row) => {
      const cells = row
        .map((cell) => {
          const isNum = typeof cell === "number" && Number.isFinite(cell)
          return `<Cell><Data ss:Type="${isNum ? "Number" : "String"}">${escapeXml(cell)}</Data></Cell>`
        })
        .join("")
      return `<Row>${cells}</Row>`
    })
    .join("")

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="${cleanSheet}">
  <Table>
   <Row>${headerCells}</Row>
   ${dataRows}
  </Table>
 </Worksheet>
</Workbook>`
}

function triggerBrowserDownload(
  content: string,
  fileName: string,
  mimeType: string
): void {
  if (typeof document === "undefined") return
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadCsvReport(
  fileBaseName: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): string {
  const fileName = `${fileBaseName}.csv`
  triggerBrowserDownload(
    buildCsvContent(headers, rows),
    fileName,
    "text/csv;charset=utf-8;"
  )
  return fileName
}

export function downloadExcelReport(
  fileBaseName: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): string {
  const fileName = `${fileBaseName}.xls`
  triggerBrowserDownload(
    buildExcelSpreadsheetXml(sheetName, headers, rows),
    fileName,
    "application/vnd.ms-excel;charset=utf-8;"
  )
  return fileName
}

export function downloadPdfReport(
  title: string,
  subtitle: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): string {
  const headHtml = headers.map((h) => `<th>${escapeXml(h)}</th>`).join("")
  const rowsHtml = rows
    .map(
      (r) =>
        `<tr>${r.map((cell) => `<td>${escapeXml(cell)}</td>`).join("")}</tr>`
    )
    .join("")
  openPrintableDocumentPdf(
    title,
    `<h1>${escapeXml(title)}</h1>
     <p class="muted">${escapeXml(subtitle)}</p>
     <table><thead><tr>${headHtml}</tr></thead><tbody>${rowsHtml}</tbody></table>`
  )
  return `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.pdf`
}
