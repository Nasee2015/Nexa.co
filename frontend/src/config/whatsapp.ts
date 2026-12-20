/**
 * Central WhatsApp Follow-up Message Configuration.
 * Edit `WAYTONE_WHATSAPP_FOLLOWUP_TEMPLATE` here to update the default
 * message pre-filled across all Academic Counsellor contact cards and lead details.
 */
export const WAYTONE_WHATSAPP_FOLLOWUP_TEMPLATE =
  "Hi [Name], Waytone-ൽ നിന്നാണ്. Course-നെ കുറിച്ച് സംസാരിക്കാൻ വിളിച്ചിരുന്നു. സൗകര്യമുള്ള സമയം പറയാമോ?";

export function buildWhatsAppFollowupMessage(
  recipientName?: string | null,
  template: string = WAYTONE_WHATSAPP_FOLLOWUP_TEMPLATE,
): string {
  const cleanName = recipientName?.trim() ?? "";
  if (cleanName) {
    return template.replace(/\[Name\]/g, cleanName);
  }
  return template.replace(/Hi\s*\[Name\]/g, "Hi").replace(/\[Name\]/g, "").trim();
}

export function toWhatsAppPhoneDigits(phone: string | null | undefined): string {
  if (!phone) return "";
  let digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length >= 11 && digits.length <= 15) {
    return digits;
  }
  return "";
}

export function buildWhatsAppFollowupUrl(
  phone: string | null | undefined,
  message: string,
): string | null {
  const digits = toWhatsAppPhoneDigits(phone);
  if (!digits) return null;
  const trimmedMsg = message.trim();
  if (!trimmedMsg) {
    return `https://wa.me/${digits}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(trimmedMsg)}`;
}

export function toTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, "");
  const digits = cleaned.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return `tel:${cleaned}`;
}
