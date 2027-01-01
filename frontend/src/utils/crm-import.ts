import { strToU8, zipSync } from "fflate";
import { readSheet } from "read-excel-file/universal";
import type {
  CrmAdmissionPhoneReference,
  CrmCurrentStudentRecord,
  CrmDuplicateMatch,
  CrmEmployeeOption,
  CrmEvaluatedAdmissionImportRow,
  CrmEvaluatedImportRow,
  CrmImportColumnMapping,
  CrmLeadPriority,
  CrmLeadRecord,
  CrmMappableFieldKey,
  CrmMappedLeadRow,
} from "@/types";
import { getTodayIstIso, toIstDateIso } from "./date";
import { validateEmail } from "./validation";

export const CRM_TEMPLATE_HEADERS = [
  "Phone Number",
  "Parent Name",
  "Student Name",
  "Student Class",
  "Interested Course",
  "Lead Source",
  "Notes",
] as const;

export const CRM_TEMPLATE_SAMPLE_ILLUSTRATION = [
  "9876543210",
  "Optional",
  "Optional",
  "Optional",
  "Optional",
  "Optional",
  "Optional",
] as const;

export const CRM_ADMISSION_TEMPLATE_HEADERS = [
  "Phone Number",
  "Student Name",
  "Parent Name",
  "Course / Batch",
  "Student Class",
  "Fees Paid",
  "Notes",
] as const;

export const CRM_ADMISSION_TEMPLATE_SAMPLE_ROW = [
  "9876543210",
  "Amina K",
  "Rahman K",
  "Plus Two Tuition",
  "12th",
  "15000",
  "Current batch student",
] as const;

export interface IndianMobileValidationResult {
  isValid: boolean;
  normalized: string;
  error: string | null;
}

/**
 * Validates and normalizes an Indian mobile number.
 * Accepts optional +91, 91, or leading 0 prefixes and strips spaces/punctuation.
 */
export function validateAndNormalizeIndianMobile(
  rawPhone: string,
): IndianMobileValidationResult {
  const trimmed = rawPhone.trim();
  if (!trimmed) {
    return {
      isValid: false,
      normalized: "",
      error: "Phone Number is required.",
    };
  }

  let digits = trimmed.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      isValid: false,
      normalized: "",
      error: `Invalid Indian mobile number "${trimmed}". Must be 10 digits starting with 6-9 (optional +91 or 91 prefix).`,
    };
  }

  return { isValid: true, normalized: digits, error: null };
}

