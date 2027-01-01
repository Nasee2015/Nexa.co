import { validateAndNormalizeIndianMobile } from "./crm-import";
import { formatCurrencyINR } from "./currency";
import { formatDate } from "./date";
import { formatPhoneNumber } from "./phone";

export interface AdmissionInvoiceData {
  readonly invoiceNumber: string;
  readonly admissionId?: string;
  readonly studentName: string;
  readonly phoneNumber: string;
  readonly parentName?: string;
  readonly packageName: string;
  readonly packageAmount: number;
  readonly discountAmount: number;
  readonly netPayableAmount: number;
  readonly feesPaid: number;
  readonly balanceAmount: number;
  readonly paymentDate: string;
  readonly paymentMode: string;
  readonly transactionReference?: string;
  readonly notes?: string;
  readonly counsellorName?: string;
}

export interface AdmissionFeeCalculation {
  readonly packageAmount: number;
  readonly discountAmount: number;
  readonly netPayableAmount: number;
  readonly feesPaid: number;
  readonly balanceAmount: number;
}

export function calculateAdmissionFeeSummary(params: {
  packageAmount: number;
  discountAmount: number;
  feesPaid: number;
}): AdmissionFeeCalculation {
  const packageAmount = Math.max(0, Number.isFinite(params.packageAmount) ? params.packageAmount : 0);
  const discountAmount = Math.min(
    packageAmount,
    Math.max(0, Number.isFinite(params.discountAmount) ? params.discountAmount : 0),
  );
  const netPayableAmount = Math.max(0, Math.round((packageAmount - discountAmount) * 100) / 100);
  const feesPaid = Math.min(
    netPayableAmount,
    Math.max(0, Number.isFinite(params.feesPaid) ? params.feesPaid : 0),
  );
  const balanceAmount = Math.max(0, Math.round((netPayableAmount - feesPaid) * 100) / 100);

  return {
    packageAmount,
    discountAmount,
    netPayableAmount,
    feesPaid,
    balanceAmount,
  };
}

const INVOICE_META_REGEX = /\[INV-META\s+([^\]]+)\]\s*$/i;

export function buildAdmissionNotesWithInvoiceMeta(params: {
  userNotes?: string;
  phoneNumber?: string;
  grossPackageAmount: number;
  discountAmount: number;
}): string {
  const cleanUser = (params.userNotes ?? "").replace(INVOICE_META_REGEX, "").trim();
  const phoneNormalized = validateAndNormalizeIndianMobile(params.phoneNumber ?? "").normalized ||
    (params.phoneNumber ?? "").trim().replace(/\s+/g, "");
  const gross = Math.max(0, Math.round((params.grossPackageAmount || 0) * 100) / 100);
  const discount = Math.max(0, Math.round((params.discountAmount || 0) * 100) / 100);
  const metaTag = `[INV-META phone=${phoneNormalized || "-"} gross=${gross} discount=${discount}]`;
  return cleanUser ? `${cleanUser}\n${metaTag}` : metaTag;
}

export function parseAdmissionInvoiceMeta(notes: string | null | undefined): {
  cleanNotes: string;
  phoneNumber: string;
  grossPackageAmount: number | null;
  discountAmount: number | null;
} {
  const raw = (notes ?? "").trim();
  const match = raw.match(INVOICE_META_REGEX);
  if (!match) {
    return {
      cleanNotes: raw,
      phoneNumber: "",
      grossPackageAmount: null,
      discountAmount: null,
    };
  }

  const metaBody = match[1] ?? "";
  const phoneMatch = metaBody.match(/phone=([^\s\]]+)/i);
  const grossMatch = metaBody.match(/gross=([0-9.]+)/i);
  const discountMatch = metaBody.match(/discount=([0-9.]+)/i);

  const phoneVal = phoneMatch?.[1] && phoneMatch[1] !== "-" ? phoneMatch[1] : "";
  const grossVal = grossMatch?.[1] ? Number(grossMatch[1]) : null;
  const discountVal = discountMatch?.[1] ? Number(discountMatch[1]) : null;

  return {
    cleanNotes: raw.replace(INVOICE_META_REGEX, "").trim(),
    phoneNumber: phoneVal,
    grossPackageAmount: grossVal !== null && Number.isFinite(grossVal) ? grossVal : null,
    discountAmount: discountVal !== null && Number.isFinite(discountVal) ? discountVal : null,
  };
}

