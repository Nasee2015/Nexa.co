import * as React from "react"
import { CheckCircle2, Database, FolderTree, ShieldCheck } from "lucide-react"
import { ModuleStatusCard } from "@/components"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { WAYTONE_PLANNED_MODULES } from "@/modules"
import {
  getSupabaseConfigurationSummary,
  WAYTONE_ORGANIZATION,
} from "@/services"

export const HomePage: React.FC = () => {
  const supabaseStatus = getSupabaseConfigurationSummary()

  return (
    <div className="space-y-6">
      {/* Architecture Header */}
      <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <CardTitle className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {WAYTONE_ORGANIZATION.name} ERP
              </CardTitle>
              <CardDescription className="text-sm text-slate-500">
                Step 15.1 — Single-Company Project Initialization & Architecture Foundation
              </CardDescription>
            </div>
            <Badge variant="info" className="text-xs">
              Single-Company Architecture
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <FolderTree className="h-4 w-4 text-blue-600" />
              Modular Architecture
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {WAYTONE_PLANNED_MODULES.length} domain module boundaries prepared under{" "}
              <code>frontend/src/modules/</code> with zero demo data.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Database className="h-4 w-4 text-blue-600" />
              Supabase Client Status
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {supabaseStatus.isConfigured
                ? "Public client configuration loaded cleanly."
                : supabaseStatus.message}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Initialization Scope
            </div>
            <p className="mt-1 text-xs text-slate-500">
              TypeScript strict mode active; authentication and business tables await upcoming phases.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Planned Module Directory */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Planned Business Modules ({WAYTONE_PLANNED_MODULES.length})
            </h2>
            <p className="text-xs text-slate-500">
              Structural boundaries initialized without fake records or unimplemented module pages.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            <span>Zero Demo Data</span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {WAYTONE_PLANNED_MODULES.map((mod) => (
            <ModuleStatusCard key={mod.key} module={mod} />
          ))}
        </div>
      </section>
    </div>
  )
}
