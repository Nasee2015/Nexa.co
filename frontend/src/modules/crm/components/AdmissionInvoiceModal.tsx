import * as React from "react";
import { CheckCircle2, Download, Printer, Receipt } from "lucide-react";
import {
  Button,
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "@/components";
import { toast } from "@/hooks";
import {
  buildAdmissionInvoiceHtml,
  formatCurrencyINR,
  formatDate,
  formatPhoneNumber,
  type AdmissionInvoiceData,
} from "@/utils";

export interface AdmissionInvoiceModalProps {
  readonly invoice: AdmissionInvoiceData | null;
  readonly onOpenChange: (open: boolean) => void;
}

export const AdmissionInvoiceView: React.FC<{
  readonly invoice: AdmissionInvoiceData;
  readonly onClose: () => void;
}> = ({ invoice, onClose }) => {
  const handleDownloadHtml = () => {
    const html = buildAdmissionInvoiceHtml(invoice);
    const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${invoice.invoiceNumber.toLowerCase()}-invoice.html`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Invoice downloaded.");
  };

  const handlePrint = () => {
    const html = buildAdmissionInvoiceHtml(invoice);
    const win = window.open("", "_blank", "width=820,height=900");
    if (!win) {
      handleDownloadHtml();
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    window.setTimeout(() => {
      win.print();
    }, 250);
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-primary/25 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-primary/20 pb-3">
          <div>
            <p className="text-sm font-bold text-primary">Waytone Skill Development Centre</p>
            <p className="text-[11px] text-muted-foreground">Admission Fee Invoice &amp; Receipt</p>
          </div>
          <div className="text-right text-xs">
            <p className="font-bold text-foreground">{invoice.invoiceNumber}</p>
            <p className="text-muted-foreground">{formatDate(invoice.paymentDate) || invoice.paymentDate}</p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
          <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Student Name &amp; Phone
            </p>
            <p className="mt-0.5 text-sm font-bold text-foreground">{invoice.studentName}</p>
            <p className="text-muted-foreground">
              {formatPhoneNumber(invoice.phoneNumber) || invoice.phoneNumber || "—"}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Package &amp; Payment
            </p>
            <p className="mt-0.5 text-sm font-bold text-foreground">
              {invoice.packageName || "Course Admission"}
            </p>
            <p className="text-muted-foreground">
              Mode: {invoice.paymentMode}
              {invoice.transactionReference ? ` · Ref: ${invoice.transactionReference}` : ""}
            </p>
          </div>
        </div>

        <div className="mt-3 overflow-hidden rounded-lg border border-border text-xs">
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
            <span className="text-muted-foreground">Package Amount</span>
            <span className="font-semibold text-foreground tabular-nums">
              {formatCurrencyINR(invoice.packageAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
            <span className="text-muted-foreground">Discount Amount</span>
            <span className="font-semibold text-amber-700 tabular-nums">
              - {formatCurrencyINR(invoice.discountAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between border-b border-border/70 bg-secondary/30 px-3 py-2">
            <span className="font-semibold text-foreground">Net Payable Amount</span>
            <span className="font-bold text-foreground tabular-nums">
              {formatCurrencyINR(invoice.netPayableAmount)}
            </span>
          </div>
          <div className="flex items-center justify-between border-b border-border/70 bg-emerald-50 px-3 py-2">
            <span className="font-bold text-emerald-800">Fees Paid</span>
            <span className="text-sm font-bold text-emerald-800 tabular-nums">
              {formatCurrencyINR(invoice.feesPaid)}
            </span>
          </div>
          <div className="flex items-center justify-between px-3 py-2">
            <span className="font-semibold text-foreground">Balance Due</span>
            <span
              className={
                invoice.balanceAmount > 0
                  ? "font-bold text-amber-700 tabular-nums"
                  : "font-bold text-emerald-700 tabular-nums"
              }
            >
              {formatCurrencyINR(invoice.balanceAmount)}
            </span>
          </div>
        </div>
      </div>

      <ModalFooter className="gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={handleDownloadHtml} className="gap-1.5">
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download Invoice
        </Button>
        <Button type="button" size="sm" onClick={handlePrint} className="gap-1.5">
          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
          Print / Save PDF
        </Button>
      </ModalFooter>
    </div>
  );
};

export const AdmissionInvoiceModal: React.FC<AdmissionInvoiceModalProps> = ({
  invoice,
  onOpenChange,
}) => {
  if (!invoice) return null;

  return (
    <Modal open onOpenChange={onOpenChange}>
      <ModalContent className="sm:max-w-lg">
        <ModalHeader>
          <ModalTitle className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-primary" aria-hidden="true" />
            Admission Invoice
          </ModalTitle>
          <ModalDescription className="flex items-center gap-1.5 text-xs">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            Official fee summary with Package Amount, Discount Amount, Fees Paid &amp; Balance.
          </ModalDescription>
        </ModalHeader>
        <AdmissionInvoiceView invoice={invoice} onClose={() => onOpenChange(false)} />
      </ModalContent>
    </Modal>
  );
};
