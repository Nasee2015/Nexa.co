import * as React from "react"
import { NavLink } from "react-router-dom"
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CheckSquare,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Landmark,
  LayoutDashboard,
  Receipt,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react"
import { cn } from "@/lib/utils"

const FINANCE_NAV_ITEMS = [
  { label: "Dashboard", href: "/finance", icon: LayoutDashboard, end: true },
  { label: "Income", href: "/finance/income", icon: ArrowDownLeft },
  { label: "Expenses", href: "/finance/expenses", icon: ArrowUpRight },
  {
    label: "Expense Approvals",
    href: "/finance/expense-approvals",
    icon: CheckSquare,
  },
  { label: "Invoices", href: "/finance/invoices", icon: FileText },
  { label: "Quotations", href: "/finance/quotations", icon: FileSpreadsheet },
  { label: "Client Payments", href: "/finance/payments", icon: CreditCard },
  { label: "Payment Accounts", href: "/finance/accounts", icon: Landmark },
  { label: "Reports", href: "/finance/reports", icon: BarChart3 },
  { label: "Settings", href: "/finance/settings", icon: Settings },
]

const PAYROLL_NAV_ITEMS = [
  { label: "Payroll Runs", href: "/payroll", icon: Wallet, end: true },
  {
    label: "Salary Structures",
    href: "/payroll/structures",
    icon: Users,
  },
  { label: "Payslips", href: "/payroll/payslips", icon: Receipt },
]

export const FinanceSubNav: React.FC<{ section?: "finance" | "payroll" }> = ({
  section = "finance",
}) => {
  const items = section === "payroll" ? PAYROLL_NAV_ITEMS : FINANCE_NAV_ITEMS

  return (
    <nav
      aria-label={
        section === "payroll" ? "Payroll Navigation" : "Finance Navigation"
      }
      className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2.5"
    >
      {items.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.href}
            to={item.href}
            end={item.end}
            className={({ isActive }) =>
              cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )
            }
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{item.label}</span>
          </NavLink>
        )
      })}
      <span className="ml-auto hidden items-center gap-1 text-[11px] text-muted-foreground xl:inline-flex">
        <ShieldCheck className="h-3.5 w-3.5" />
        Cash Basis & Canonical Ledger
      </span>
    </nav>
  )
}