export function formatAdmissionInvoiceNumber(
  admissionId: string | undefined,
  paymentDate: string,
): string {
  const datePart = (paymentDate || "").replace(/-/g, "").slice(0, 8) || "20270101";
  const idPart = (admissionId ?? "ADM").replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase() || "ADM";
  return `WTN-${datePart}-${idPart}`;
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildAdmissionInvoiceHtml(invoice: AdmissionInvoiceData): string {
  const phoneFormatted = formatPhoneNumber(invoice.phoneNumber) || invoice.phoneNumber || "—";
  const dateFormatted = formatDate(invoice.paymentDate) || invoice.paymentDate;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Invoice ${escapeHtml(invoice.invoiceNumber)} - Waytone Skill Development Centre</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; margin: 0; padding: 28px; color: #0f172a; background: #f8fafc; }
    .sheet { max-width: 720px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 10px; padding: 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #2563eb; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 20px; font-weight: 700; color: #1d4ed8; margin: 0; }
    .sub { font-size: 12px; color: #475569; margin-top: 4px; }
    .inv-meta { text-align: right; font-size: 12px; }
    .inv-no { font-size: 15px; font-weight: 700; color: #0f172a; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 20px; font-size: 13px; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
    .label { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 4px; }
    .val { font-size: 14px; font-weight: 600; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    th, td { padding: 10px 12px; border-bottom: 1px solid #e2e8f0; text-align: left; }
    th { background: #eff6ff; color: #1e3a8a; font-size: 12px; text-transform: uppercase; }
    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
    .discount { color: #b45309; font-weight: 600; }
    .paid-row td { background: #ecfdf5; color: #065f46; font-weight: 700; font-size: 14px; }
    .balance-row td { font-weight: 700; color: #0f172a; }
    .footer { margin-top: 24px; padding-top: 12px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; }
    @media print { body { background: #ffffff; padding: 0; } .sheet { border: none; padding: 0; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <h1 class="brand">Waytone Skill Development Centre</h1>
        <p class="sub">Official Admission &amp; Fee Receipt</p>
      </div>
      <div class="inv-meta">
        <div class="inv-no">Invoice: ${escapeHtml(invoice.invoiceNumber)}</div>
        <div>Date: ${escapeHtml(dateFormatted)}</div>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <div class="label">Student Details</div>
        <div class="val">${escapeHtml(invoice.studentName)}</div>
        <div style="margin-top:4px;">Phone: <strong>${escapeHtml(phoneFormatted)}</strong></div>
        ${invoice.parentName ? `<div style="margin-top:2px;">Parent: ${escapeHtml(invoice.parentName)}</div>` : ""}
      </div>
      <div class="box">
        <div class="label">Course &amp; Payment Info</div>
        <div class="val">${escapeHtml(invoice.packageName || "Course Admission")}</div>
        <div style="margin-top:4px;">Payment Mode: <strong>${escapeHtml(invoice.paymentMode)}</strong></div>
        ${invoice.transactionReference ? `<div style="margin-top:2px;">Ref: ${escapeHtml(invoice.transactionReference)}</div>` : ""}
        ${invoice.counsellorName ? `<div style="margin-top:2px;">Counsellor: ${escapeHtml(invoice.counsellorName)}</div>` : ""}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th class="num">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Package Amount (${escapeHtml(invoice.packageName || "Course Admission")})</td>
          <td class="num">${escapeHtml(formatCurrencyINR(invoice.packageAmount))}</td>
        </tr>
        <tr>
          <td>Discount Amount</td>
          <td class="num discount">- ${escapeHtml(formatCurrencyINR(invoice.discountAmount))}</td>
        </tr>
        <tr>
          <td><strong>Net Payable Amount</strong></td>
          <td class="num"><strong>${escapeHtml(formatCurrencyINR(invoice.netPayableAmount))}</strong></td>
        </tr>
        <tr class="paid-row">
          <td>Fees Paid</td>
          <td class="num">${escapeHtml(formatCurrencyINR(invoice.feesPaid))}</td>
        </tr>
        <tr class="balance-row">
          <td>Balance Amount</td>
          <td class="num">${escapeHtml(formatCurrencyINR(invoice.balanceAmount))}</td>
        </tr>
      </tbody>
    </table>

    ${invoice.notes ? `<p style="margin-top:14px;font-size:12px;color:#475569;"><strong>Notes:</strong> ${escapeHtml(invoice.notes)}</p>` : ""}

    <div class="footer">
      <span>Generated by Waytone ERP</span>
      <span>Thank you for enrolling with Waytone Skill Development Centre</span>
    </div>
  </div>
</body>
</html>`;
}
