import * as React from "react"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { PlannedModuleMetadata } from "@/types"

export interface ModuleStatusCardProps {
  module: PlannedModuleMetadata
}

export const ModuleStatusCard: React.FC<ModuleStatusCardProps> = ({
  module,
}) => {
  return (
    <Card className="rounded-xl border-slate-200 bg-white shadow-xs">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm font-semibold text-slate-900">
            {module.name}
          </CardTitle>
          <Badge variant="outline" className="text-[11px]">
            {module.status}
          </Badge>
        </div>
        <CardDescription className="text-xs text-slate-500">
          {module.description}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="font-mono text-[11px] text-slate-400">
          frontend/src/modules/{module.key}
        </div>
      </CardContent>
    </Card>
  )
}
