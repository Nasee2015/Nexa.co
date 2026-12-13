import * as React from "react";
import { Plus, Upload } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge, Button, ConfirmationAlert, PageHeader } from "@/components";
import { CRM_ROLE_LABELS, hasCrmPermission } from "@/utils";
import type { CrmWorkspaceSnapshot } from "@/types";

export interface CrmHeaderActionsProps {
  title: string;
  description: string;
  breadcrumbLabel: string;
  workspace: CrmWorkspaceSnapshot;
  onAddLeadClick?: () => void;
  extraActions?: React.ReactNode;
}

export const CrmHeaderBar: React.FC<CrmHeaderActionsProps> = ({
  title,
  description,
  breadcrumbLabel,
  workspace,
  onAddLeadClick,
  extraActions,
}) => {
  const canCreate =
    hasCrmPermission(workspace.roleKey, "create_lead") || !workspace.isAuthenticated;
  const canImport =
    hasCrmPermission(workspace.roleKey, "import_leads") || !workspace.isAuthenticated;

  return (
    <div className="space-y-4">
      <PageHeader
        title={title}
        description={description}
        breadcrumbs={[
          { label: "Waytone ERP", href: "/" },
          { label: "CRM", href: "/crm" },
          { label: breadcrumbLabel },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info">{CRM_ROLE_LABELS[workspace.roleKey]}</Badge>
            {extraActions}
            {canImport ? (
              <Button asChild variant="outline" size="sm" className="gap-1.5">
                <Link to="/crm/import">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Bulk Import
                </Link>
              </Button>
            ) : null}
            {canCreate && onAddLeadClick ? (
              <Button type="button" size="sm" onClick={onAddLeadClick} className="gap-1.5">
                <Plus className="h-4 w-4" aria-hidden="true" />
                + Add New Lead
              </Button>
            ) : null}
          </div>
        }
      />

      {!workspace.schemaReady ? (
        <ConfirmationAlert
          tone="info"
          title="CRM Database Status"
          description={workspace.statusMessage}
        />
      ) : null}
    </div>
  );
};
