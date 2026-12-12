import type { BadgeProps } from "@/components/ui/badge"

export function formatMoney(amount: number, currency: string = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${currency || "USD"} ${amount.toFixed(2)}`
  }
}

export function getCompanyShortCode(code: string): string {
  const letters = code.replace(/[^A-Za-z]/g, "").toUpperCase()
  return (letters.slice(0, 3) || "CMP").padEnd(3, "X")
}

export function getFinanceStatusVariant(
  status: string
): NonNullable<BadgeProps["variant"]> {
  switch (status) {
    case "Paid":
    case "Approved":
    case "Accepted":
    case "Posted":
    case "Recorded":
    case "Converted":
      return "success"
    case "Pending Approval":
    case "Pending CEO Approval":
    case "Partially Paid":
    case "Sent":
    case "Processing":
      return "warning"
    case "Overdue":
    case "Rejected":
    case "Reversed":
    case "Void":
    case "Expired":
      return "destructive"
    case "Unpaid":
      return "info"
    default:
      return "outline"
  }
}
