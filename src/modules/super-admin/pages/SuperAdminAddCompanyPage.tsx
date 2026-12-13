import * as React from "react"
import { useNavigate } from "react-router-dom"
import { ArrowLeft, Building2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useCompanies } from "@/hooks/use-companies"
import { CompanyForm } from "../components/CompanyForm"

export const SuperAdminAddCompanyPage: React.FC = () => {
  const { refreshCompanies } = useCompanies()
  const navigate = useNavigate()

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Add New Company
          </h2>
          <p className="text-xs text-slate-500">
            Register a new isolated tenant organization directly in PostgreSQL{" "}
            <code>public.companies</code>.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => navigate("/super-admin/companies")}
          className="gap-1.5"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Companies
        </Button>
      </div>

      <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
        <CardHeader className="border-b border-slate-100 pb-4">
          <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <Building2 className="h-4 w-4 text-blue-600" />
            Company Details Form
          </CardTitle>
          <CardDescription className="text-xs text-slate-500">
            All required fields and unique company codes are validated before inserting into Supabase.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <CompanyForm
            onCancel={() => navigate("/super-admin/companies")}
            onSaved={async () => {
              await refreshCompanies()
              navigate("/super-admin/companies")
            }}
          />
        </CardContent>
      </Card>
    </div>
  )
}