function canonicalPhoneComparisonKey(rawPhone: string): string {
  const checked = validateAndNormalizeIndianMobile(rawPhone);
  if (checked.isValid) {
    return checked.normalized;
  }
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export const CRM_IMPORT_TARGET_FIELDS: Array<{
  key: CrmMappableFieldKey;
  label: string;
  required?: boolean;
}> = [
  { key: "primaryPhone", label: "Phone Number", required: true },
  { key: "parentName", label: "Parent Name" },
  { key: "studentName", label: "Student Name" },
  { key: "gradeClass", label: "Student Class" },
  { key: "courseInterested", label: "Interested Course" },
  { key: "leadSource", label: "Lead Source" },
  { key: "notes", label: "Notes" },
  { key: "whatsappNumber", label: "WhatsApp Number" },
  { key: "email", label: "Email" },
  { key: "address", label: "Address" },
  { key: "place", label: "Place" },
  { key: "age", label: "Age" },
  { key: "gender", label: "Gender" },
  { key: "enquiryDate", label: "Enquiry Date" },
  { key: "assignedEmployee", label: "Assigned Employee" },
  { key: "priority", label: "Priority" },
];

const HEADER_ALIAS_MAP: Record<string, CrmMappableFieldKey> = {
  "parent name": "parentName",
  parent: "parentName",
  guardian: "parentName",
  "guardian name": "parentName",
  contact: "parentName",
  "contact name": "parentName",
  phone: "primaryPhone",
  "primary phone": "primaryPhone",
  "phone number": "primaryPhone",
  mobile: "primaryPhone",
  "mobile number": "primaryPhone",
  whatsapp: "whatsappNumber",
  "whatsapp number": "whatsappNumber",
  email: "email",
  "email address": "email",
  address: "address",
  place: "place",
  city: "place",
  location: "place",
  student: "studentName",
  "student name": "studentName",
  child: "studentName",
  "child name": "studentName",
  class: "gradeClass",
  grade: "gradeClass",
  "class / grade": "gradeClass",
  "student class": "gradeClass",
  course: "courseInterested",
  "course interested": "courseInterested",
  "interested course": "courseInterested",
  program: "courseInterested",
  source: "leadSource",
  "lead source": "leadSource",
  date: "enquiryDate",
  "enquiry date": "enquiryDate",
  "assigned to": "assignedEmployee",
  "assigned employee": "assignedEmployee",
  employee: "assignedEmployee",
  priority: "priority",
  notes: "notes",
};

export function autoSuggestColumnMapping(headers: string[]): CrmImportColumnMapping {
  const mapping: CrmImportColumnMapping = {};
  const assignedTargets = new Set<CrmMappableFieldKey>();

  for (const header of headers) {
    const normalized = header.trim().toLowerCase().replace(/\s+/g, " ");
    const candidate = HEADER_ALIAS_MAP[normalized];
    if (candidate && !assignedTargets.has(candidate)) {
      mapping[header] = candidate;
      assignedTargets.add(candidate);
    } else {
      mapping[header] = "";
    }
  }

  return mapping;
}

/**
 * RFC-4180 compliant CSV parser supporting quoted commas, escaped quotes, and BOM.
 */
export function parseCsvContent(csvText: string): {
  headers: string[];
  rows: Record<string, string>[];
} {
  const cleaned = csvText.replace(/^\uFEFF/, "");
  const matrix: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const char = cleaned[i];
    const nextChar = cleaned[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentCell += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentCell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      currentRow.push(currentCell.trim());
      currentCell = "";
    } else if (char === "\r" && nextChar === "\n") {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        matrix.push(currentRow);
      }
      currentRow = [];
      currentCell = "";
      i += 1;
    } else if (char === "\n" || char === "\r") {
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        matrix.push(currentRow);
      }
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += char;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      matrix.push(currentRow);
    }
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = matrix[0].map((header, idx) => header || `Column ${idx + 1}`);
  const rows = matrix.slice(1).map((cells) => {
    const rowRecord: Record<string, string> = {};
    headers.forEach((header, idx) => {
      rowRecord[header] = cells[idx] ?? "";
    });
    return rowRecord;
  });

  return { headers, rows };
}

export async function computeFileIdempotencyKey(buffer: ArrayBuffer, fileName: string): Promise<string> {
  if (typeof globalThis.crypto?.subtle?.digest === "function") {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", buffer);
    const hex = Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    return `${fileName.trim().toLowerCase()}:${hex.slice(0, 24)}`;
  }

  const bytes = new Uint8Array(buffer);
  let hash = 0;
  for (const b of bytes) {
    hash = (hash * 31 + b) >>> 0;
  }
  return `${fileName.trim().toLowerCase()}:${bytes.length}:${hash.toString(16)}`;
}

export async function parseSpreadsheetFile(file: File): Promise<{
  fileType: "csv" | "xlsx";
  headers: string[];
  rows: Record<string, string>[];
  idempotencyKey: string;
}> {
  const lowerName = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();
  const idempotencyKey = await computeFileIdempotencyKey(buffer, file.name);

  if (lowerName.endsWith(".csv")) {
    const text = new TextDecoder("utf-8").decode(buffer);
    const parsed = parseCsvContent(text);
    return { fileType: "csv", headers: parsed.headers, rows: parsed.rows, idempotencyKey };
  }

  if (lowerName.endsWith(".xlsx")) {
    const sheetRows = await readSheet(buffer);
    const nonEmpty = sheetRows.filter((row) =>
      row.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== ""),
    );

    if (nonEmpty.length === 0) {
      return { fileType: "xlsx", headers: [], rows: [], idempotencyKey };
    }

    const headers = nonEmpty[0].map((cell, idx) =>
      cell !== null && cell !== undefined && String(cell).trim() !== ""
        ? String(cell).trim()
        : `Column ${idx + 1}`,
    );

    const rows = nonEmpty.slice(1).map((cells) => {
      const record: Record<string, string> = {};
      headers.forEach((header, idx) => {
        const val = cells[idx];
        if (val instanceof Date) {
          record[header] = toIstDateIso(val) || val.toISOString().slice(0, 10);
        } else {
          record[header] = val === null || val === undefined ? "" : String(val).trim();
        }
      });
      return record;
    });

    return { fileType: "xlsx", headers, rows, idempotencyKey };
  }

  throw new Error("Unsupported file format. Please select a .xlsx or .csv file.");
}

