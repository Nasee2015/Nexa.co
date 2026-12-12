import * as React from "react"
import { Link, useLocation, useOutletContext } from "react-router-dom"
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Database,
  Download,
  Plus,
  Search,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { LayoutContextType } from "@/components/layout/AppLayout"
import { useToast } from "@/hooks/use-toast"

export interface MetricPreview {
  label: string
  value: string
  badge: string
  badgeVariant?: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info"
}

export interface SampleRecord {
  id: string
  primary: string
  secondary: string
  tertiary: string
  status: string
  statusVariant?: "default" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info"
}

export interface PlaceholderPageProps {
  title: string
  subtitle: string
  icon: LucideIcon
  phase?: string
  metrics?: MetricPreview[]
  columns?: [string, string, string, string]
  sampleRecords?: SampleRecord[]
  details?: string[]
}

export const PlaceholderPage: React.FC<PlaceholderPageProps> = ({
  title,
  subtitle,
  icon: Icon,
  phase = "Scheduled for Future Phase",
  metrics = [],
  columns = ["Record ID", "Name / Description", "Category / Department", "Status"],
  sampleRecords = [],
  details = [
    "Domain models and TypeScript data contracts defined",
    "Tailwind CSS and responsive grid layout connected",
    "Multi-company context isolation enforced",
    "Ready for database table generation and business operations",
  ],
}) => {
  const location = useLocation()
  const { activeCompany } = useOutletContext<LayoutContextType>()
  const { info, success } = useToast()
  const [searchTerm, setSearchTerm] = React.useState("")

  const filteredRecords = sampleRecords.filter(
    (r) =>
      r.primary.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.secondary.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.tertiary.toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header & Breadcrumbs */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-border/80 pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {title}
            </h1>
            <Badge variant="outline" className="border-primary/40 text-primary text-xs">
              {phase}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1 flex items-center gap-2 flex-wrap">
            <span>{subtitle}</span>
            <span className="font-semibold text-foreground flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5 text-primary" />
              Scoped to: {activeCompany.name} ({activeCompany.code})
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Dashboard</span>
            </Link>
          </Button>
          <Button
            size="sm"
            className="gap-1.5"
            onClick={() =>
              success(
                `Create Action Triggered (${title})`,
                `Entity record will be saved under ${activeCompany.name}. Database write disabled in demo phase.`
              )
            }
          >
            <Plus className="h-4 w-4" />
            <span>New {title.slice(0, 8)}</span>
          </Button>
        </div>
      </div>

      {/* Demo Boundary Notice */}
      <div className="p-3.5 bg-muted/40 rounded-lg border border-border text-xs text-muted-foreground flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>
            <strong>Architecture Boundary Guard:</strong> Real business operations and database tables for this module are deferred to future phases. All metrics and records below represent sample preview data.
          </span>
        </div>
        <Badge variant="secondary" className="shrink-0 text-[10px]">
          Demo Data Only
        </Badge>
      </div>

      {/* Module KPI Metric Cards (if any) */}
      {metrics.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((m, idx) => (
            <Card key={idx} className="border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {m.label}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold tracking-tight text-foreground">
                  {m.value}
                </div>
                <div className="mt-2">
                  <Badge variant={m.badgeVariant || "secondary"} className="text-[10px]">
                    {m.badge}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Sample Records Table Preview */}
      {sampleRecords.length > 0 && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base font-semibold">
                {title} Sample Directory (Demo Data)
              </CardTitle>
              <CardDescription>
                Listing records active in tenant {activeCompany.code}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-48 sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Filter records..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 pl-8 text-xs bg-muted/40"
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-8 gap-1.5 text-xs"
                onClick={() => info("Export feature ready for reporting phase.")}
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/50 border-y border-border text-muted-foreground font-semibold">
                  <tr>
                    <th className="py-2.5 px-4">{columns[0]}</th>
                    <th className="py-2.5 px-4">{columns[1]}</th>
                    <th className="py-2.5 px-4">{columns[2]}</th>
                    <th className="py-2.5 px-4 text-right">{columns[3]}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {filteredRecords.length > 0 ? (
                    filteredRecords.map((r) => (
                      <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                        <td className="py-2.5 px-4 font-mono font-medium text-foreground">
                          {r.primary}
                        </td>
                        <td className="py-2.5 px-4 text-foreground font-medium">
                          {r.secondary}
                        </td>
                        <td className="py-2.5 px-4 text-muted-foreground">
                          {r.tertiary}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <Badge
                            variant={r.statusVariant || "secondary"}
                            className="text-[10px] px-2 py-0.2"
                          >
                            {r.status}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-muted-foreground">
                        No demo records match "{searchTerm}"
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
          <CardFooter className="border-t border-border pt-3 text-xs text-muted-foreground flex justify-between">
            <span>Showing {filteredRecords.length} mock records</span>
            <span className="font-mono text-[11px]">Tenant: {activeCompany.id}</span>
          </CardFooter>
        </Card>
      )}

      {/* Module Readiness & Architecture Checklist */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-primary" />
            <CardTitle className="text-sm font-semibold">
              Module Implementation Blueprint
            </CardTitle>
          </div>
          <CardDescription>
            Target route: <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono">{location.pathname}</code>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-muted-foreground">
            {details.map((detail, idx) => (
              <div key={idx} className="flex items-center gap-2 p-2 rounded-md bg-muted/30 border border-border/50">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{detail}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
