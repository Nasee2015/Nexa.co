export function formatCurrencyINR(
  amount: number | null | undefined,
  options: { maximumFractionDigits?: number } = {},
): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return "₹0";
  }

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: options.maximumFractionDigits ?? 2,
  }).format(amount);
}