function normalizeDateInput(rawDate: string): string | null {
  const trimmed = rawDate.trim();
  if (!trimmed) {
    return "";
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00Z`);
    return Number.isNaN(parsed.getTime()) ? null : trimmed;
  }
  const ddmmyyyy = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(trimmed);
  if (ddmmyyyy) {
    const iso = `${ddmmyyyy[3]}-${ddmmyyyy[2]}-${ddmmyyyy[1]}`;
    const parsed = new Date(`${iso}T00:00:00Z`);
    return Number.isNaN(parsed.getTime()) ? null : iso;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return toIstDateIso(parsed) || parsed.toISOString().slice(0, 10);
}

function normalizePriorityInput(raw: string): CrmLeadPriority {
  const normalized = raw.trim().toLowerCase();
  if (normalized === "hot") return "HOT";
  if (normalized === "warm") return "WARM";
  if (normalized === "normal") return "NORMAL";
  if (normalized === "cold") return "COLD";
  if (normalized === "dead") return "DEAD";
  if (normalized === "low") return "Low";
  if (normalized === "high") return "High";
  if (normalized === "urgent") return "Urgent";
  return "Medium";
}

function isLeadAlreadyAdmittedStage(lead: Pick<CrmLeadRecord, "stageName" | "latestCallOutcome" | "status">): boolean {
  const stageLower = lead.stageName.trim().toLowerCase();
  const outcomeLower = (lead.latestCallOutcome ?? "").trim().toLowerCase();
  if (outcomeLower === "already admission done" || stageLower === "already admission done") {
    return true;
  }
  return stageLower === "admission" || lead.status === "Converted" || lead.status === "Won";
}

export function collectAdmissionPhoneReferences(params: {
  leads: readonly Pick<CrmLeadRecord, "id" | "primaryPhone" | "normalizedPhone" | "studentName" | "leadName" | "stageName" | "latestCallOutcome" | "status">[];
  currentStudents?: readonly Pick<CrmCurrentStudentRecord, "id" | "phone" | "normalizedPhone" | "studentName" | "parentName">[];
  admissionRecords?: ReadonlyArray<{ id: string; leadId: string; studentName: string; admissionNotes?: string }>;
}): CrmAdmissionPhoneReference[] {
  const refs: CrmAdmissionPhoneReference[] = [];
  const leadPhoneMap = new Map<string, string>();
  for (const l of params.leads) {
    const phone = l.normalizedPhone || l.primaryPhone;
    if (phone) leadPhoneMap.set(l.id, phone);
    if (!isLeadAlreadyAdmittedStage(l)) continue;
    const key = canonicalPhoneComparisonKey(phone);
    if (!key) continue;
    const stageLower = l.stageName.trim().toLowerCase();
    const outcomeLower = (l.latestCallOutcome ?? "").trim().toLowerCase();
    const isAlreadyDone =
      outcomeLower === "already admission done" || stageLower === "already admission done";
    refs.push({
      id: l.id,
      phone: key,
      studentName: l.studentName || l.leadName,
      sourceLabel: isAlreadyDone ? "Already Admission Done" : "Admission Won",
      kind: isAlreadyDone ? "already_admission" : "admission_won",
    });
  }

  for (const s of params.currentStudents ?? []) {
    const key = canonicalPhoneComparisonKey(s.normalizedPhone || s.phone);
    if (!key) continue;
    refs.push({
      id: s.id,
      phone: key,
      studentName: s.studentName || s.parentName || "Current Student",
      sourceLabel: "Current Student",
      kind: "current_student",
    });
  }

  for (const adm of params.admissionRecords ?? []) {
    const leadPhone = leadPhoneMap.get(adm.leadId) ?? "";
    const metaPhoneMatch = adm.admissionNotes?.match(/phone=([^\s;\]]+)/i)?.[1] ?? "";
    const validMetaPhone = metaPhoneMatch && metaPhoneMatch !== "-" ? metaPhoneMatch : "";
    const key = canonicalPhoneComparisonKey(validMetaPhone || leadPhone);
    if (!key) continue;
    refs.push({
      id: adm.id,
      phone: key,
      studentName: adm.studentName,
      sourceLabel: "Admission Won",
      kind: "admission_won",
    });
  }

  return refs;
}

export function findDuplicateLeadsInMemory(
  existingLeads: readonly CrmLeadRecord[],
  candidatePhone: string,
  candidateEmail = "",
  existingAdmissions: readonly CrmAdmissionPhoneReference[] = [],
): CrmDuplicateMatch[] {
  const normPhone = canonicalPhoneComparisonKey(candidatePhone);
  const normEmail = candidateEmail.trim().toLowerCase();

  if (!normPhone && !normEmail) {
    return [];
  }

  const matches: CrmDuplicateMatch[] = [];
  const matchedKeys = new Set<string>();

  for (const lead of existingLeads) {
    const leadNormPhone = canonicalPhoneComparisonKey(
      lead.normalizedPhone || lead.primaryPhone,
    );
    const phoneMatch = Boolean(normPhone && leadNormPhone && leadNormPhone === normPhone);
    const emailMatch = Boolean(normEmail && lead.email && lead.email.toLowerCase() === normEmail);

    if (phoneMatch || emailMatch) {
      const admittedLead = isLeadAlreadyAdmittedStage(lead);
      const outcomeLower = (lead.latestCallOutcome ?? "").trim().toLowerCase();
      const stageLower = lead.stageName.trim().toLowerCase();
      const isAlreadyDone =
        outcomeLower === "already admission done" || stageLower === "already admission done";
      matches.push({
        leadId: lead.id,
        leadName: lead.leadName,
        primaryPhone: lead.primaryPhone,
        studentName: lead.studentName,
        matchSource: admittedLead ? "already_admission" : "lead",
        matchReason: admittedLead
          ? isAlreadyDone
            ? "Already Admission Done (Existing Student)"
            : "Admission Won (Existing Student)"
          : phoneMatch && emailMatch
            ? "Phone & Email"
            : phoneMatch
              ? "Phone Number"
              : "Email",
      });
      if (phoneMatch) matchedKeys.add(lead.id);
    }
  }

  if (normPhone) {
    for (const ref of existingAdmissions) {
      const refNorm = canonicalPhoneComparisonKey(ref.phone);
      if (!refNorm || refNorm !== normPhone) continue;
      if (ref.id && matchedKeys.has(ref.id)) continue;
      const alreadyCapturedSameKind = matches.some(
        (m) => m.matchSource && m.matchSource !== "lead" && canonicalPhoneComparisonKey(m.primaryPhone) === refNorm,
      );
      if (alreadyCapturedSameKind) continue;
      matches.push({
        leadId: ref.id || `student-${refNorm}`,
        leadName: ref.studentName || ref.sourceLabel || "Current Student",
        primaryPhone: ref.phone,
        studentName: ref.studentName || "",
        matchSource: ref.kind === "current_student" ? "current_student" : "already_admission",
        matchReason:
          ref.kind === "current_student"
            ? "Current Student / Already Admission (Skipped Duplicate)"
            : ref.kind === "admission_won"
              ? "Admission Won Student (Skipped Duplicate)"
              : "Already Admission Done (Skipped Duplicate)",
      });
    }
  }

  return matches;
}

export interface EvaluateImportParams {
  rows: Record<string, string>[];
  mapping: CrmImportColumnMapping;
  existingLeads: readonly CrmLeadRecord[];
  existingAdmissionPhones?: readonly CrmAdmissionPhoneReference[];
  knownCourses?: readonly string[];
  knownEmployees?: readonly CrmEmployeeOption[];
}

export function evaluateImportRows({
  rows,
  mapping,
  existingLeads,
  existingAdmissionPhones = [],
  knownEmployees = [],
}: EvaluateImportParams): CrmEvaluatedImportRow[] {
  const emailValidator = validateEmail("Email");

  const normalizedEmployeeSet = new Set(
    knownEmployees.map((emp) => emp.fullName.trim().toLowerCase()).filter(Boolean),
  );

  const seenFilePhones = new Map<string, number>();

  return rows.map((raw, index) => {
    const rowNumber = index + 2;
    const mappedMutable: Record<string, string> = {
      parentName: "",
      primaryPhone: "",
      whatsappNumber: "",
      email: "",
      address: "",
      place: "",
      studentName: "",
      gradeClass: "",
      age: "",
      gender: "",
      courseInterested: "",
      leadSource: "",
      enquiryDate: "",
      assignedEmployee: "",
      priority: "Medium",
      notes: "",
    };

    for (const [sourceHeader, targetKey] of Object.entries(mapping)) {
      if (targetKey && raw[sourceHeader] !== undefined) {
        mappedMutable[targetKey] = raw[sourceHeader].trim();
      }
    }

    const validationErrors: string[] = [];
    const phoneCheck = validateAndNormalizeIndianMobile(mappedMutable.primaryPhone);
    if (!phoneCheck.isValid) {
      validationErrors.push(phoneCheck.error ?? "Invalid Phone Number.");
    }

    if (mappedMutable.email) {
      const emailErr = emailValidator(mappedMutable.email);
      if (emailErr) {
        validationErrors.push(emailErr);
      }
    }

    if (mappedMutable.enquiryDate) {
      const normalizedDate = normalizeDateInput(mappedMutable.enquiryDate);
      if (normalizedDate === null) {
        validationErrors.push(`Invalid Enquiry Date format: "${mappedMutable.enquiryDate}".`);
      } else {
        mappedMutable.enquiryDate = normalizedDate;
      }
    }

    if (
      mappedMutable.assignedEmployee &&
      normalizedEmployeeSet.size > 0 &&
      !normalizedEmployeeSet.has(mappedMutable.assignedEmployee.toLowerCase())
    ) {
      validationErrors.push(`Unknown employee: "${mappedMutable.assignedEmployee}".`);
    }

    const normalizedPrimary = phoneCheck.isValid
      ? phoneCheck.normalized
      : mappedMutable.primaryPhone;

    const normalizedWhatsapp = mappedMutable.whatsappNumber
      ? validateAndNormalizeIndianMobile(mappedMutable.whatsappNumber).normalized ||
        mappedMutable.whatsappNumber
      : normalizedPrimary;

    const mapped: CrmMappedLeadRow = {
      parentName: mappedMutable.parentName,
      primaryPhone: normalizedPrimary,
      whatsappNumber: normalizedWhatsapp,
      email: mappedMutable.email,
      address: mappedMutable.address,
      place: mappedMutable.place,
      studentName: mappedMutable.studentName,
      gradeClass: mappedMutable.gradeClass,
      age: mappedMutable.age,
      gender: mappedMutable.gender,
      courseInterested: mappedMutable.courseInterested,
      leadSource: mappedMutable.leadSource,
      enquiryDate: mappedMutable.enquiryDate || getTodayIstIso(),
      assignedEmployee: "",
      priority: normalizePriorityInput(mappedMutable.priority),
      notes: mappedMutable.notes,
    };

    const normPhone = canonicalPhoneComparisonKey(mapped.primaryPhone);
    let inFileDuplicateOfRow: number | null = null;

    if (phoneCheck.isValid && normPhone) {
      const existingRow = seenFilePhones.get(normPhone);
      if (existingRow !== undefined) {
        inFileDuplicateOfRow = existingRow;
      } else {
        seenFilePhones.set(normPhone, rowNumber);
      }
    }

    const existingDuplicateMatches = findDuplicateLeadsInMemory(
      existingLeads,
      mapped.primaryPhone,
      mapped.email,
      existingAdmissionPhones,
    );

    const hasDuplicate =
      inFileDuplicateOfRow !== null || existingDuplicateMatches.length > 0;

    const bucket: CrmEvaluatedImportRow["bucket"] =
      validationErrors.length > 0 ? "invalid" : hasDuplicate ? "duplicate" : "new";

    return {
      rowNumber,
      raw,
      mapped,
      validationErrors,
      inFileDuplicateOfRow,
      existingDuplicateMatches,
      bucket,
      duplicateResolution: hasDuplicate ? "skip" : "import_as_new_enquiry",
    };
  });
}

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildCsvDocument(headers: string[], rows: string[][]): string {
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(","));
  }
  return lines.join("\r\n");
}

export function buildImportErrorCsv(
  errorRows: Array<{ rowNumber: number; reason: string; raw: Record<string, string> }>,
): string {
  const dynamicHeaders = Array.from(
    new Set(errorRows.flatMap((item) => Object.keys(item.raw))),
  );
  const headers = ["Row Number", "Error / Outcome", ...dynamicHeaders];
  const matrix = errorRows.map((item) => [
    String(item.rowNumber),
    item.reason,
    ...dynamicHeaders.map((key) => item.raw[key] ?? ""),
  ]);
  return buildCsvDocument(headers, matrix);
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function columnLetters(index: number): string {
  let n = index + 1;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

/**
 * Builds a valid single-sheet .xlsx workbook byte array from string rows.
 */
export function buildXlsxWorkbook(sheetName: string, sheetRows: string[][]): Uint8Array {
  const safeSheetName = sheetName.replace(/[\\/*?:[\]]/g, " ").slice(0, 31) || "Report";
  const rowsXml = sheetRows
    .map((cells, rowIdx) => {
      const rowNum = rowIdx + 1;
      const cellXml = cells
        .map((val, colIdx) => {
          const ref = `${columnLetters(colIdx)}${rowNum}`;
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowNum}">${cellXml}</row>`;
    })
    .join("");

  return zipSync({
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/contenttypes"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${escapeXml(safeSheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`,
    ),
  });
}

