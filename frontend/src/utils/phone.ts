export function normalizePhoneNumber(phone: string): string {
  return phone.replace(/[^\d+]/g, "").trim();
}

export function formatPhoneNumber(phone: string | null | undefined): string {
  if (!phone) {
    return "—";
  }

  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return phone.trim();
}
