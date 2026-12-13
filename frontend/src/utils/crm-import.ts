import { readSheet } from "read-excel-file/universal";
import type {
  CrmDuplicateMatch,
  CrmEmployeeOption,
  CrmEvaluatedImportRow,
  CrmImportColumnMapping,
  CrmLeadPriority,
  CrmLeadRecord,
  CrmMappableFieldKey,
  CrmMappedLeadRow,
} from "@/types";
import { validateEmail, validatePhone } from "./validation";

function canonicalPhoneComparisonKey(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, "");
  if (!digits) {
    return "";
  }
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
  { key: "parentName", label: "Parent Name", required: true },
  { key: "primaryPhone", label: "Primary Phone", required: true },
  { key: "whatsappNumber", label: "WhatsApp Number" },
  { key: "email", label: "Email" },
  { key: "address", label: "Address" },
  { key: "place", label: "Place" },
  { key: "studentName", label: "Student Name", required: true },
  { key: "gradeClass", label: "Class / Grade" },
  { key: "age", label: "Age" },
  { key: "gender", label: "Gender" },
  { key: "courseInterested", label: "Course Interested", required: true },
  { key: "leadSource", label: "Lead Source" },
  { key: "enquiryDate", label: "Enquiry Date" },
  { key: "assignedEmployee", label: "Assigned Employee" },
  { key: "priority", label: "Priority" },
  { key: "notes", label: "Notes" },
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
  age: "age",
  gender: "gender",
  course: "courseInterested",
  "course interested": "courseInterested",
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
          record[header] = val.toISOString().slice(0, 10);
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
  return parsed.toISOString().slice(0, 10);
}

function normalizePriorityInput(raw: string): CrmLeadPriority {
  const normalized = raw.trim().toLowerCase();
  if (normalized === "low") return "Low";
  if (normalized === "high") return "High";
  if (normalized === "urgent") return "Urgent";
  return "Medium";
}

export function findDuplicateLeadsInMemory(
  existingLeads: readonly CrmLeadRecord[],
  candidatePhone: string,
  candidateEmail = "",
): CrmDuplicateMatch[] {
  const normPhone = canonicalPhoneComparisonKey(candidatePhone);
  const normEmail = candidateEmail.trim().toLowerCase();

  if (!normPhone && !normEmail) {
    return [];
  }

  const matches: CrmDuplicateMatch[] = [];
  for (const lead of existingLeads) {
    const leadNormPhone = canonicalPhoneComparisonKey(
      lead.normalizedPhone || lead.primaryPhone,
    );
    const phoneMatch = Boolean(normPhone && leadNormPhone && leadNormPhone === normPhone);
    const emailMatch = Boolean(normEmail && lead.email && lead.email.toLowerCase() === normEmail);

    if (phoneMatch || emailMatch) {
      matches.push({
        leadId: lead.id,
        leadName: lead.leadName,
        primaryPhone: lead.primaryPhone,
        studentName: lead.studentName,
        matchReason:
          phoneMatch && emailMatch ? "Phone & Email" : phoneMatch ? "Phone Number" : "Email",
      });
    }
  }
  return matches;
}

export interface EvaluateImportParams {
  rows: Record<string, string>[];
  mapping: CrmImportColumnMapping;
  existingLeads: readonly CrmLeadRecord[];
  knownCourses?: readonly string[];
  knownEmployees?: readonly CrmEmployeeOption[];
}

export function evaluateImportRows({
  rows,
  mapping,
  existingLeads,
  knownCourses = [],
  knownEmployees = [],
}: EvaluateImportParams): CrmEvaluatedImportRow[] {
  const emailValidator = validateEmail("Email");
  const phoneValidator = validatePhone("Primary Phone");

  const normalizedCourseSet = new Set(
    knownCourses.map((course) => course.trim().toLowerCase()).filter(Boolean),
  );
  const normalizedEmployeeSet = new Set(
    knownEmployees.map((emp) => emp.fullName.trim().toLowerCase()).filter(Boolean),
  );

  const seenFileFingerprints = new Map<string, number>();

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

    if (!mappedMutable.parentName) {
      validationErrors.push("Missing Parent Name.");
    }
    if (!mappedMutable.primaryPhone) {
      validationErrors.push("Missing Primary Phone.");
    } else {
      const phoneErr = phoneValidator(mappedMutable.primaryPhone);
      if (phoneErr) {
        validationErrors.push(phoneErr);
      }
    }
    if (!mappedMutable.studentName) {
      validationErrors.push("Missing Student Name.");
    }
    if (!mappedMutable.courseInterested) {
      validationErrors.push("Missing Course Interested.");
    } else if (
      normalizedCourseSet.size > 0 &&
      !normalizedCourseSet.has(mappedMutable.courseInterested.toLowerCase())
    ) {
      validationErrors.push(`Unknown course: "${mappedMutable.courseInterested}".`);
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

    const mapped: CrmMappedLeadRow = {
      parentName: mappedMutable.parentName,
      primaryPhone: mappedMutable.primaryPhone,
      whatsappNumber: mappedMutable.whatsappNumber || mappedMutable.primaryPhone,
      email: mappedMutable.email,
      address: mappedMutable.address,
      place: mappedMutable.place,
      studentName: mappedMutable.studentName,
      gradeClass: mappedMutable.gradeClass,
      age: mappedMutable.age,
      gender: mappedMutable.gender,
      courseInterested: mappedMutable.courseInterested,
      leadSource: mappedMutable.leadSource || "Other",
      enquiryDate: mappedMutable.enquiryDate || new Date().toISOString().slice(0, 10),
      assignedEmployee: mappedMutable.assignedEmployee,
      priority: normalizePriorityInput(mappedMutable.priority),
      notes: mappedMutable.notes,
    };

    const normPhone = canonicalPhoneComparisonKey(mapped.primaryPhone);
    const fingerprint = `${normPhone}::${mapped.studentName.toLowerCase()}::${mapped.courseInterested.toLowerCase()}`;
    let inFileDuplicateOfRow: number | null = null;

    if (normPhone && mapped.studentName) {
      const existingRow = seenFileFingerprints.get(fingerprint);
      if (existingRow !== undefined) {
        inFileDuplicateOfRow = existingRow;
      } else {
        seenFileFingerprints.set(fingerprint, rowNumber);
      }
    }

    const existingDuplicateMatches = findDuplicateLeadsInMemory(
      existingLeads,
      mapped.primaryPhone,
      mapped.email,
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