/**
 * Generates a downloadable .xlsx Excel template with Phone Number as the only required column.
 * Blank by default (headers only) so sample illustrations are never accidentally imported.
 */
export function buildLeadImportTemplateXlsx(
  options: { includeSampleRow?: boolean } = {},
): Uint8Array {
  const sheetRows: string[][] = [
    [...CRM_TEMPLATE_HEADERS],
    ...(options.includeSampleRow ? [[...CRM_TEMPLATE_SAMPLE_ILLUSTRATION]] : []),
  ];

  return buildXlsxWorkbook("Waytone Leads Template", sheetRows);
}

/**
 * Generates a downloadable .csv template with column headers (Phone Number, Parent Name,
 * Student Name, Student Class, Interested Course, Lead Source, Notes) and optional sample row.
 */
export function buildLeadImportTemplateCsv(
  options: { includeSampleRow?: boolean } = { includeSampleRow: true },
): string {
  const rows: string[][] = options.includeSampleRow
    ? [[...CRM_TEMPLATE_SAMPLE_ILLUSTRATION]]
    : [];
  return buildCsvDocument([...CRM_TEMPLATE_HEADERS], rows);
}

export function buildAdmissionImportTemplateXlsx(
  options: { includeSampleRow?: boolean } = {},
): Uint8Array {
  const sheetRows: string[][] = [
    [...CRM_ADMISSION_TEMPLATE_HEADERS],
    ...(options.includeSampleRow ? [[...CRM_ADMISSION_TEMPLATE_SAMPLE_ROW]] : []),
  ];
  return buildXlsxWorkbook("Waytone Current Students", sheetRows);
}

export function buildAdmissionImportTemplateCsv(
  options: { includeSampleRow?: boolean } = { includeSampleRow: true },
): string {
  const rows: string[][] = options.includeSampleRow
    ? [[...CRM_ADMISSION_TEMPLATE_SAMPLE_ROW]]
    : [];
  return buildCsvDocument([...CRM_ADMISSION_TEMPLATE_HEADERS], rows);
}

const ADMISSION_CELL_PICKER = (
  raw: Record<string, string>,
  candidates: readonly string[],
): string => {
  const entries = Object.entries(raw);
  for (const alias of candidates) {
    const found = entries.find(
      ([header]) => header.trim().toLowerCase().replace(/\s+/g, " ") === alias,
    );
    if (found && found[1]?.trim()) return found[1].trim();
  }
  return "";
};

export function evaluateAdmissionImportRows(params: {
  rows: Record<string, string>[];
  existingAdmissionPhones: readonly CrmAdmissionPhoneReference[];
}): CrmEvaluatedAdmissionImportRow[] {
  const existingPhoneMap = new Map<string, CrmAdmissionPhoneReference>();
  for (const ref of params.existingAdmissionPhones) {
    const key = canonicalPhoneComparisonKey(ref.phone);
    if (key && !existingPhoneMap.has(key)) {
      existingPhoneMap.set(key, ref);
    }
  }

  const seenInFile = new Map<string, number>();

  return params.rows.map((raw, index) => {
    const rowNumber = index + 2;
    const rawPhone = ADMISSION_CELL_PICKER(raw, [
      "phone number",
      "phone",
      "mobile",
      "mobile number",
      "contact",
      "contact number",
      "primary phone",
      "whatsapp",
      "whatsapp number",
    ]);
    const studentName = ADMISSION_CELL_PICKER(raw, [
      "student name",
      "student",
      "candidate name",
      "child name",
      "name",
    ]);
    const parentName = ADMISSION_CELL_PICKER(raw, [
      "parent name",
      "parent",
      "guardian name",
      "guardian",
      "father name",
      "mother name",
    ]);
    const courseOrBatch = ADMISSION_CELL_PICKER(raw, [
      "course / batch",
      "course",
      "course interested",
      "interested course",
      "package",
      "package name",
      "batch",
      "program",
    ]);
    const gradeClass = ADMISSION_CELL_PICKER(raw, [
      "student class",
      "class",
      "grade",
      "grade / class",
      "standard",
    ]);
    const feesPaid = ADMISSION_CELL_PICKER(raw, [
      "fees paid",
      "paid amount",
      "fee paid",
      "fees",
      "amount",
    ]);
    const notes = ADMISSION_CELL_PICKER(raw, [
      "notes",
      "note",
      "remarks",
      "comment",
    ]);

    const phoneCheck = validateAndNormalizeIndianMobile(rawPhone);
    const validationErrors: string[] = [];
    if (!phoneCheck.isValid) {
      validationErrors.push(phoneCheck.error ?? "Invalid Phone Number.");
    }

    const normalizedKey = phoneCheck.isValid
      ? canonicalPhoneComparisonKey(phoneCheck.normalized)
      : "";

    let duplicateReason = "";
    if (validationErrors.length === 0 && normalizedKey) {
      const priorRow = seenInFile.get(normalizedKey);
      if (priorRow !== undefined) {
        duplicateReason = `Duplicate of uploaded row #${priorRow}`;
      } else {
        seenInFile.set(normalizedKey, rowNumber);
        const matchedExisting = existingPhoneMap.get(normalizedKey);
        if (matchedExisting) {
          const nameInfo = matchedExisting.studentName ? ` (${matchedExisting.studentName})` : "";
          duplicateReason = `Already exists in ${matchedExisting.sourceLabel || "Students / Admissions"}${nameInfo}`;
        }
      }
    }

    const bucket: CrmEvaluatedAdmissionImportRow["bucket"] =
      validationErrors.length > 0 ? "invalid" : duplicateReason ? "duplicate" : "new";

    return {
      rowNumber,
      raw,
      phone: phoneCheck.isValid ? phoneCheck.normalized : rawPhone,
      normalizedPhone: normalizedKey,
      studentName: studentName || parentName || (normalizedKey ? `Student ${normalizedKey}` : ""),
      parentName,
      courseOrBatch,
      gradeClass,
      feesPaid,
      notes,
      bucket,
      validationErrors,
      duplicateReason,
    };
  });
}
